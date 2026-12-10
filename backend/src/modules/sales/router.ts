import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { audit, fail, getBusinessId, getUserId, pagination } from '../shared.js'
import { divideScaledRatio, financialDecimalSchema, fromScaled, multiplyScaled, positiveFinancialDecimalSchema, toScaled } from '../../financial/decimal.js'
import { idempotencyPayloadHash } from '../../financial/idempotency.js'

const positiveDecimal = positiveFinancialDecimalSchema
const nonNegativeDecimal = financialDecimalSchema

const paymentSchema = z.object({
  amount: positiveDecimal,
  method: z.enum(['Cash', 'Mobile Money', 'Bank Transfer', 'Other']),
  reference: z.string().trim().max(200).optional(),
})
const saleSchema = z.object({
  customerId: z.string().uuid().optional().nullable(),
  notes: z.string().trim().max(5000).optional().nullable(),
  discountAmount: nonNegativeDecimal.optional().default('0'),
  taxAmount: nonNegativeDecimal.optional().default('0'),
  idempotencyKey: z.string().trim().min(1).max(200),
  items: z.array(z.object({
    productId: z.string().uuid(),
    quantity: positiveDecimal,
    discountAmount: nonNegativeDecimal.optional().default('0'),
    taxAmount: nonNegativeDecimal.optional().default('0'),
  })).min(1).max(100),
  payment: paymentSchema.optional(),
})

