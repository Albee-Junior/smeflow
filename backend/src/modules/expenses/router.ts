import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { audit, fail, getBusinessId, getUserId, pagination } from '../shared.js'
import { fromScaled, positiveFinancialDecimalSchema, toScaled } from '../../financial/decimal.js'
import { idempotencyPayloadHash } from '../../financial/idempotency.js'

const expenseSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).optional().nullable(),
  amount: positiveFinancialDecimalSchema,
  expenseDate: z.string().date(),
  supplierId: z.string().uuid().optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  currency: z.string().trim().length(3).optional(),
  paymentMethod: z.enum(['Cash', 'Mobile Money', 'Bank Transfer', 'Other']).optional().nullable(),
  referenceNumber: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(5000).optional().nullable(),
})
const paymentSchema = z.object({
  amount: positiveFinancialDecimalSchema,
  method: z.enum(['Cash', 'Mobile Money', 'Bank Transfer', 'Other']),
  reference: z.string().trim().max(200).optional(),
  idempotencyKey: z.string().trim().min(1).max(200),
})

export function createExpensesRouter(pool: Pool) {
  const router = Router()
  router.get('/categories', async (_request, response, next) => {
    try {
      const result = await pool.query(
        'SELECT id, name, archived, created_at AS "createdAt" FROM expense_categories WHERE business_id = $1 ORDER BY name',
        [getBusinessId(response)],
      )
      response.json({ success: true, data: result.rows })
    } catch (error) { next(error) }
  })
  router.post('/categories', async (request, response, next) => {
    const parsed = z.object({ name: z.string().trim().min(1).max(100) }).safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid expense category.', parsed.error.flatten()); return }
    try {
      const result = await pool.query(
        `INSERT INTO expense_categories(business_id, name) VALUES ($1,$2)
         RETURNING id, name, archived, created_at AS "createdAt"`,
        [getBusinessId(response), parsed.data.name],
      )
      response.status(201).json({ success: true, data: result.rows[0] })
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error && error.code === '23505') {
        fail(response, 409, 'DUPLICATE_CATEGORY', 'An expense category with that name already exists.')
        return
      }
      next(error)
    }
  })
  router.get('/', async (request, response, next) => {
    const { page, pageSize, offset } = pagination(request.query)
    try {
      const result = await pool.query(
        `SELECT e.id, e.title, e.description, e.amount, e.amount_paid AS "amountPaid", e.currency,
                e.payment_status AS "paymentStatus", e.expense_date AS "expenseDate", e.supplier_id AS "supplierId",
                e.category_id AS "categoryId", e.payment_method AS "paymentMethod", e.reference_number AS "referenceNumber",
                e.notes, e.created_at AS "createdAt"
         FROM expenses e WHERE e.business_id = $1 AND e.archived = false
         ORDER BY e.expense_date DESC, e.created_at DESC LIMIT $2 OFFSET $3`,
        [getBusinessId(response), pageSize, offset],
      )
      const count = await pool.query('SELECT count(*)::int AS total FROM expenses WHERE business_id = $1 AND archived = false', [getBusinessId(response)])
      response.json({ success: true, data: result.rows, meta: { page, pageSize, total: count.rows[0].total } })
    } catch (error) { next(error) }
  })

  router.get('/:id', async (request, response, next) => {
    try {
      const result = await pool.query(
        `SELECT id, title, description, amount, amount_paid AS "amountPaid", currency,
                payment_status AS "paymentStatus", expense_date AS "expenseDate", supplier_id AS "supplierId",
                category_id AS "categoryId", payment_method AS "paymentMethod", reference_number AS "referenceNumber",
                notes, created_at AS "createdAt"
         FROM expenses WHERE business_id = $1 AND id = $2 AND archived = false`,
        [getBusinessId(response), request.params.id],
      )
      if (!result.rowCount) { fail(response, 404, 'EXPENSE_NOT_FOUND', 'Expense not found.'); return }
      const payments = await pool.query(
        `SELECT id, amount, method, reference, payment_date AS "paymentDate"
         FROM payments WHERE business_id = $1 AND expense_id = $2 AND payment_type = 'Expense' ORDER BY payment_date`,
        [getBusinessId(response), request.params.id],
      )
      response.json({ success: true, data: { ...result.rows[0], payments: payments.rows } })
    } catch (error) { next(error) }
  })

  router.post('/', async (request, response, next) => {
    const parsed = expenseSchema.safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid expense.', parsed.error.flatten()); return }
    const input = parsed.data
    try {
      if (input.supplierId) {
        const supplier = await pool.query('SELECT 1 FROM suppliers WHERE business_id = $1 AND id = $2', [getBusinessId(response), input.supplierId])
        if (!supplier.rowCount) { fail(response, 400, 'INVALID_SUPPLIER', 'Supplier is not available in this business.'); return }
      }
      if (input.categoryId) {
        const category = await pool.query('SELECT 1 FROM expense_categories WHERE business_id = $1 AND id = $2', [getBusinessId(response), input.categoryId])
        if (!category.rowCount) { fail(response, 400, 'INVALID_CATEGORY', 'Expense category is not available in this business.'); return }
      }
      const result = await pool.query(
        `INSERT INTO expenses(business_id, supplier_id, category_id, title, description, amount, currency, payment_method,
           payment_status, expense_date, reference_number, notes, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'Unpaid',$9,$10,$11,$12)
         RETURNING id, title, amount, amount_paid AS "amountPaid", payment_status AS "paymentStatus", expense_date AS "expenseDate"`,
        [getBusinessId(response), input.supplierId ?? null, input.categoryId ?? null, input.title, input.description ?? null,
          input.amount, input.currency ?? 'GHS', input.paymentMethod ?? null, input.expenseDate, input.referenceNumber ?? null,
          input.notes ?? null, getUserId(response)],
      )
      response.status(201).json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })

  router.post('/:id/payments', async (request, response, next) => {
    const body = request.body && typeof request.body === 'object' ? request.body as Record<string, unknown> : {}
    const parsed = paymentSchema.safeParse({ ...body, idempotencyKey: request.get('Idempotency-Key') ?? body.idempotencyKey })
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid expense payment.', parsed.error.flatten()); return }
    const payloadHash = idempotencyPayloadHash({
      expenseId: request.params.id,
      amount: parsed.data.amount,
      method: parsed.data.method,
      reference: parsed.data.reference ?? null,
    })
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`${getBusinessId(response)}:expense-payment:${parsed.data.idempotencyKey}`])
      const locked = await client.query<{ amount: string; amount_paid: string }>(
        'SELECT amount, amount_paid FROM expenses WHERE business_id = $1 AND id = $2 AND archived = false FOR UPDATE',
        [getBusinessId(response), request.params.id],
      )
      if (!locked.rowCount) { await client.query('ROLLBACK'); fail(response, 404, 'EXPENSE_NOT_FOUND', 'Expense not found.'); return }
      const expense = locked.rows[0]!
      const repeated = await client.query<{ id: string; expense_id: string; idempotency_payload_hash: string | null }>(
        "SELECT id, expense_id, idempotency_payload_hash FROM payments WHERE business_id = $1 AND payment_type = 'Expense' AND idempotency_key = $2",
        [getBusinessId(response), parsed.data.idempotencyKey],
      )
      if (repeated.rowCount) {
        await client.query('ROLLBACK')
        if (repeated.rows[0]!.expense_id !== request.params.id || repeated.rows[0]!.idempotency_payload_hash !== payloadHash) {
          fail(response, 409, 'IDEMPOTENCY_KEY_REUSED', 'This idempotency key was already used for a different expense payment request.')
          return
        }
        response.status(200).json({ success: true, data: { id: repeated.rows[0]!.id, idempotent: true } })
        return
      }
      const total = toScaled(expense.amount)
      const currentPaid = toScaled(expense.amount_paid)
      const paid = currentPaid + toScaled(parsed.data.amount)
      const due = total - currentPaid
      if (paid > total) { await client.query('ROLLBACK'); fail(response, 409, 'PAYMENT_EXCEEDS_BALANCE', 'Payment exceeds the outstanding expense balance.', { due: fromScaled(due) }); return }
      await client.query(
        `INSERT INTO payments(business_id, expense_id, payment_type, amount, method, reference, recorded_by, idempotency_key, idempotency_payload_hash)
         VALUES ($1,$2,'Expense',$3,$4,$5,$6,$7,$8)`,
        [getBusinessId(response), request.params.id, parsed.data.amount, parsed.data.method, parsed.data.reference ?? null, getUserId(response), parsed.data.idempotencyKey, payloadHash],
      )
      await client.query(
        `UPDATE expenses SET amount_paid = $1, payment_method = $2,
           payment_status = CASE WHEN $1 >= amount THEN 'Paid' ELSE 'Partially Paid' END, updated_at = now()
         WHERE business_id = $3 AND id = $4`,
        [fromScaled(paid), parsed.data.method, getBusinessId(response), request.params.id],
      )
      await audit(client, getBusinessId(response), getUserId(response), 'expense.payment_recorded', 'expense', request.params.id, { amount: parsed.data.amount })
      await client.query('COMMIT')
      response.status(201).json({ success: true, data: { amountPaid: fromScaled(paid), outstandingAmount: fromScaled(total - paid) } })
    } catch (error) { await client.query('ROLLBACK'); next(error) } finally { client.release() }
  })

  return router
}
