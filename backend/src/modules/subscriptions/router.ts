import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { audit, fail, getBusinessId, getUserId } from '../shared.js'
import { requireBusinessPermission } from '../../middleware/businessPermission.js'

export function createSubscriptionsRouter(pool: Pool) {
  const router = Router()
  router.get('/plans', async (_request, response, next) => {
    try {
      const result = await pool.query(
        `SELECT id, code, name, price_monthly AS "priceMonthly", limits, features
         FROM subscription_plans WHERE active = true ORDER BY price_monthly`,
      )
      response.json({ success: true, data: result.rows })
    } catch (error) { next(error) }
  })
  router.get('/current', async (_request, response, next) => {
    try {
      const businessId = getBusinessId(response)
      const current = await pool.query(
        `SELECT s.id, s.status, s.billing_cycle AS "billingCycle", s.current_period_start AS "currentPeriodStart",
                s.current_period_end AS "currentPeriodEnd", s.cancel_at_period_end AS "cancelAtPeriodEnd",
                p.id AS "planId", p.code AS "planCode", p.name AS "planName", p.price_monthly AS "priceMonthly",
                p.limits, p.features
         FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id WHERE s.business_id = $1`,
        [businessId],
      )
      if (current.rowCount) { response.json({ success: true, data: current.rows[0] }); return }
      const plan = await pool.query("SELECT id, code, name, price_monthly, limits, features FROM subscription_plans WHERE code = 'free' AND active = true")
      if (!plan.rowCount) { fail(response, 503, 'PLAN_UNAVAILABLE', 'Default subscription plan is not configured.'); return }
      const created = await pool.query(
        `INSERT INTO subscriptions(business_id, plan_id) VALUES ($1,$2)
         ON CONFLICT (business_id) DO NOTHING`,
        [businessId, plan.rows[0]!.id],
      )
      const result = await pool.query(
        `SELECT s.id, s.status, s.billing_cycle AS "billingCycle", s.current_period_start AS "currentPeriodStart",
                s.current_period_end AS "currentPeriodEnd", s.cancel_at_period_end AS "cancelAtPeriodEnd",
                p.id AS "planId", p.code AS "planCode", p.name AS "planName", p.price_monthly AS "priceMonthly",
                p.limits, p.features
         FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id WHERE s.business_id = $1`,
        [businessId],
      )
      void created
      response.json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })
  router.patch('/current', requireBusinessPermission(pool, 'subscriptions.manage'), async (request, response, next) => {
    const parsed = z.object({
      planCode: z.string().trim().min(1).max(80).optional(),
      billingCycle: z.enum(['monthly', 'yearly']).optional(),
      cancelAtPeriodEnd: z.boolean().optional(),
    }).refine((value) => Object.keys(value).length > 0).safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid subscription update.', parsed.error.flatten()); return }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      let existing = await client.query('SELECT id, plan_id FROM subscriptions WHERE business_id = $1 FOR UPDATE', [getBusinessId(response)])
      if (!existing.rowCount) {
        const free = await client.query("SELECT id FROM subscription_plans WHERE code = 'free' AND active = true")
        if (!free.rowCount) { await client.query('ROLLBACK'); fail(response, 503, 'PLAN_UNAVAILABLE', 'Default subscription plan is not configured.'); return }
        await client.query('INSERT INTO subscriptions(business_id, plan_id) VALUES ($1,$2) ON CONFLICT (business_id) DO NOTHING', [getBusinessId(response), free.rows[0]!.id])
        existing = await client.query('SELECT id, plan_id FROM subscriptions WHERE business_id = $1 FOR UPDATE', [getBusinessId(response)])
      }
      const subId = existing.rows[0]!.id as string
      let targetPlanId = existing.rows[0]!.plan_id as string
      if (parsed.data.planCode) {
        const plan = await client.query('SELECT id FROM subscription_plans WHERE code = $1 AND active = true', [parsed.data.planCode])
        if (!plan.rowCount) { await client.query('ROLLBACK'); fail(response, 404, 'PLAN_NOT_FOUND', 'Subscription plan not found.'); return }
        targetPlanId = plan.rows[0]!.id as string
      }
      const result = await client.query(
        `UPDATE subscriptions SET plan_id = $1, billing_cycle = COALESCE($2, billing_cycle),
           cancel_at_period_end = COALESCE($3, cancel_at_period_end),
           current_period_end = CASE
             WHEN $2 = 'yearly' THEN current_period_start + interval '1 year'
             WHEN $2 = 'monthly' THEN current_period_start + interval '1 month'
             ELSE current_period_end END,
           status = CASE WHEN $3 = false THEN 'active' ELSE status END, updated_at = now()
         WHERE business_id = $4 RETURNING id, plan_id AS "planId", status, billing_cycle AS "billingCycle",
           current_period_start AS "currentPeriodStart", current_period_end AS "currentPeriodEnd",
           cancel_at_period_end AS "cancelAtPeriodEnd"`,
        [targetPlanId, parsed.data.billingCycle ?? null, parsed.data.cancelAtPeriodEnd ?? null, getBusinessId(response)],
      )
      const eventType = parsed.data.cancelAtPeriodEnd === true ? 'cancellation_scheduled' : parsed.data.cancelAtPeriodEnd === false ? 'cancellation_revoked' : parsed.data.planCode ? 'plan_changed' : 'billing_cycle_changed'
      await client.query(
        'INSERT INTO subscription_events(business_id, subscription_id, event_type, metadata) VALUES ($1,$2,$3,$4)',
        [getBusinessId(response), subId, eventType, parsed.data],
      )
      await audit(client, getBusinessId(response), getUserId(response), `subscription.${eventType}`, 'subscription', subId, parsed.data)
      const plan = await client.query('SELECT code, name, price_monthly AS "priceMonthly", limits, features FROM subscription_plans WHERE id = $1', [targetPlanId])
      await client.query('COMMIT')
      response.json({ success: true, data: { ...result.rows[0], ...plan.rows[0] } })
    } catch (error) { await client.query('ROLLBACK'); next(error) } finally { client.release() }
  })
  router.get('/events', async (_request, response, next) => {
    try {
      const result = await pool.query(
        `SELECT id, event_type AS "eventType", metadata, created_at AS "createdAt"
         FROM subscription_events WHERE business_id = $1 ORDER BY created_at DESC LIMIT 100`,
        [getBusinessId(response)],
      )
      response.json({ success: true, data: result.rows })
    } catch (error) { next(error) }
  })
  return router
}
