import { createHash, randomBytes } from 'node:crypto'
import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { audit, fail, getBusinessId, getUserId } from '../shared.js'

const memberRole = z.enum(['Owner', 'Admin', 'Manager', 'Cashier', 'Accountant', 'Inventory Manager'])
const roleSchema = z.object({
  name: z.string().trim().min(2).max(80),
  permissions: z.array(z.string().trim().min(1).max(100)).max(100).default([]),
})

export function createTeamRouter(pool: Pool) {
  const router = Router()
  router.get('/members', async (_request, response, next) => {
    try {
      const result = await pool.query(
        `SELECT bm.user_id AS id, u.full_name AS "fullName", u.email, bm.role, bm.created_at AS "joinedAt"
         FROM business_members bm JOIN users u ON u.id = bm.user_id
         WHERE bm.business_id = $1 ORDER BY u.full_name`,
        [getBusinessId(response)],
      )
      response.json({ success: true, data: result.rows })
    } catch (error) { next(error) }
  })
  router.patch('/members/:userId', async (request, response, next) => {
    const parsed = z.object({ role: memberRole }).safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid member role.', parsed.error.flatten()); return }
    try {
      const current = await pool.query('SELECT role FROM business_members WHERE business_id = $1 AND user_id = $2', [getBusinessId(response), request.params.userId])
      if (!current.rowCount) { fail(response, 404, 'MEMBER_NOT_FOUND', 'Team member not found.'); return }
      if (current.rows[0]!.role === 'Owner') { fail(response, 409, 'OWNER_ROLE_PROTECTED', 'The business owner role cannot be changed here.'); return }
      const result = await pool.query(
        'UPDATE business_members SET role = $1 WHERE business_id = $2 AND user_id = $3 RETURNING user_id AS id, role',
        [parsed.data.role, getBusinessId(response), request.params.userId],
      )
      await audit(pool, getBusinessId(response), getUserId(response), 'team.member_role_updated', 'business_member', request.params.userId, { role: parsed.data.role })
      response.json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })
  router.get('/invitations', async (_request, response, next) => {
    try {
      const result = await pool.query(
        `SELECT id, email, role, expires_at AS "expiresAt", created_at AS "createdAt"
         FROM business_invitations WHERE business_id = $1 AND accepted_at IS NULL AND expires_at > now()
         ORDER BY created_at DESC`,
        [getBusinessId(response)],
      )
      response.json({ success: true, data: result.rows })
    } catch (error) { next(error) }
  })
  router.post('/invitations', async (request, response, next) => {
    const parsed = z.object({ email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()), role: memberRole.exclude(['Owner']).default('Cashier') }).safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid invitation.', parsed.error.flatten()); return }
    const rawToken = randomBytes(32).toString('base64url')
    try {
      const result = await pool.query(
        `INSERT INTO business_invitations(business_id, email, role, invited_by, token_hash, expires_at)
         VALUES ($1,$2,$3,$4,$5,now() + interval '7 days')
         ON CONFLICT (business_id, email) DO UPDATE SET role = EXCLUDED.role, invited_by = EXCLUDED.invited_by,
           token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at, accepted_at = NULL
         RETURNING id, email, role, expires_at AS "expiresAt"`,
        [getBusinessId(response), parsed.data.email, parsed.data.role, getUserId(response), createHash('sha256').update(rawToken).digest('hex')],
      )
      response.status(201).json({ success: true, data: result.rows[0], delivery: 'pending' })
    } catch (error) { next(error) }
  })
  router.delete('/invitations/:id', async (request, response, next) => {
    try {
      const result = await pool.query('DELETE FROM business_invitations WHERE business_id = $1 AND id = $2 RETURNING id', [getBusinessId(response), request.params.id])
      if (!result.rowCount) { fail(response, 404, 'INVITATION_NOT_FOUND', 'Invitation not found.'); return }
      response.json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })
  router.get('/roles', async (_request, response, next) => {
    try {
      const result = await pool.query(
        `SELECT r.id, r.name, r.is_system AS "isSystem", COALESCE(array_agg(p.code) FILTER (WHERE p.code IS NOT NULL), '{}') AS permissions
         FROM roles r LEFT JOIN role_permissions rp ON rp.role_id = r.id LEFT JOIN permissions p ON p.id = rp.permission_id
         WHERE r.business_id = $1 OR r.business_id IS NULL GROUP BY r.id ORDER BY r.is_system DESC, r.name`,
        [getBusinessId(response)],
      )
      response.json({ success: true, data: result.rows })
    } catch (error) { next(error) }
  })
  router.post('/roles', async (request, response, next) => {
    const parsed = roleSchema.safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid custom role.', parsed.error.flatten()); return }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const role = await client.query('INSERT INTO roles(business_id, name) VALUES ($1,$2) RETURNING id, name', [getBusinessId(response), parsed.data.name])
      const roleId = role.rows[0]!.id as string
      for (const code of parsed.data.permissions) {
        const permission = await client.query('SELECT id FROM permissions WHERE code = $1', [code])
        if (!permission.rowCount) { await client.query('ROLLBACK'); fail(response, 400, 'UNKNOWN_PERMISSION', `Unknown permission: ${code}`); return }
        await client.query('INSERT INTO role_permissions(role_id, permission_id) VALUES ($1,$2)', [roleId, permission.rows[0]!.id])
      }
      await audit(client, getBusinessId(response), getUserId(response), 'team.role_created', 'role', roleId)
      await client.query('COMMIT')
      response.status(201).json({ success: true, data: { ...role.rows[0], permissions: parsed.data.permissions } })
    } catch (error) { await client.query('ROLLBACK'); next(error) } finally { client.release() }
  })
  router.post('/members/:userId/roles/:roleId', async (request, response, next) => {
    try {
      const result = await pool.query(
        `INSERT INTO member_role_assignments(business_id, user_id, role_id, assigned_by)
         SELECT $1,$2,r.id,$4 FROM roles r JOIN business_members bm ON bm.business_id = $1 AND bm.user_id = $2
         WHERE r.id = $3 AND r.business_id = $1 RETURNING role_id AS "roleId"`,
        [getBusinessId(response), request.params.userId, request.params.roleId, getUserId(response)],
      )
      if (!result.rowCount) { fail(response, 404, 'MEMBER_OR_ROLE_NOT_FOUND', 'Member or custom role not found for this business.'); return }
      response.status(201).json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })
  return router
}
