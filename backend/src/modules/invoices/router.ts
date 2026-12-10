import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { audit, fail, getBusinessId, getUserId, pagination } from '../shared.js'

const invoiceSchema = z.object({
  customerId: z.string().uuid(),
  issueDate: z.string().date(),
  dueDate: z.string().date(),
  currency: z.string().trim().length(3).optional().default('GHS'),
  discountAmount: z.coerce.number().min(0).optional().default(0),
  notes: z.string().trim().max(5000).optional().nullable(),
  paymentTerms: z.string().trim().max(1000).optional().nullable(),
  items: z.array(z.object({
    description: z.string().trim().min(1).max(500),
    productId: z.string().uuid().optional().nullable(),
    quantity: z.coerce.number().positive(),
    unitPrice: z.coerce.number().min(0),
    discountAmount: z.coerce.number().min(0).optional().default(0),
    taxAmount: z.coerce.number().min(0).optional().default(0),
  })).min(1).max(100),
})
const paymentSchema = z.object({
  amount: z.coerce.number().positive(),
  method: z.enum(['Cash', 'Mobile Money', 'Bank Transfer', 'Other']),
  reference: z.string().trim().max(200).optional(),
})

export function createInvoicesRouter(pool: Pool) {
  const router = Router()
  router.get('/', async (request, response, next) => {
    const { page, pageSize, offset } = pagination(request.query)
    try {
      const result = await pool.query(
        `SELECT i.id, i.invoice_number AS "invoiceNumber", i.customer_id AS "customerId", c.name AS "customerName",
                i.issue_date AS "issueDate", i.due_date AS "dueDate", i.currency, i.subtotal,
                i.discount_amount AS "discountAmount", i.tax_amount AS "taxAmount", i.total,
                i.amount_paid AS "amountPaid", i.outstanding_amount AS "outstandingAmount", i.status, i.notes
         FROM invoices i JOIN customers c ON c.business_id = i.business_id AND c.id = i.customer_id
         WHERE i.business_id = $1 ORDER BY i.issue_date DESC, i.created_at DESC LIMIT $2 OFFSET $3`,
        [getBusinessId(response), pageSize, offset],
      )
      const count = await pool.query('SELECT count(*)::int AS total FROM invoices WHERE business_id = $1', [getBusinessId(response)])
      response.json({ success: true, data: result.rows, meta: { page, pageSize, total: count.rows[0].total } })
    } catch (error) { next(error) }
  })

  router.post('/', async (request, response, next) => {
    const parsed = invoiceSchema.safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid invoice.', parsed.error.flatten()); return }
    const input = parsed.data
    if (input.dueDate < input.issueDate) { fail(response, 400, 'INVALID_DUE_DATE', 'Due date cannot be before issue date.'); return }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const customer = await client.query('SELECT 1 FROM customers WHERE business_id = $1 AND id = $2 AND status = \'Active\'', [getBusinessId(response), input.customerId])
      if (!customer.rowCount) { await client.query('ROLLBACK'); fail(response, 400, 'INVALID_CUSTOMER', 'Customer is not available in this business.'); return }
      let subtotal = 0
      let tax = 0
      const items = input.items.map((item) => {
        const gross = item.quantity * item.unitPrice
        if (item.discountAmount > gross) throw new Error('ITEM_DISCOUNT_EXCEEDS_AMOUNT')
        subtotal += gross
        tax += item.taxAmount
        return { ...item, lineTotal: gross - item.discountAmount + item.taxAmount }
      })
      if (input.discountAmount > subtotal) { await client.query('ROLLBACK'); fail(response, 400, 'INVALID_DISCOUNT', 'Invoice discount cannot exceed subtotal.'); return }
      const total = Math.max(0, subtotal - input.discountAmount + tax)
      const invoiceNumber = `INV-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`
      const invoice = await client.query(
        `INSERT INTO invoices(business_id, customer_id, invoice_number, issue_date, due_date, currency, subtotal,
          discount_amount, tax_amount, total, amount_paid, outstanding_amount, status, notes, payment_terms, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,0,$10,'Sent',$11,$12,$13) RETURNING id, invoice_number AS "invoiceNumber", total, outstanding_amount AS "outstandingAmount"`,
        [getBusinessId(response), input.customerId, invoiceNumber, input.issueDate, input.dueDate, input.currency, subtotal,
          input.discountAmount, tax, total, input.notes ?? null, input.paymentTerms ?? null, getUserId(response)],
      )
      const invoiceId = invoice.rows[0]!.id as string
      for (const item of items) {
        if (item.productId) {
          const exists = await client.query('SELECT 1 FROM products WHERE business_id = $1 AND id = $2 AND archived = false', [getBusinessId(response), item.productId])
          if (!exists.rowCount) { await client.query('ROLLBACK'); fail(response, 400, 'INVALID_PRODUCT', 'Invoice item product is not available in this business.'); return }
        }
        await client.query(
          `INSERT INTO invoice_items(business_id, invoice_id, product_id, description, quantity, unit_price, discount_amount, tax_amount, line_total)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [getBusinessId(response), invoiceId, item.productId ?? null, item.description, item.quantity, item.unitPrice, item.discountAmount, item.taxAmount, item.lineTotal],
        )
      }
      await audit(client, getBusinessId(response), getUserId(response), 'invoice.created', 'invoice', invoiceId, { invoiceNumber })
      await client.query('COMMIT')
      response.status(201).json({ success: true, data: invoice.rows[0] })
    } catch (error) {
      await client.query('ROLLBACK')
      if (error instanceof Error && error.message === 'ITEM_DISCOUNT_EXCEEDS_AMOUNT') { fail(response, 400, 'INVALID_DISCOUNT', 'An item discount cannot exceed its line amount.'); return }
      next(error)
    } finally { client.release() }
  })

  router.get('/:id', async (request, response, next) => {
    try {
      const result = await pool.query(
        `SELECT id, invoice_number AS "invoiceNumber", customer_id AS "customerId", issue_date AS "issueDate", due_date AS "dueDate",
                currency, subtotal, discount_amount AS "discountAmount", tax_amount AS "taxAmount", total, amount_paid AS "amountPaid",
                outstanding_amount AS "outstandingAmount", status, notes, payment_terms AS "paymentTerms"
         FROM invoices WHERE business_id = $1 AND id = $2`,
        [getBusinessId(response), request.params.id],
      )
      if (!result.rowCount) { fail(response, 404, 'INVOICE_NOT_FOUND', 'Invoice not found.'); return }
      const [items, payments] = await Promise.all([
        pool.query('SELECT id, product_id AS "productId", description, quantity, unit_price AS "unitPrice", discount_amount AS "discountAmount", tax_amount AS "taxAmount", line_total AS "lineTotal" FROM invoice_items WHERE business_id = $1 AND invoice_id = $2', [getBusinessId(response), request.params.id]),
        pool.query("SELECT id, amount, method, reference, payment_date AS \"paymentDate\" FROM payments WHERE business_id = $1 AND invoice_id = $2 AND payment_type = 'Invoice' ORDER BY payment_date", [getBusinessId(response), request.params.id]),
      ])
      response.json({ success: true, data: { ...result.rows[0], items: items.rows, payments: payments.rows } })
    } catch (error) { next(error) }
  })

  router.post('/:id/payments', async (request, response, next) => {
    const parsed = paymentSchema.safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid invoice payment.', parsed.error.flatten()); return }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const locked = await client.query<{ total: string; amount_paid: string; status: string }>(
        'SELECT total, amount_paid, status FROM invoices WHERE business_id = $1 AND id = $2 FOR UPDATE',
        [getBusinessId(response), request.params.id],
      )
      if (!locked.rowCount) { await client.query('ROLLBACK'); fail(response, 404, 'INVOICE_NOT_FOUND', 'Invoice not found.'); return }
      if (locked.rows[0]!.status === 'Cancelled') { await client.query('ROLLBACK'); fail(response, 409, 'INVOICE_CANCELLED', 'Cancelled invoices cannot receive payments.'); return }
      const total = Number(locked.rows[0]!.total)
      const paid = Number(locked.rows[0]!.amount_paid) + parsed.data.amount
      if (paid > total) { await client.query('ROLLBACK'); fail(response, 409, 'PAYMENT_EXCEEDS_BALANCE', 'Payment exceeds the outstanding balance.', { due: total - Number(locked.rows[0]!.amount_paid) }); return }
      await client.query(
        `INSERT INTO payments(business_id, invoice_id, payment_type, amount, method, reference, recorded_by)
         VALUES ($1,$2,'Invoice',$3,$4,$5,$6)`,
        [getBusinessId(response), request.params.id, parsed.data.amount, parsed.data.method, parsed.data.reference ?? null, getUserId(response)],
      )
      const status = paid >= total ? 'Paid' : 'Partially Paid'
      await client.query(
        `UPDATE invoices SET amount_paid = $1, outstanding_amount = total - $1, status = $2, updated_at = now()
         WHERE business_id = $3 AND id = $4`,
        [paid, status, getBusinessId(response), request.params.id],
      )
      await audit(client, getBusinessId(response), getUserId(response), 'invoice.payment_recorded', 'invoice', request.params.id, { amount: parsed.data.amount })
      await client.query('COMMIT')
      response.status(201).json({ success: true, data: { amountPaid: paid, outstandingAmount: total - paid, status } })
    } catch (error) { await client.query('ROLLBACK'); next(error) } finally { client.release() }
  })
  return router
}