export function createSalesRouter(pool: Pool) {
  const router = Router()
  router.get('/', async (request, response, next) => {
    const { page, pageSize, offset } = pagination(request.query)
    try {
      const result = await pool.query(
        `SELECT id, sale_number AS "saleNumber", customer_id AS "customerId", transaction_date AS "transactionDate",
                subtotal, discount_amount AS "discountAmount", tax_amount AS "taxAmount", total, amount_paid AS "amountPaid",
                outstanding_amount AS "outstandingAmount", payment_status AS "paymentStatus", sale_status AS "saleStatus",
                notes, created_at AS "createdAt"
         FROM sales WHERE business_id = $1 ORDER BY transaction_date DESC LIMIT $2 OFFSET $3`,
        [getBusinessId(response), pageSize, offset],
      )
      const count = await pool.query('SELECT count(*)::int AS total FROM sales WHERE business_id = $1', [getBusinessId(response)])
      response.json({ success: true, data: result.rows, meta: { page, pageSize, total: count.rows[0].total } })
    } catch (error) { next(error) }
  })

  router.get('/:id', async (request, response, next) => {
    try {
      const sale = await pool.query(
        `SELECT id, sale_number AS "saleNumber", customer_id AS "customerId", transaction_date AS "transactionDate",
                subtotal, discount_amount AS "discountAmount", tax_amount AS "taxAmount", total, amount_paid AS "amountPaid",
                outstanding_amount AS "outstandingAmount", payment_status AS "paymentStatus", sale_status AS "saleStatus", notes
         FROM sales WHERE business_id = $1 AND id = $2`,
        [getBusinessId(response), request.params.id],
      )
      if (!sale.rowCount) { fail(response, 404, 'SALE_NOT_FOUND', 'Sale not found.'); return }
      const [items, payments] = await Promise.all([
        pool.query('SELECT id, product_id AS "productId", historical_name AS name, historical_sku AS sku, quantity, unit_selling_price AS "unitPrice", discount_amount AS "discountAmount", tax_amount AS "taxAmount", line_total AS "lineTotal" FROM sale_items WHERE business_id = $1 AND sale_id = $2', [getBusinessId(response), request.params.id]),
        pool.query("SELECT id, amount, method, reference, payment_date AS \"paymentDate\" FROM payments WHERE business_id = $1 AND sale_id = $2 AND payment_type = 'Sale' ORDER BY payment_date", [getBusinessId(response), request.params.id]),
      ])
      response.json({ success: true, data: { ...sale.rows[0], items: items.rows, payments: payments.rows } })
    } catch (error) { next(error) }
  })

  router.post(['/', '/pos'], async (request, response, next) => {
    const body = request.body && typeof request.body === 'object' ? request.body as Record<string, unknown> : {}
    const parsed = saleSchema.safeParse({ ...body, idempotencyKey: request.get('Idempotency-Key') ?? body.idempotencyKey })
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid point-of-sale request.', parsed.error.flatten()); return }
    if (new Set(parsed.data.items.map((item) => item.productId)).size !== parsed.data.items.length) {
      fail(response, 400, 'DUPLICATE_SALE_ITEM', 'Each product may only appear once in a sale.')
      return
    }
    const businessId = getBusinessId(response)
    const userId = getUserId(response)
    const salePayloadHash = idempotencyPayloadHash({
      customerId: parsed.data.customerId,
      notes: parsed.data.notes,
      discountAmount: parsed.data.discountAmount,
      taxAmount: parsed.data.taxAmount,
      items: parsed.data.items,
      payment: parsed.data.payment ?? null,
    })
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`${businessId}:sale:${parsed.data.idempotencyKey}`])
      if (parsed.data.idempotencyKey) {
        const existing = await client.query<{ id: string; sale_number: string; idempotency_payload_hash: string | null }>(
          'SELECT id, sale_number, idempotency_payload_hash FROM sales WHERE business_id = $1 AND idempotency_key = $2',
          [businessId, parsed.data.idempotencyKey],
        )
        if (existing.rowCount) {
          if (existing.rows[0]!.idempotency_payload_hash !== salePayloadHash) {
            await client.query('ROLLBACK')
            fail(response, 409, 'IDEMPOTENCY_KEY_REUSED', 'This idempotency key was already used for a different sale request.')
            return
          }
          await client.query('COMMIT')
          response.status(200).json({ success: true, data: existing.rows[0], idempotent: true })
          return
        }
      }
      if (parsed.data.customerId) {
        const customer = await client.query('SELECT 1 FROM customers WHERE business_id = $1 AND id = $2 AND status = $3', [businessId, parsed.data.customerId, 'Active'])
        if (!customer.rowCount) { await client.query('ROLLBACK'); fail(response, 400, 'INVALID_CUSTOMER', 'Customer is not available in this business.'); return }
      }
      let subtotal = 0n
      let itemDiscounts = 0n
      let itemTaxes = 0n
      const saleItems: Array<{ id: string; name: string; sku: string; quantity: string; price: string; cost: string; discount: string; tax: string; lineTotal: string }> = []
      for (const item of parsed.data.items) {
        const product = await client.query<{ id: string; name: string; sku: string; selling_price: string; cost_price: string; available_stock: string; tracks_stock: boolean }>(
          'SELECT id, name, sku, selling_price, cost_price, available_stock, tracks_stock FROM products WHERE business_id = $1 AND id = $2 AND archived = false FOR UPDATE',
          [businessId, item.productId],
        )
        if (!product.rowCount) { await client.query('ROLLBACK'); fail(response, 400, 'INVALID_PRODUCT', 'A selected product is not available in this business.', { productId: item.productId }); return }
        const p = product.rows[0]!
        if (p.tracks_stock && toScaled(p.available_stock) < toScaled(item.quantity)) {
          await client.query('ROLLBACK'); fail(response, 409, 'INSUFFICIENT_STOCK', `Insufficient stock for ${p.name}.`, { availableStock: p.available_stock }); return
        }
        const price = p.selling_price
        const gross = multiplyScaled(toScaled(price), toScaled(item.quantity))
        const discount = toScaled(item.discountAmount)
        const tax = toScaled(item.taxAmount)
        if (discount > gross) { await client.query('ROLLBACK'); fail(response, 400, 'INVALID_DISCOUNT', 'Item discount cannot exceed its line amount.'); return }
        const lineTotal = gross - discount + tax
        subtotal += gross
        itemDiscounts += discount
        itemTaxes += tax
        saleItems.push({ id: p.id, name: p.name, sku: p.sku, quantity: item.quantity, price, cost: p.cost_price, discount: fromScaled(discount), tax: fromScaled(tax), lineTotal: fromScaled(lineTotal) })
      }
      const discountAmount = toScaled(parsed.data.discountAmount)
      const taxAmount = toScaled(parsed.data.taxAmount)
      if (discountAmount + itemDiscounts > subtotal) { await client.query('ROLLBACK'); fail(response, 400, 'INVALID_DISCOUNT', 'Total discounts cannot exceed subtotal.'); return }
      const total = subtotal - discountAmount - itemDiscounts + taxAmount + itemTaxes
      const amountPaid = parsed.data.payment ? toScaled(parsed.data.payment.amount) : 0n
      if (amountPaid > total) { await client.query('ROLLBACK'); fail(response, 400, 'PAYMENT_EXCEEDS_TOTAL', 'Payment cannot exceed the sale total.'); return }
      const subtotalText = fromScaled(subtotal)
      const discountText = fromScaled(discountAmount + itemDiscounts)
      const taxText = fromScaled(taxAmount + itemTaxes)
      const totalText = fromScaled(total)
      const amountPaidText = fromScaled(amountPaid)
      const outstandingText = fromScaled(total - amountPaid)
      const number = `SALE-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`
      const inserted = await client.query(
        `INSERT INTO sales(business_id, customer_id, cashier_id, sale_number, subtotal, discount_amount, tax_amount, total,
          amount_paid, outstanding_amount, payment_status, notes, idempotency_key, idempotency_payload_hash)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id, sale_number AS "saleNumber"` ,
        [businessId, parsed.data.customerId ?? null, userId, number, subtotalText, discountText, taxText,
          totalText, amountPaidText, outstandingText, amountPaid === 0n ? 'Unpaid' : amountPaid === total ? 'Paid' : 'Partially Paid',
          parsed.data.notes ?? null, parsed.data.idempotencyKey, salePayloadHash],
      )
      const saleId = inserted.rows[0]!.id as string
      for (const item of saleItems) {
        await client.query(
          `INSERT INTO sale_items(business_id, sale_id, product_id, historical_name, historical_sku, quantity,
             unit_selling_price, unit_cost_snapshot, discount_amount, tax_amount, line_total)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [businessId, saleId, item.id, item.name, item.sku, item.quantity, item.price, item.cost, item.discount, item.tax, item.lineTotal],
        )
        const stock = await client.query<{ available_stock: string }>('SELECT available_stock FROM products WHERE business_id = $1 AND id = $2', [businessId, item.id])
        const previous = stock.rows[0]!.available_stock
        const nextQuantity = fromScaled(toScaled(previous) - toScaled(item.quantity))
        await client.query('UPDATE products SET available_stock = available_stock - $1::numeric, updated_at = now() WHERE business_id = $2 AND id = $3 AND tracks_stock = true', [item.quantity, businessId, item.id])
        await client.query(
          `INSERT INTO stock_movements(business_id, product_id, type, quantity_change, previous_quantity, new_quantity, reference, created_by)
           SELECT $1,$2,'sale',$3,$4,$5,$6,$7 WHERE (SELECT tracks_stock FROM products WHERE business_id = $1 AND id = $2)`,
          [businessId, item.id, `-${item.quantity}`, previous, nextQuantity, number, userId],
        )
      }
      if (parsed.data.payment) {
        await client.query(
          `INSERT INTO payments(business_id, sale_id, payment_type, amount, method, reference, recorded_by, idempotency_key)
           VALUES ($1,$2,'Sale',$3,$4,$5,$6,$7)`,
          [businessId, saleId, amountPaidText, parsed.data.payment.method, parsed.data.payment.reference ?? null, userId,
            `${parsed.data.idempotencyKey}:initial`, idempotencyPayloadHash({ saleId, payment: parsed.data.payment })],
        )
      }
      await audit(client, businessId, userId, 'sale.created', 'sale', saleId, { saleNumber: number })
      await client.query('COMMIT')
      response.status(201).json({ success: true, data: { ...inserted.rows[0], total: totalText, amountPaid: amountPaidText, outstandingAmount: outstandingText } })
    } catch (error) {
      await client.query('ROLLBACK')
      if (parsed.data.idempotencyKey && typeof error === 'object' && error && 'code' in error && error.code === '23505') {
        const existing = await pool.query<{ id: string; saleNumber: string; idempotency_payload_hash: string | null }>(
          'SELECT id, sale_number AS "saleNumber", idempotency_payload_hash FROM sales WHERE business_id = $1 AND idempotency_key = $2',
          [businessId, parsed.data.idempotencyKey],
        )
        if (existing.rowCount) {
          if (existing.rows[0]!.idempotency_payload_hash !== salePayloadHash) {
            fail(response, 409, 'IDEMPOTENCY_KEY_REUSED', 'This idempotency key was already used for a different sale request.')
            return
          }
          response.status(200).json({ success: true, data: existing.rows[0], idempotent: true })
          return
        }
      }
      next(error)
    } finally { client.release() }
  })

  router.post('/:id/payments', async (request, response, next) => {
    const body = request.body && typeof request.body === 'object' ? request.body as Record<string, unknown> : {}
    const parsed = paymentSchema.extend({ idempotencyKey: z.string().trim().min(1).max(200) })
      .safeParse({ ...body, idempotencyKey: request.get('Idempotency-Key') ?? body.idempotencyKey })
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid sale payment.', parsed.error.flatten()); return }
    const payloadHash = idempotencyPayloadHash({
      saleId: request.params.id,
      amount: parsed.data.amount,
      method: parsed.data.method,
      reference: parsed.data.reference ?? null,
    })
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`${getBusinessId(response)}:sale-payment:${parsed.data.idempotencyKey}`])
      const row = await client.query<{ total: string; amount_paid: string; sale_status: string }>(
        'SELECT total, amount_paid, sale_status FROM sales WHERE business_id = $1 AND id = $2 FOR UPDATE',
        [getBusinessId(response), request.params.id],
      )
      if (!row.rowCount) { await client.query('ROLLBACK'); fail(response, 404, 'SALE_NOT_FOUND', 'Sale not found.'); return }
      const repeated = await client.query<{ sale_id: string | null; idempotency_payload_hash: string | null }>(
        `SELECT sale_id, idempotency_payload_hash FROM payments
         WHERE business_id = $1 AND payment_type = 'Sale' AND idempotency_key = $2`,
        [getBusinessId(response), parsed.data.idempotencyKey],
      )
      if (repeated.rowCount) {
        await client.query('ROLLBACK')
        if (repeated.rows[0]!.sale_id !== request.params.id) {
          fail(response, 409, 'IDEMPOTENCY_KEY_REUSED', 'This idempotency key was already used for a different payment.')
          return
        }
        if (repeated.rows[0]!.idempotency_payload_hash !== payloadHash) {
          fail(response, 409, 'IDEMPOTENCY_KEY_REUSED', 'This idempotency key was already used with a different payment request.')
          return
        }
        response.status(200).json({ success: true, data: { idempotent: true } })
        return
      }
      if (['Cancelled', 'Refunded'].includes(row.rows[0]!.sale_status)) { await client.query('ROLLBACK'); fail(response, 409, 'SALE_CLOSED', 'This sale cannot receive payments.'); return }
      const total = toScaled(row.rows[0]!.total)
      const paid = toScaled(row.rows[0]!.amount_paid) + toScaled(parsed.data.amount)
      if (paid > total) { await client.query('ROLLBACK'); fail(response, 409, 'PAYMENT_EXCEEDS_BALANCE', 'Payment exceeds the outstanding balance.', { due: fromScaled(total - toScaled(row.rows[0]!.amount_paid)) }); return }
      const paidText = fromScaled(paid)
      const dueText = fromScaled(total - paid)
      await client.query(
        `INSERT INTO payments(business_id, sale_id, payment_type, amount, method, reference, recorded_by, idempotency_key, idempotency_payload_hash)
         VALUES ($1,$2,'Sale',$3,$4,$5,$6,$7,$8)`,
        [getBusinessId(response), request.params.id, parsed.data.amount, parsed.data.method, parsed.data.reference ?? null, getUserId(response), parsed.data.idempotencyKey, payloadHash],
      )
      await client.query(
        `UPDATE sales SET amount_paid = $1, outstanding_amount = total - $1,
         payment_status = CASE WHEN $1 = 0 THEN 'Unpaid' WHEN $1 >= total THEN 'Paid' ELSE 'Partially Paid' END, updated_at = now()
         WHERE business_id = $2 AND id = $3`,
        [paidText, getBusinessId(response), request.params.id],
      )
      await audit(client, getBusinessId(response), getUserId(response), 'sale.payment_recorded', 'sale', request.params.id, { amount: parsed.data.amount })
      await client.query('COMMIT')
      response.status(201).json({ success: true, data: { amountPaid: paidText, outstandingAmount: dueText } })
    } catch (error) { await client.query('ROLLBACK'); next(error) } finally { client.release() }
  })

  router.post('/:id/refunds', async (request, response, next) => {
    const body = request.body && typeof request.body === 'object' ? request.body as Record<string, unknown> : {}
    const parsed = z.object({ itemId: z.string().uuid(), quantity: positiveDecimal, reason: z.string().trim().max(1000).optional(), restock: z.boolean().optional().default(true), method: z.enum(['Cash', 'Mobile Money', 'Bank Transfer', 'Other']).optional().default('Cash'), idempotencyKey: z.string().trim().min(1).max(200) }).safeParse({ ...body, idempotencyKey: request.get('Idempotency-Key') ?? body.idempotencyKey })
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid refund.', parsed.error.flatten()); return }
    const refundPayloadHash = idempotencyPayloadHash({
      saleId: request.params.id,
      itemId: parsed.data.itemId,
      quantity: parsed.data.quantity,
      reason: parsed.data.reason ?? null,
      restock: parsed.data.restock,
      method: parsed.data.method,
    })
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`${getBusinessId(response)}:sale-refund:${parsed.data.idempotencyKey}`])
      const repeated = await client.query<{ sale_id: string | null; idempotency_payload_hash: string | null }>(
        `SELECT sale_id, idempotency_payload_hash FROM payments
         WHERE business_id = $1 AND payment_type = 'Refund' AND idempotency_key = $2`,
        [getBusinessId(response), parsed.data.idempotencyKey],
      )
      if (repeated.rowCount) {
        await client.query('ROLLBACK')
        if (repeated.rows[0]!.sale_id !== request.params.id || repeated.rows[0]!.idempotency_payload_hash !== refundPayloadHash) {
          fail(response, 409, 'IDEMPOTENCY_KEY_REUSED', 'This idempotency key was already used for a different refund request.')
          return
        }
        response.status(200).json({ success: true, data: { idempotent: true } })
        return
      }
      const item = await client.query<{ id: string; product_id: string | null; quantity: string; unit_selling_price: string; discount_amount: string; line_total: string; sale_id: string }>(
        `SELECT id, product_id, quantity, unit_selling_price, discount_amount, line_total, sale_id
         FROM sale_items WHERE business_id = $1 AND sale_id = $2 AND id = $3 FOR UPDATE`,
        [getBusinessId(response), request.params.id, parsed.data.itemId],
      )
      if (!item.rowCount) { await client.query('ROLLBACK'); fail(response, 404, 'SALE_ITEM_NOT_FOUND', 'Sale item not found.'); return }
      const saleItem = item.rows[0]!
      const already = await client.query<{ quantity: string }>('SELECT COALESCE(sum(quantity),0)::text AS quantity FROM refund_items WHERE business_id = $1 AND sale_item_id = $2', [getBusinessId(response), saleItem.id])
      const remaining = toScaled(saleItem.quantity) - toScaled(already.rows[0]!.quantity)
      const refundQuantity = toScaled(parsed.data.quantity)
      if (refundQuantity > remaining) { await client.query('ROLLBACK'); fail(response, 409, 'REFUND_EXCEEDS_REMAINING', 'Refund quantity exceeds the remaining sold quantity.', { remaining: fromScaled(remaining) }); return }
      const sale = await client.query<{ total: string; amount_paid: string; sale_status: string }>(
        'SELECT total, amount_paid, sale_status FROM sales WHERE business_id = $1 AND id = $2 FOR UPDATE',
        [getBusinessId(response), request.params.id],
      )
      if (!sale.rowCount || sale.rows[0]!.sale_status === 'Cancelled') { await client.query('ROLLBACK'); fail(response, 409, 'SALE_CLOSED', 'Cancelled sales cannot be refunded.'); return }
      const refundAmount = divideScaledRatio(toScaled(saleItem.line_total), refundQuantity, toScaled(saleItem.quantity))
      if (refundAmount <= 0n) { await client.query('ROLLBACK'); fail(response, 400, 'REFUND_AMOUNT_TOO_SMALL', 'The requested quantity does not produce a refundable amount.'); return }
      if (refundAmount > toScaled(sale.rows[0]!.amount_paid)) { await client.query('ROLLBACK'); fail(response, 409, 'REFUND_EXCEEDS_PAID', 'Refund cannot exceed the amount paid for this sale.'); return }
      const refundAmountText = fromScaled(refundAmount)
      await client.query(
        `INSERT INTO refund_items(business_id, sale_id, sale_item_id, quantity, amount, restock, reason, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [getBusinessId(response), request.params.id, saleItem.id, parsed.data.quantity, refundAmountText, parsed.data.restock, parsed.data.reason ?? null, getUserId(response)],
      )
      if (parsed.data.restock && saleItem.product_id) {
        const product = await client.query<{ available_stock: string }>('SELECT available_stock FROM products WHERE business_id = $1 AND id = $2 FOR UPDATE', [getBusinessId(response), saleItem.product_id])
        if (product.rowCount) {
          const previous = product.rows[0]!.available_stock
          const updated = fromScaled(toScaled(previous) + refundQuantity)
          await client.query('UPDATE products SET available_stock = available_stock + $1::numeric WHERE business_id = $2 AND id = $3', [parsed.data.quantity, getBusinessId(response), saleItem.product_id])
          await client.query(
            `INSERT INTO stock_movements(business_id, product_id, type, quantity_change, previous_quantity, new_quantity, reference, reason, created_by)
             VALUES ($1,$2,'sale_reversal',$3,$4,$5,$6,$7,$8)`,
            [getBusinessId(response), saleItem.product_id, parsed.data.quantity, previous, updated, request.params.id, parsed.data.reason ?? 'Sale refund', getUserId(response)],
          )
        }
      }
      await client.query(
        `INSERT INTO payments(business_id, sale_id, payment_type, amount, method, recorded_by, idempotency_key, idempotency_payload_hash)
         VALUES ($1,$2,'Refund',$3,$4,$5,$6,$7)`,
        [getBusinessId(response), request.params.id, refundAmountText, parsed.data.method, getUserId(response), parsed.data.idempotencyKey, refundPayloadHash],
      )
      const totals = await client.query<{ total: string; amount_paid: string; refunded: string }>(
        `SELECT s.total, s.amount_paid, COALESCE((SELECT sum(amount) FROM refund_items WHERE business_id = s.business_id AND sale_id = s.id),0)::text AS refunded
         FROM sales s WHERE s.business_id = $1 AND s.id = $2 FOR UPDATE`,
        [getBusinessId(response), request.params.id],
      )
      const refundTotal = toScaled(totals.rows[0]!.refunded)
      const currentTotal = toScaled(totals.rows[0]!.total)
      const currentPaid = toScaled(totals.rows[0]!.amount_paid)
      const total = currentTotal - refundAmount
      const paid = currentPaid > refundAmount ? currentPaid - refundAmount : 0n
      const status = total === 0n ? 'Refunded' : 'Partially Refunded'
      const totalText = fromScaled(total)
      const paidText = fromScaled(paid)
      await client.query('UPDATE sales SET total = $1, amount_paid = $2, outstanding_amount = greatest(0, $1::numeric - $2::numeric), sale_status = $3, payment_status = CASE WHEN $2::numeric >= $1::numeric THEN \'Paid\' WHEN $2::numeric > 0 THEN \'Partially Paid\' ELSE \'Unpaid\' END, updated_at = now() WHERE business_id = $4 AND id = $5', [totalText, paidText, status, getBusinessId(response), request.params.id])
      await audit(client, getBusinessId(response), getUserId(response), 'sale.refunded', 'sale', request.params.id, { amount: refundAmountText, cumulativeRefunds: fromScaled(refundTotal) })
      await client.query('COMMIT')
      response.status(201).json({ success: true, data: { refundAmount: refundAmountText, saleStatus: status } })
    } catch (error) { await client.query('ROLLBACK'); next(error) } finally { client.release() }
  })
  return router
}
