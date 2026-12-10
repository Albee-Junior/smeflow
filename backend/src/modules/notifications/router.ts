import { Router } from 'express'
import type { Pool } from 'pg'
import { fail, getBusinessId, getUserId, pagination } from '../shared.js'

export function createNotificationsRouter(pool: Pool) {
  const router = Router()
  router.get('/', async (request, response, next) => {
    const { page, pageSize, offset } = pagination(request.query)
    try {
      const result = await pool.query(
        `SELECT id, title, message, type, metadata, read_at AS "readAt", created_at AS "createdAt"
         FROM notifications WHERE business_id = $1 AND (user_id IS NULL OR user_id = $2)
         ORDER BY created_at DESC LIMIT $3 OFFSET $4`,
        [getBusinessId(response), getUserId(response), pageSize, offset],
      )
      const unread = await pool.query('SELECT count(*)::int AS count FROM notifications WHERE business_id = $1 AND (user_id IS NULL OR user_id = $2) AND read_at IS NULL', [getBusinessId(response), getUserId(response)])
      response.json({ success: true, data: result.rows, meta: { page, pageSize, unread: unread.rows[0].count } })
    } catch (error) { next(error) }
  })
  router.patch('/:id/read', async (request, response, next) => {
    try {
      const result = await pool.query(
        `UPDATE notifications SET read_at = COALESCE(read_at, now())
         WHERE business_id = $1 AND id = $2 AND (user_id IS NULL OR user_id = $3)
         RETURNING id, read_at AS "readAt"`,
        [getBusinessId(response), request.params.id, getUserId(response)],
      )
      if (!result.rowCount) { fail(response, 404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.'); return }
      response.json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })
  router.post('/read-all', async (_request, response, next) => {
    try {
      const result = await pool.query(
        `UPDATE notifications SET read_at = now() WHERE business_id = $1 AND (user_id IS NULL OR user_id = $2) AND read_at IS NULL`,
        [getBusinessId(response), getUserId(response)],
      )
      response.json({ success: true, data: { updated: result.rowCount } })
    } catch (error) { next(error) }
  })
  return router
}
