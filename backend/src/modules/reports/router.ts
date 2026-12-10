import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { fail, getBusinessId } from '../shared.js'

const datesSchema = z.object({ from: z.string().date().optional(), to: z.string().date().optional() })

export function createReportsRouter(pool: Pool) {
  const router = Router()
  router.get('/sales', async (request, response, next) => {
    const parsed = datesSchema.safeParse({ from: request.query.from, to: request.query.to })
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid reporting dates.', parsed.error.flatten()); return }
    if (parsed.data.from && parsed.data.to && parsed.data.from > parsed.data.to) { fail(response, 400, 'INVALID_DATE_RANGE', 'Start date must not follow end date.'); return }
    try {
      const result = await pool.query(
        `SELECT date_trunc('day', transaction_date)::date AS date, count(*)::int AS transactions,
                COALESCE(sum(total),0)::numeric AS total, COALESCE(sum(amount_paid),0)::numeric AS paid
         FROM sales WHERE business_id = $1 AND sale_status NOT IN ('Cancelled','Refunded')
           AND ($2::date IS NULL OR transaction_date >= $2::date)
           AND ($3::date IS NULL OR transaction_date < $3::date + interval '1 day')
         GROUP BY 1 ORDER BY 1`,
        [getBusinessId(response), parsed.data.from ?? null, parsed.data.to ?? null],
      )
      response.json({ success: true, data: result.rows })
    } catch (error) { next(error) }
  })
  router.get('/expenses', async (request, response, next) => {
    const parsed = datesSchema.safeParse({ from: request.query.from, to: request.query.to })
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid reporting dates.', parsed.error.flatten()); return }
    if (parsed.data.from && parsed.data.to && parsed.data.from > parsed.data.to) { fail(response, 400, 'INVALID_DATE_RANGE', 'Start date must not follow end date.'); return }
    try {
      const result = await pool.query(
        `SELECT expense_date AS date, count(*)::int AS expenses, COALESCE(sum(amount),0)::numeric AS total,
                COALESCE(sum(amount_paid),0)::numeric AS paid
         FROM expenses WHERE business_id = $1 AND archived = false
           AND ($2::date IS NULL OR expense_date >= $2::date)
           AND ($3::date IS NULL OR expense_date <= $3::date)
         GROUP BY expense_date ORDER BY expense_date`,
        [getBusinessId(response), parsed.data.from ?? null, parsed.data.to ?? null],
      )
      response.json({ success: true, data: result.rows })
    } catch (error) { next(error) }
  })
  router.get('/summary', async (_request, response, next) => {
    try {
      const result = await pool.query(
        `SELECT
           (SELECT COALESCE(sum(total),0) FROM sales WHERE business_id = $1 AND sale_status NOT IN ('Cancelled','Refunded')) AS sales,
           (SELECT COALESCE(sum(amount),0) FROM expenses WHERE business_id = $1 AND archived = false) AS expenses,
           (SELECT COALESCE(sum(outstanding_amount),0) FROM invoices WHERE business_id = $1 AND status <> 'Cancelled') AS receivables,
           (SELECT COALESCE(sum(outstanding_amount),0) FROM sales WHERE business_id = $1 AND sale_status = 'Completed') AS sales_due`,
        [getBusinessId(response)],
      )
      response.json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })
  return router
}
