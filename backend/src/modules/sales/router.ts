import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { audit, fail, getBusinessId, getUserId, pagination } from '../shared.js'

const paymentSchema = z.object({
  amount: z.coerce.number().positive(),
  method: z.enum(['Cash', 'Mobile Money', 'Bank Transfer', 'Other']),
  reference: z.string().trim().max(200).optional(),
})
const saleSchema = z.object({
  customerId: z.string().uuid().optional().nullable(),
  notes: z.string().trim().max(5000).optional().nullable(),
  discountAmount: z.coerce.number().min(0).optional().default(0),
  taxAmount: z.coerce.number().min(0).optional().default(0),
  idempotencyKey: z.string().trim().min(1).max(200).optional(),
  items: z.array(z.object({
    productId: z.string().uuid(),
    quantity: z.coerce.number().positive(),
    discountAmount: z.coerce.number().min(0).optional().default(0),
    taxAmount: z.coerce.number().min(0).optional().default(0),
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
    const parsed = saleSchema.safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid point-of-sale request.', parsed.error.flatten()); return }
    if (new Set(parsed.data.items.map((item) => item.productId)).size !== parsed.data.items.length) {
      fail(response, 400, 'DUPLICATE_SALE_ITEM', 'Each product may only appear once in a sale.')
      return
    }
    const businessId = getBusinessId(response)
    const userId = getUserId(response)
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      if (parsed.data.idempotencyKey) {
        const existing = await client.query('SELECT id, sale_number FROM sales WHERE business_id = $1 AND idempotency_key = $2', [businessId, parsed.data.idempotencyKey])
        if (existing.rowCount) {
          await client.query('COMMIT')
          response.status(200).json({ success: true, data: existing.rows[0], idempotent: true })
          return
        }
      }
      if (parsed.data.customerId) {
        const customer = await client.query('SELECT 1 FROM customers WHERE business_id = $1 AND id = $2 AND status = $3', [businessId, parsed.data.customerId, 'Active'])
        if (!customer.rowCount) { await client.query('ROLLBACK'); fail(response, 400, 'INVALID_CUSTOMER', 'Customer is not available in this business.'); return }
      }
      let subtotal = 0
      let itemDiscounts = 0
      let itemTaxes = 0
      const saleItems: Array<{ id: string; name: string; sku: string; quantity: number; price: number; cost: number; discount: number; tax: number; lineTotal: number }> = []
      for (const item of parsed.data.items) {
        const product = await client.query<{ id: string; name: string; sku: string; selling_price: string; cost_price: string; available_stock: string; tracks_stock: boolean }>(
          'SELECT id, name, sku, selling_price, cost_price, available_stock, tracks_stock FROM products WHERE business_id = $1 AND id = $2 AND archived = false FOR UPDATE',
          [businessId, item.productId],
        )
        if (!product.rowCount) { await client.query('ROLLBACK'); fail(response, 400, 'INVALID_PRODUCT', 'A selected product is not available in this business.', { productId: item.productId }); return }
        const p = product.rows[0]!
        if (p.tracks_stock && Number(p.available_stock) < item.quantity) {
          await client.query('ROLLBACK'); fail(response, 409, 'INSUFFICIENT_STOCK', `Insufficient stock for ${p.name}.`, { availableStock: Number(p.available_stock) }); return
        }
        const price = Number(p.selling_price)
        const gross = price * item.quantity
        if (item.discountAmount > gross) { await client.query('ROLLBACK'); fail(response, 400, 'INVALID_DISCOUNT', 'Item discount cannot exceed its line amount.'); return }
        const lineTotal = gross - item.discountAmount + item.taxAmount
        subtotal += gross
        itemDiscounts += item.discountAmount
        itemTaxes += item.taxAmount
        saleItems.push({ id: p.id, name: p.name, sku: p.sku, quantity: item.quantity, price, cost: Number(p.cost_price), discount: item.discountAmount, tax: item.taxAmount, lineTotal })
      }
      if (parsed.data.discountAmount + itemDiscounts > subtotal) { await client.query('ROLLBACK'); fail(response, 400, 'INVALID_DISCOUNT', 'Total discounts cannot exceed subtotal.'); return }
      const total = Math.max(0, subtotal - parsed.data.discountAmount - itemDiscounts + parsed.data.taxAmount + itemTaxes)
      const amountPaid = parsed.data.payment?.amount ?? 0
      if (amountPaid > total) { await client.query('ROLLBACK'); fail(response, 400, 'PAYMENT_EXCEEDS_TOTAL', 'Payment cannot exceed the sale total.'); return }
      const number = `SALE-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`
      const inserted = await client.query(
        `INSERT INTO sales(business_id, customer_id, cashier_id, sale_number, subtotal, discount_amount, tax_amount, total,
          amount_paid, outstanding_amount, payment_status, notes, idempotency_key)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id, sale_number AS "saleNumber"`,
        [businessId, parsed.data.customerId ?? null, userId, number, subtotal, parsed.data.discountAmount + itemDiscounts, parsed.data.taxAmount + itemTaxes,
          total, amountPaid, total - amountPaid, amountPaid === 0 ? 'Unpaid' : amountPaid === total ? 'Paid' : 'Partially Paid',
          parsed.data.notes ?? null, parsed.data.idempotencyKey ?? null],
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
        const previous = Number(stock.rows[0]!.available_stock)
        const nextQuantity = previous - item.quantity
        await client.query('UPDATE products SET available_stock = $1, updated_at = now() WHERE business_id = $2 AND id = $3 AND tracks_stock = true', [nextQuantity, businessId, item.id])
        await client.query(
          `INSERT INTO stock_movements(business_id, product_id, type, quantity_change, previous_quantity, new_quantity, reference, created_by)
           SELECT $1,$2,'sale',$3,$4,$5,$6,$7 WHERE (SELECT tracks_stock FROM products WHERE business_id = $1 AND id = $2)`,
          [businessId, item.id, -item.quantity, previous, nextQuantity, number, userId],
        )
      }
      if (parsed.data.payment) {
        await client.query(
          `INSERT INTO payments(business_id, sale_id, payment_type, amount, method, reference, recorded_by)
           VALUES ($1,$2,'Sale',$3,$4,$5,$6)`,
          [businessId, saleId, amountPaid, parsed.data.payment.method, parsed.data.payment.reference ?? null, userId],
        )
      }
      await audit(client, businessId, userId, 'sale.created', 'sale', saleId, { saleNumber: number })
      await client.query('COMMIT')
      response.status(201).json({ success: true, data: { ...inserted.rows[0], total, amountPaid, outstandingAmount: total - amountPaid } })
    } catch (error) {
      await client.query('ROLLBACK')
      if (parsed.data.idempotencyKey && typeof error === 'object' && error && 'code' in error && error.code === '23505') {
        const existing = await pool.query(
          'SELECT id, sale_number AS "saleNumber" FROM sales WHERE business_id = $1 AND idempotency_key = $2',
          [businessId, parsed.data.idempotencyKey],
        )
        if (existing.rowCount) { response.status(200).json({ success: true, data: existing.rows[0], idempotent: true }); return }
      }
      next(error)
    } finally { client.release() }
  })

  router.post('/:id/payments', async (request, response, next) => {
    const parsed = paymentSchema.safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid sale payment.', parsed.error.flatten()); return }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const row = await client.query<{ total: string; amount_paid: string; sale_status: string }>(
        'SELECT total, amount_paid, sale_status FROM sales WHERE business_id = $1 AND id = $2 FOR UPDATE',
        [getBusinessId(response), request.params.id],
      )
      if (!row.rowCount) { await client.query('ROLLBACK'); fail(response, 404, 'SALE_NOT_FOUND', 'Sale not found.'); return }
      if (['Cancelled', 'Refunded'].includes(row.rows[0]!.sale_status)) { await client.query('ROLLBACK'); fail(response, 409, 'SALE_CLOSED', 'This sale cannot receive payments.'); return }
      const total = Number(row.rows[0]!.total)
      const paid = Number(row.rows[0]!.amount_paid) + parsed.data.amount
      if (paid > total) { await client.query('ROLLBACK'); fail(response, 409, 'PAYMENT_EXCEEDS_BALANCE', 'Payment exceeds the outstanding balance.', { due: total - Number(row.rows[0]!.amount_paid) }); return }
      await client.query(
        `INSERT INTO payments(business_id, sale_id, payment_type, amount, method, reference, recorded_by)
         VALUES ($1,$2,'Sale',$3,$4,$5,$6)`,
        [getBusinessId(response), request.params.id, parsed.data.amount, parsed.data.method, parsed.data.reference ?? null, getUserId(response)],
      )
      await client.query(
        `UPDATE sales SET amount_paid = $1, outstanding_amount = total - $1,
         payment_status = CASE WHEN $1 = 0 THEN 'Unpaid' WHEN $1 >= total THEN 'Paid' ELSE 'Partially Paid' END, updated_at = now()
         WHERE business_id = $2 AND id = $3`,
        [paid, getBusinessId(response), request.params.id],
      )
      await audit(client, getBusinessId(response), getUserId(response), 'sale.payment_recorded', 'sale', request.params.id, { amount: parsed.data.amount })
      await client.query('COMMIT')
      response.status(201).json({ success: true, data: { amountPaid: paid, outstandingAmount: total - paid } })
    } catch (error) { await client.query('ROLLBACK'); next(error) } finally { client.release() }
  })

  router.post('/:id/refunds', async (request, response, next) => {
    const parsed = z.object({ itemId: z.string().uuid(), quantity: z.coerce.number().positive(), reason: z.string().trim().max(1000).optional(), restock: z.boolean().optional().default(true), method: z.enum(['Cash', 'Mobile Money', 'Bank Transfer', 'Other']).optional().default('Cash') }).safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid refund.', parsed.error.flatten()); return }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const item = await client.query<{ id: string; product_id: string | null; quantity: string; unit_selling_price: string; discount_amount: string; line_total: string; sale_id: string }>(
        `SELECT id, product_id, quantity, unit_selling_price, discount_amount, line_total, sale_id
         FROM sale_items WHERE business_id = $1 AND sale_id = $2 AND id = $3 FOR UPDATE`,
        [getBusinessId(response), request.params.id, parsed.data.itemId],
      )
      if (!item.rowCount) { await client.query('ROLLBACK'); fail(response, 404, 'SALE_ITEM_NOT_FOUND', 'Sale item not found.'); return }
      const saleItem = item.rows[0]!
      const already = await client.query<{ quantity: string }>('SELECT COALESCE(sum(quantity),0)::text AS quantity FROM refund_items WHERE business_id = $1 AND sale_item_id = $2', [getBusinessId(response), saleItem.id])
      const remaining = Number(saleItem.quantity) - Number(already.rows[0]!.quantity)
      if (parsed.data.quantity > remaining) { await client.query('ROLLBACK'); fail(response, 409, 'REFUND_EXCEEDS_REMAINING', 'Refund quantity exceeds the remaining sold quantity.', { remaining }); return }
      const sale = await client.query<{ total: string; amount_paid: string; sale_status: string }>(
        'SELECT total, amount_paid, sale_status FROM sales WHERE business_id = $1 AND id = $2 FOR UPDATE',
        [getBusinessId(response), request.params.id],
      )
      if (!sale.rowCount || sale.rows[0]!.sale_status === 'Cancelled') { await client.query('ROLLBACK'); fail(response, 409, 'SALE_CLOSED', 'Cancelled sales cannot be refunded.'); return }
      const unitNet = Number(saleItem.line_total) / Number(saleItem.quantity)
      const refundAmount = unitNet * parsed.data.quantity
      if (refundAmount > Number(sale.rows[0]!.amount_paid)) { await client.query('ROLLBACK'); fail(response, 409, 'REFUND_EXCEEDS_PAID', 'Refund cannot exceed the amount paid for this sale.'); return }
      await client.query(
        `INSERT INTO refund_items(business_id, sale_id, sale_item_id, quantity, amount, restock, reason, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [getBusinessId(response), request.params.id, saleItem.id, parsed.data.quantity, refundAmount, parsed.data.restock, parsed.data.reason ?? null, getUserId(response)],
      )
      if (parsed.data.restock && saleItem.product_id) {
        const product = await client.query<{ available_stock: string }>('SELECT available_stock FROM products WHERE business_id = $1 AND id = $2 FOR UPDATE', [getBusinessId(response), saleItem.product_id])
        if (product.rowCount) {
          const previous = Number(product.rows[0]!.available_stock)
          const updated = previous + parsed.data.quantity
          await client.query('UPDATE products SET available_stock = $1 WHERE business_id = $2 AND id = $3', [updated, getBusinessId(response), saleItem.product_id])
          await client.query(
            `INSERT INTO stock_movements(business_id, product_id, type, quantity_change, previous_quantity, new_quantity, reference, reason, created_by)
             VALUES ($1,$2,'sale_reversal',$3,$4,$5,$6,$7,$8)`,
            [getBusinessId(response), saleItem.product_id, parsed.data.quantity, previous, updated, request.params.id, parsed.data.reason ?? 'Sale refund', getUserId(response)],
          )
        }
      }
      await client.query(
        `INSERT INTO payments(business_id, sale_id, payment_type, amount, method, recorded_by)
         VALUES ($1,$2,'Refund',$3,$4,$5)`,
        [getBusinessId(response), request.params.id, refundAmount, parsed.data.method, getUserId(response)],
      )
      const totals = await client.query<{ total: string; amount_paid: string; refunded: string }>(
        `SELECT s.total, s.amount_paid, COALESCE((SELECT sum(amount) FROM refund_items WHERE business_id = s.business_id AND sale_id = s.id),0)::text AS refunded
         FROM sales s WHERE s.business_id = $1 AND s.id = $2 FOR UPDATE`,
        [getBusinessId(response), request.params.id],
      )
      const total = Math.max(0, Number(totals.rows[0]!.total) - refundAmount)
      const refundTotal = Number(totals.rows[0]!.refunded)
      const priorRefunds = refundTotal - refundAmount
      const originalTotal = Number(totals.rows[0]!.total) + priorRefunds
      const status = refundTotal >= originalTotal ? 'Refunded' : 'Partially Refunded'
      const paid = Math.max(0, Number(totals.rows[0]!.amount_paid) - refundAmount)
      await client.query('UPDATE sales SET total = $1, amount_paid = $2, outstanding_amount = greatest(0, $1 - $2), sale_status = $3, payment_status = CASE WHEN $2 >= $1 THEN \'Paid\' WHEN $2 > 0 THEN \'Partially Paid\' ELSE \'Unpaid\' END, updated_at = now() WHERE business_id = $4 AND id = $5', [total, paid, status, getBusinessId(response), request.params.id])
      await audit(client, getBusinessId(response), getUserId(response), 'sale.refunded', 'sale', request.params.id, { amount: refundAmount })
      await client.query('COMMIT')
      response.status(201).json({ success: true, data: { refundAmount, saleStatus: status } })
    } catch (error) { await client.query('ROLLBACK'); next(error) } finally { client.release() }
  })
  return router
}
