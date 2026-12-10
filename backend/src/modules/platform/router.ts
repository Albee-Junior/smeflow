import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { requirePlatformPermission } from '../../middleware/platform.js'
import { pagination } from '../shared.js'

export function createPlatformRouter(pool: Pool) {
  const router = Router()

  router.get('/overview', requirePlatformPermission(pool, 'platform.dashboard.view'), async (_request, response, next) => {
    try {
      const [businesses, users, subscriptions, support] = await Promise.all([
        pool.query(
          `SELECT count(*)::int AS total,
             count(*) FILTER (WHERE account_status = 'active')::int AS active,
             count(*) FILTER (WHERE account_status = 'suspended')::int AS suspended,
             count(*) FILTER (WHERE created_at >= date_trunc('month', now()))::int AS new_this_month
           FROM businesses`,
        ),
        pool.query(
          `SELECT count(*)::int AS total,
             count(*) FILTER (WHERE account_status = 'active')::int AS active,
             count(*) FILTER (WHERE email_verified_at IS NOT NULL)::int AS verified,
             count(*) FILTER (WHERE created_at >= date_trunc('month', now()))::int AS new_this_month
           FROM users`,
        ),
        pool.query(
          `SELECT count(*) FILTER (WHERE s.status = 'active')::int AS active,
             count(*) FILTER (WHERE s.status = 'trialing')::int AS trialing,
             count(*) FILTER (WHERE s.status = 'past_due')::int AS past_due,
             COALESCE(sum(CASE WHEN s.status = 'active' AND s.billing_cycle = 'monthly'
               THEN p.price_monthly
               WHEN s.status = 'active' AND s.billing_cycle = 'yearly' AND p.price_yearly IS NOT NULL
               THEN p.price_yearly / 12 ELSE 0 END), 0)::numeric(16,2)::text AS estimated_mrr
           FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id`,
        ),
        pool.query(
          `SELECT count(*) FILTER (WHERE status IN ('Open', 'In Progress', 'Escalated'))::int AS awaiting_attention
           FROM support_tickets`,
        ),
      ])
      response.json({
        success: true,
        data: {
          businesses: businesses.rows[0],
          users: users.rows[0],
          subscriptions: subscriptions.rows[0],
          support: support.rows[0],
          revenue: { estimatedMrr: subscriptions.rows[0]!.estimated_mrr, source: 'configured_plan_prices', collections: null },
        },
      })
    } catch (error) { next(error) }
  })

  router.get('/businesses', requirePlatformPermission(pool, 'platform.businesses.view'), async (request, response, next) => {
    const { page, pageSize, offset } = pagination(request.query)
    const query = typeof request.query.search === 'string' ? request.query.search.trim().slice(0, 120) : ''
    const status = request.query.status === 'suspended' ? 'suspended' : request.query.status === 'active' ? 'active' : null
    try {
      const result = await pool.query(
        `SELECT b.id, b.name, b.business_type AS "businessType", b.account_status AS status,
           b.created_at AS "createdAt", owner.full_name AS "ownerName", owner.email AS "ownerEmail",
           plan.name AS "planName", subscription.status AS "subscriptionStatus",
           (SELECT count(*)::int FROM business_members member WHERE member.business_id = b.id) AS "memberCount",
           (SELECT count(*)::int FROM products product WHERE product.business_id = b.id AND product.archived = false) AS "productCount"
         FROM businesses b
         LEFT JOIN business_members owner_membership ON owner_membership.business_id = b.id AND owner_membership.role = 'Owner'
         LEFT JOIN users owner ON owner.id = owner_membership.user_id
         LEFT JOIN subscriptions subscription ON subscription.business_id = b.id
         LEFT JOIN subscription_plans plan ON plan.id = subscription.plan_id
         WHERE ($1 = '' OR b.name ILIKE '%' || $1 || '%' OR b.id::text ILIKE '%' || $1 || '%'
           OR owner.email ILIKE '%' || $1 || '%')
           AND ($2::text IS NULL OR b.account_status = $2)
         ORDER BY b.created_at DESC LIMIT $3 OFFSET $4`,
        [query, status, pageSize, offset],
      )
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM businesses b
         LEFT JOIN business_members owner_membership ON owner_membership.business_id = b.id AND owner_membership.role = 'Owner'
         LEFT JOIN users owner ON owner.id = owner_membership.user_id
         WHERE ($1 = '' OR b.name ILIKE '%' || $1 || '%' OR b.id::text ILIKE '%' || $1 || '%'
           OR owner.email ILIKE '%' || $1 || '%')
           AND ($2::text IS NULL OR b.account_status = $2)`,
        [query, status],
      )
      response.json({ success: true, data: result.rows, meta: { page, pageSize, total: count.rows[0]!.total } })
    } catch (error) { next(error) }
  })

  router.patch('/businesses/:id/status', requirePlatformPermission(pool, 'platform.businesses.suspend'), async (request, response, next) => {
    const parsed = z.object({
      status: z.enum(['active', 'suspended']),
      reason: z.string().trim().min(5).max(1000),
    }).safeParse(request.body)
    if (!parsed.success) {
      response.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'A valid status and reason are required.', details: parsed.error.flatten() } })
      return
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const result = await client.query(
        `UPDATE businesses SET account_status = $1,
           suspended_at = CASE WHEN $1 = 'suspended' THEN now() ELSE NULL END,
           suspension_reason = CASE WHEN $1 = 'suspended' THEN $2 ELSE NULL END,
           updated_at = now()
         WHERE id = $3
         RETURNING id, name, account_status AS status, suspended_at AS "suspendedAt", suspension_reason AS "suspensionReason"`,
        [parsed.data.status, parsed.data.reason, request.params.id],
      )
      if (!result.rowCount) {
        await client.query('ROLLBACK')
        response.status(404).json({ success: false, error: { code: 'BUSINESS_NOT_FOUND', message: 'Business not found.', details: {} } })
        return
      }
      await client.query(
        `INSERT INTO platform_audit_logs(actor_user_id, action, resource_type, resource_id, reason, ip_address, request_id)
         VALUES ($1,$2,'business',$3,$4,$5,$6)`,
        [response.locals.platformUserId, `business.${parsed.data.status}`, request.params.id, parsed.data.reason,
          request.ip ?? null, request.get('x-request-id')?.slice(0, 128) ?? null],
      )
      await client.query('COMMIT')
      response.json({ success: true, data: result.rows[0] })
    } catch (error) {
      await client.query('ROLLBACK')
      next(error)
    } finally { client.release() }
  })

  router.get('/users', requirePlatformPermission(pool, 'platform.users.view'), async (request, response, next) => {
    const { page, pageSize, offset } = pagination(request.query)
    const query = typeof request.query.search === 'string' ? request.query.search.trim().slice(0, 120) : ''
    try {
      const result = await pool.query(
        `SELECT u.id, u.full_name AS "fullName", u.email, u.email_verified_at AS "emailVerifiedAt",
           u.account_status AS status, u.created_at AS "createdAt",
           (SELECT count(*)::int FROM business_members bm WHERE bm.user_id = u.id) AS "businessMembershipCount"
         FROM users u WHERE ($1 = '' OR u.full_name ILIKE '%' || $1 || '%' OR u.email ILIKE '%' || $1 || '%')
         ORDER BY u.created_at DESC LIMIT $2 OFFSET $3`,
        [query, pageSize, offset],
      )
      response.json({ success: true, data: result.rows, meta: { page, pageSize } })
    } catch (error) { next(error) }
  })

  router.get('/staff', requirePlatformPermission(pool, 'platform.staff.view'), async (_request, response, next) => {
    try {
      const result = await pool.query(
        `SELECT u.id, u.full_name AS "fullName", u.email, staff.status,
           staff.is_platform_owner AS "isPlatformOwner", staff.created_at AS "joinedAt",
           COALESCE(array_agg(DISTINCT role.name) FILTER (WHERE role.name IS NOT NULL), '{}') AS roles
         FROM platform_staff staff JOIN users u ON u.id = staff.user_id
         LEFT JOIN platform_staff_role_assignments assignment ON assignment.user_id = staff.user_id
         LEFT JOIN platform_roles role ON role.id = assignment.role_id
         GROUP BY u.id, staff.status, staff.is_platform_owner, staff.created_at
         ORDER BY staff.created_at DESC`,
      )
      response.json({ success: true, data: result.rows })
    } catch (error) { next(error) }
  })

  router.get('/audit-logs', requirePlatformPermission(pool, 'platform.audit.view'), async (request, response, next) => {
    const { page, pageSize, offset } = pagination(request.query)
    try {
      const result = await pool.query(
        `SELECT log.id, log.action, log.resource_type AS "resourceType", log.resource_id AS "resourceId",
           log.reason, log.ip_address AS "ipAddress", log.request_id AS "requestId",
           log.metadata, log.created_at AS "createdAt", actor.full_name AS "actorName", actor.email AS "actorEmail"
         FROM platform_audit_logs log LEFT JOIN users actor ON actor.id = log.actor_user_id
         ORDER BY log.created_at DESC LIMIT $1 OFFSET $2`,
        [pageSize, offset],
      )
      response.json({ success: true, data: result.rows, meta: { page, pageSize } })
    } catch (error) { next(error) }
  })

  return router
}
