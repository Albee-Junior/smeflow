import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { requirePlatformPermission } from '../../middleware/platform.js'
import { pagination } from '../shared.js'

const ticketStatuses = ['Open', 'In Progress', 'Waiting for User', 'Escalated', 'Resolved', 'Closed'] as const

export function createStaffRouter(pool: Pool) {
  const router = Router()

  router.get('/overview', requirePlatformPermission(pool, 'platform.support.view'), async (_request, response, next) => {
    try {
      const [counts, activity] = await Promise.all([
        pool.query(
          `SELECT count(*) FILTER (WHERE assigned_staff_user_id = $1)::int AS assigned,
             count(*) FILTER (WHERE assigned_staff_user_id IS NULL AND status NOT IN ('Resolved', 'Closed'))::int AS unassigned,
             count(*) FILTER (WHERE status IN ('Open', 'Escalated'))::int AS awaiting_response,
             count(*) FILTER (WHERE status = 'Waiting for User')::int AS awaiting_user,
             count(*) FILTER (WHERE priority = 'Urgent' AND status NOT IN ('Resolved', 'Closed'))::int AS urgent,
             count(*) FILTER (WHERE status = 'Resolved' AND updated_at >= now() - interval '7 days')::int AS recently_resolved
           FROM support_tickets`,
          [response.locals.platformUserId],
        ),
        pool.query(
          `SELECT activity.id, activity.action, activity.created_at AS "createdAt", actor.full_name AS "actorName",
             ticket.id AS "ticketId", ticket.subject AS "ticketSubject"
           FROM platform_ticket_activity activity
           LEFT JOIN users actor ON actor.id = activity.actor_user_id
           LEFT JOIN support_tickets ticket ON ticket.id = activity.ticket_id
           ORDER BY activity.created_at DESC LIMIT 8`,
        ),
      ])
      response.json({ success: true, data: { workload: counts.rows[0], activity: activity.rows } })
    } catch (error) { next(error) }
  })

  router.get('/tickets', requirePlatformPermission(pool, 'platform.support.view'), async (request, response, next) => {
    const { page, pageSize, offset } = pagination(request.query)
    const query = typeof request.query.search === 'string' ? request.query.search.trim().slice(0, 120) : ''
    const status = typeof request.query.status === 'string' && ticketStatuses.includes(request.query.status as typeof ticketStatuses[number])
      ? request.query.status
      : null
    try {
      const result = await pool.query(
        `SELECT ticket.id, ticket.business_id AS "businessId", business.name AS "businessName",
           ticket.created_by AS "requesterId", requester.full_name AS "requesterName",
           requester.email AS "requesterEmail", ticket.subject, ticket.category, ticket.priority, ticket.status,
           ticket.assigned_staff_user_id AS "assignedStaffUserId", assignee.full_name AS "assignedStaffName",
           ticket.created_at AS "createdAt", ticket.updated_at AS "updatedAt",
           (SELECT message FROM support_messages WHERE ticket_id = ticket.id AND internal_note = false
             ORDER BY created_at ASC LIMIT 1) AS description
         FROM support_tickets ticket
         JOIN businesses business ON business.id = ticket.business_id
         LEFT JOIN users requester ON requester.id = ticket.created_by
         LEFT JOIN users assignee ON assignee.id = ticket.assigned_staff_user_id
         WHERE ($1 = '' OR ticket.subject ILIKE '%' || $1 || '%' OR business.name ILIKE '%' || $1 || '%'
           OR requester.email ILIKE '%' || $1 || '%' OR ticket.id::text ILIKE '%' || $1 || '%')
           AND ($2::text IS NULL OR ticket.status = $2)
         ORDER BY CASE ticket.priority WHEN 'Urgent' THEN 0 WHEN 'High' THEN 1 ELSE 2 END,
           ticket.updated_at DESC
         LIMIT $3 OFFSET $4`,
        [query, status, pageSize, offset],
      )
      response.json({ success: true, data: result.rows, meta: { page, pageSize } })
    } catch (error) { next(error) }
  })

  router.get('/tickets/:id', requirePlatformPermission(pool, 'platform.support.view'), async (request, response, next) => {
    try {
      const ticket = await pool.query(
        `SELECT ticket.id, ticket.business_id AS "businessId", business.name AS "businessName",
           ticket.created_by AS "requesterId", requester.full_name AS "requesterName",
           requester.email AS "requesterEmail", ticket.subject, ticket.category, ticket.priority, ticket.status,
           ticket.assigned_staff_user_id AS "assignedStaffUserId", assignee.full_name AS "assignedStaffName",
           ticket.created_at AS "createdAt", ticket.updated_at AS "updatedAt"
         FROM support_tickets ticket
         JOIN businesses business ON business.id = ticket.business_id
         LEFT JOIN users requester ON requester.id = ticket.created_by
         LEFT JOIN users assignee ON assignee.id = ticket.assigned_staff_user_id
         WHERE ticket.id = $1`,
        [request.params.id],
      )
      if (!ticket.rowCount) {
        response.status(404).json({ success: false, error: { code: 'TICKET_NOT_FOUND', message: 'Support ticket not found.', details: {} } })
        return
      }
      const [messages, activity] = await Promise.all([
        pool.query(
          `SELECT message.id, message.user_id AS "userId", author.full_name AS "authorName",
             message.message, message.internal_note AS "internalNote", message.created_at AS "createdAt"
           FROM support_messages message
           LEFT JOIN users author ON author.id = message.user_id
           WHERE message.ticket_id = $1 ORDER BY message.created_at`,
          [request.params.id],
        ),
        pool.query(
          `SELECT activity.id, activity.action, activity.details, activity.created_at AS "createdAt",
             actor.full_name AS "actorName"
           FROM platform_ticket_activity activity
           LEFT JOIN users actor ON actor.id = activity.actor_user_id
           WHERE activity.ticket_id = $1 ORDER BY activity.created_at DESC`,
          [request.params.id],
        ),
      ])
      response.json({ success: true, data: { ...ticket.rows[0], messages: messages.rows, activity: activity.rows } })
    } catch (error) { next(error) }
  })

  router.patch('/tickets/:id/assignment', requirePlatformPermission(pool, 'platform.support.assign'), async (request, response, next) => {
    const parsed = z.object({ assignedStaffUserId: z.string().uuid().nullable() }).safeParse(request.body)
    if (!parsed.success) {
      response.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'A valid platform staff member or null assignment is required.', details: parsed.error.flatten() } })
      return
    }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      if (parsed.data.assignedStaffUserId) {
        const staff = await client.query(
          `SELECT 1 FROM platform_staff WHERE user_id = $1 AND status = 'active'`,
          [parsed.data.assignedStaffUserId],
        )
        if (!staff.rowCount) {
          await client.query('ROLLBACK')
          response.status(400).json({ success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assignee must be an active platform staff member.', details: {} } })
          return
        }
      }
      const ticket = await client.query(
        `UPDATE support_tickets SET assigned_staff_user_id = $1, updated_at = now()
         WHERE id = $2 RETURNING id, assigned_staff_user_id AS "assignedStaffUserId"`,
        [parsed.data.assignedStaffUserId, request.params.id],
      )
      if (!ticket.rowCount) {
        await client.query('ROLLBACK')
        response.status(404).json({ success: false, error: { code: 'TICKET_NOT_FOUND', message: 'Support ticket not found.', details: {} } })
        return
      }
      await client.query(
        `INSERT INTO platform_ticket_activity(ticket_id, actor_user_id, action, details)
         VALUES ($1, $2, 'ticket.assignment_changed', jsonb_build_object('assignedStaffUserId', $3::text))`,
        [request.params.id, response.locals.platformUserId, parsed.data.assignedStaffUserId],
      )
      await client.query(
        `INSERT INTO platform_audit_logs(actor_user_id, action, resource_type, resource_id, metadata, ip_address, request_id)
         VALUES ($1, 'support.ticket_assigned', 'support_ticket', $2, jsonb_build_object('assignedStaffUserId', $3::text), $4, $5)`,
        [response.locals.platformUserId, request.params.id, parsed.data.assignedStaffUserId, request.ip ?? null, request.get('x-request-id')?.slice(0, 128) ?? null],
      )
      await client.query('COMMIT')
      response.json({ success: true, data: ticket.rows[0] })
    } catch (error) {
      await client.query('ROLLBACK')
      next(error)
    } finally { client.release() }
  })

  router.patch('/tickets/:id/status', requirePlatformPermission(pool, 'platform.support.respond'), async (request, response, next) => {
    const parsed = z.object({ status: z.enum(ticketStatuses) }).safeParse(request.body)
    if (!parsed.success) {
      response.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'A valid ticket status is required.', details: parsed.error.flatten() } })
      return
    }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const ticket = await client.query(
        `UPDATE support_tickets SET status = $1, updated_at = now() WHERE id = $2
         RETURNING id, status`,
        [parsed.data.status, request.params.id],
      )
      if (!ticket.rowCount) {
        await client.query('ROLLBACK')
        response.status(404).json({ success: false, error: { code: 'TICKET_NOT_FOUND', message: 'Support ticket not found.', details: {} } })
        return
      }
      await client.query(
        `INSERT INTO platform_ticket_activity(ticket_id, actor_user_id, action, details)
         VALUES ($1, $2, 'ticket.status_changed', jsonb_build_object('status', $3::text))`,
        [request.params.id, response.locals.platformUserId, parsed.data.status],
      )
      await client.query(
        `INSERT INTO platform_audit_logs(actor_user_id, action, resource_type, resource_id, metadata, ip_address, request_id)
         VALUES ($1, 'support.ticket_status_changed', 'support_ticket', $2, jsonb_build_object('status', $3::text), $4, $5)`,
        [response.locals.platformUserId, request.params.id, parsed.data.status, request.ip ?? null, request.get('x-request-id')?.slice(0, 128) ?? null],
      )
      await client.query('COMMIT')
      response.json({ success: true, data: ticket.rows[0] })
    } catch (error) {
      await client.query('ROLLBACK')
      next(error)
    } finally { client.release() }
  })

  router.post('/tickets/:id/messages', requirePlatformPermission(pool, 'platform.support.respond'), async (request, response, next) => {
    const parsed = z.object({
      message: z.string().trim().min(1).max(10000),
      internalNote: z.boolean().default(false),
    }).safeParse(request.body)
    if (!parsed.success) {
      response.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'A valid support message is required.', details: parsed.error.flatten() } })
      return
    }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const ticket = await client.query('SELECT status FROM support_tickets WHERE id = $1 FOR UPDATE', [request.params.id])
      if (!ticket.rowCount) {
        await client.query('ROLLBACK')
        response.status(404).json({ success: false, error: { code: 'TICKET_NOT_FOUND', message: 'Support ticket not found.', details: {} } })
        return
      }
      if (ticket.rows[0]!.status === 'Closed') {
        await client.query('ROLLBACK')
        response.status(409).json({ success: false, error: { code: 'TICKET_CLOSED', message: 'Reopen this ticket before responding.', details: {} } })
        return
      }
      const message = await client.query(
        `INSERT INTO support_messages(business_id, ticket_id, user_id, message, internal_note)
         SELECT business_id, id, $1, $2, $3 FROM support_tickets WHERE id = $4
         RETURNING id, user_id AS "userId", message, internal_note AS "internalNote", created_at AS "createdAt"`,
        [response.locals.platformUserId, parsed.data.message, parsed.data.internalNote, request.params.id],
      )
      await client.query(
        `UPDATE support_tickets SET updated_at = now(), status =
           CASE WHEN status = 'Waiting for User' AND $2 = false THEN 'In Progress' ELSE status END
         WHERE id = $1`,
        [request.params.id, parsed.data.internalNote],
      )
      await client.query(
        `INSERT INTO platform_ticket_activity(ticket_id, actor_user_id, action, details)
         VALUES ($1, $2, $3, jsonb_build_object('messageId', $4::text))`,
        [request.params.id, response.locals.platformUserId, parsed.data.internalNote ? 'ticket.internal_note_added' : 'ticket.reply_sent', message.rows[0]!.id],
      )
      await client.query('COMMIT')
      response.status(201).json({ success: true, data: message.rows[0] })
    } catch (error) {
      await client.query('ROLLBACK')
      next(error)
    } finally { client.release() }
  })

  router.get('/activity', requirePlatformPermission(pool, 'platform.support.view'), async (request, response, next) => {
    const { page, pageSize, offset } = pagination(request.query)
    try {
      const result = await pool.query(
        `SELECT activity.id, activity.action, activity.details, activity.created_at AS "createdAt",
           actor.full_name AS "actorName", ticket.id AS "ticketId", ticket.subject AS "ticketSubject"
         FROM platform_ticket_activity activity
         LEFT JOIN users actor ON actor.id = activity.actor_user_id
         LEFT JOIN support_tickets ticket ON ticket.id = activity.ticket_id
         ORDER BY activity.created_at DESC LIMIT $1 OFFSET $2`,
        [pageSize, offset],
      )
      response.json({ success: true, data: result.rows, meta: { page, pageSize } })
    } catch (error) { next(error) }
  })

  return router
}
