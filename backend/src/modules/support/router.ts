import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { audit, fail, getBusinessId, getUserId } from '../shared.js'

const ticketInput = z.object({
  subject: z.string().trim().min(3).max(200),
  priority: z.enum(['Low', 'Normal', 'High', 'Urgent']).optional().default('Normal'),
  message: z.string().trim().min(1).max(10000),
})
const messageInput = z.object({ message: z.string().trim().min(1).max(10000) })

export function createSupportRouter(pool: Pool) {
  const router = Router()
  router.get('/tickets', async (_request, response, next) => {
    try {
      const result = await pool.query(
        `SELECT id, subject, status, priority, created_at AS "createdAt", updated_at AS "updatedAt"
         FROM support_tickets WHERE business_id = $1 ORDER BY updated_at DESC`,
        [getBusinessId(response)],
      )
      response.json({ success: true, data: result.rows })
    } catch (error) { next(error) }
  })
  router.post('/tickets', async (request, response, next) => {
    const parsed = ticketInput.safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid support ticket.', parsed.error.flatten()); return }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const ticket = await client.query(
        `INSERT INTO support_tickets(business_id, created_by, subject, priority)
         VALUES ($1,$2,$3,$4) RETURNING id, subject, status, priority, created_at AS "createdAt"`,
        [getBusinessId(response), getUserId(response), parsed.data.subject, parsed.data.priority],
      )
      await client.query(
        'INSERT INTO support_messages(business_id, ticket_id, user_id, message) VALUES ($1,$2,$3,$4)',
        [getBusinessId(response), ticket.rows[0]!.id, getUserId(response), parsed.data.message],
      )
      await audit(client, getBusinessId(response), getUserId(response), 'support.ticket_created', 'support_ticket', ticket.rows[0]!.id as string)
      await client.query('COMMIT')
      response.status(201).json({ success: true, data: ticket.rows[0] })
    } catch (error) { await client.query('ROLLBACK'); next(error) } finally { client.release() }
  })
  router.get('/tickets/:id/messages', async (request, response, next) => {
    try {
      const ticket = await pool.query('SELECT id FROM support_tickets WHERE business_id = $1 AND id = $2', [getBusinessId(response), request.params.id])
      if (!ticket.rowCount) { fail(response, 404, 'TICKET_NOT_FOUND', 'Support ticket not found.'); return }
      const messages = await pool.query(
        `SELECT id, user_id AS "userId", message, created_at AS "createdAt"
         FROM support_messages WHERE business_id = $1 AND ticket_id = $2 AND internal_note = false ORDER BY created_at`,
        [getBusinessId(response), request.params.id],
      )
      response.json({ success: true, data: messages.rows })
    } catch (error) { next(error) }
  })
  router.post('/tickets/:id/messages', async (request, response, next) => {
    const parsed = messageInput.safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid support message.', parsed.error.flatten()); return }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const ticket = await client.query('SELECT status FROM support_tickets WHERE business_id = $1 AND id = $2 FOR UPDATE', [getBusinessId(response), request.params.id])
      if (!ticket.rowCount) { await client.query('ROLLBACK'); fail(response, 404, 'TICKET_NOT_FOUND', 'Support ticket not found.'); return }
      if (ticket.rows[0]!.status === 'Closed') { await client.query('ROLLBACK'); fail(response, 409, 'TICKET_CLOSED', 'Closed tickets cannot receive messages.'); return }
      const message = await client.query(
        `INSERT INTO support_messages(business_id, ticket_id, user_id, message)
         VALUES ($1,$2,$3,$4) RETURNING id, user_id AS "userId", message, created_at AS "createdAt"`,
        [getBusinessId(response), request.params.id, getUserId(response), parsed.data.message],
      )
      await client.query("UPDATE support_tickets SET updated_at = now(), status = CASE WHEN status = 'Resolved' THEN 'Open' ELSE status END WHERE business_id = $1 AND id = $2", [getBusinessId(response), request.params.id])
      await client.query('COMMIT')
      response.status(201).json({ success: true, data: message.rows[0] })
    } catch (error) { await client.query('ROLLBACK'); next(error) } finally { client.release() }
  })
  router.patch('/tickets/:id', async (request, response, next) => {
    const parsed = z.object({ status: z.enum(['Open', 'In Progress', 'Resolved', 'Closed']) }).safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid ticket status.', parsed.error.flatten()); return }
    try {
      const result = await pool.query(
        `UPDATE support_tickets SET status = $1, updated_at = now() WHERE business_id = $2 AND id = $3
         RETURNING id, subject, status, priority, updated_at AS "updatedAt"`,
        [parsed.data.status, getBusinessId(response), request.params.id],
      )
      if (!result.rowCount) { fail(response, 404, 'TICKET_NOT_FOUND', 'Support ticket not found.'); return }
      response.json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })
  return router
}
