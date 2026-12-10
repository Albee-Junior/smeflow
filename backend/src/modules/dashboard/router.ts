import { Router } from 'express'
import type { Pool } from 'pg'
import { getBusinessId } from '../shared.js'

export function createDashboardRouter(pool: Pool) {
  const router = Router()
  router.get('/', async (_request, response, next) => {
    try {
      const businessId = getBusinessId(response)
      const [sales, expenses, inventory, receivables, recentSales] = await Promise.all([
        pool.query(
          `SELECT count(*)::int AS count, COALESCE(sum(total),0)::numeric AS total,
                  COALESCE(sum(amount_paid),0)::numeric AS paid
           FROM sales WHERE business_id = $1 AND sale_status NOT IN ('Cancelled','Refunded')
             AND transaction_date >= date_trunc('month', now())`,
          [businessId],
        ),
        pool.query(
          `SELECT COALESCE(sum(amount),0)::numeric AS total, COALESCE(sum(amount_paid),0)::numeric AS paid
           FROM expenses WHERE business_id = $1 AND archived = false AND expense_date >= date_trunc('month', now())`,
          [businessId],
        ),
        pool.query(
          `SELECT count(*) FILTER (WHERE archived = false)::int AS products,
                  count(*) FILTER (WHERE archived = false AND available_stock <= low_stock_threshold)::int AS low_stock
           FROM products WHERE business_id = $1`,
          [businessId],
        ),
        pool.query('SELECT COALESCE(sum(outstanding_amount),0)::numeric AS total FROM invoices WHERE business_id = $1 AND status <> \'Cancelled\'', [businessId]),
        pool.query(
          `SELECT id, sale_number AS "saleNumber", total, payment_status AS "paymentStatus", transaction_date AS "date"
           FROM sales WHERE business_id = $1 AND sale_status <> 'Cancelled' ORDER BY transaction_date DESC LIMIT 5`,
          [businessId],
        ),
      ])
      response.json({ success: true, data: {
        monthSales: { count: sales.rows[0].count, total: sales.rows[0].total, paid: sales.rows[0].paid },
        monthExpenses: expenses.rows[0],
        inventory: inventory.rows[0],
        outstandingReceivables: receivables.rows[0].total,
        recentSales: recentSales.rows,
      } })
    } catch (error) { next(error) }
  })
  return router
}
