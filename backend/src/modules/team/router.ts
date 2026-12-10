import { createHash, randomBytes } from 'node:crypto'
import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { audit, fail, getBusinessId, getUserId } from '../shared.js'
import { requireBusinessPermission } from '../../middleware/businessPermission.js'
import type { PoolClient } from 'pg'
import type { EmailService } from '../../email/emailService.js'
import { businessInvitationEmail } from '../../email/emailService.js'

const memberRole = z.enum(['Owner', 'Admin', 'Manager', 'Cashier', 'Accountant', 'Inventory Manager'])
const roleSchema = z.object({
  name: z.string().trim().min(2).max(80),
  permissions: z.array(z.string().trim().min(1).max(100)).max(100).default([]),
})

async function getMemberPermissions(client: PoolClient, businessId: string, userId: string) {
  const result = await client.query<{ code: string }>(
    `SELECT DISTINCT permission.code
     FROM business_members member
     JOIN roles role ON (
       (role.is_system = true AND role.business_id IS NULL AND role.name = member.role)
       OR (role.is_system = false AND role.business_id = member.business_id
         AND EXISTS (
           SELECT 1 FROM member_role_assignments assignment
           WHERE assignment.business_id = member.business_id
             AND assignment.user_id = member.user_id AND assignment.role_id = role.id
         ))
     )
     JOIN role_permissions role_permission ON role_permission.role_id = role.id
     JOIN permissions permission ON permission.id = role_permission.permission_id
     WHERE member.business_id = $1 AND member.user_id = $2`,
    [businessId, userId],
  )
  return new Set(result.rows.map(({ code }) => code))
}

async function mayGrantRole(client: PoolClient, businessId: string, userId: string, roleId: string) {
  const [actorPermissions, rolePermissions] = await Promise.all([
    getMemberPermissions(client, businessId, userId),
    client.query<{ code: string }>(
      `SELECT permission.code FROM role_permissions rp
       JOIN permissions permission ON permission.id = rp.permission_id
       WHERE rp.role_id = $1`,
      [roleId],
    ),
  ])
  return rolePermissions.rows.every(({ code }) => actorPermissions.has(code))
}

function invitationLink(appBaseUrl: string, token: string) {
  const url = new URL('/invitations/accept', appBaseUrl)
  url.searchParams.set('token', token)
  return url.toString()
}

async function deliverInvitation(
  pool: Pool,
  email: EmailService,
  appBaseUrl: string,
  invitation: { id: string; email: string; role: string; businessName: string },
  token: string,
) {
  try {
    await email.send({
      to: invitation.email,
      ...businessInvitationEmail(invitation.businessName, invitation.role, invitationLink(appBaseUrl, token)),
    })
    await pool.query(
      `UPDATE business_invitations SET delivery_status = 'sent'
       WHERE id = $1 AND accepted_at IS NULL AND cancelled_at IS NULL`,
      [invitation.id],
    )
    return true
  } catch (error) {
    await pool.query(
      `UPDATE business_invitations SET delivery_status = 'failed', expires_at = now()
       WHERE id = $1 AND accepted_at IS NULL`,
      [invitation.id],
    )
    const errorName = error instanceof Error ? error.name : 'UnknownError'
    console.error(`Business invitation delivery failed (${errorName}).`)
    return false
  }
}

export function createTeamRouter(pool: Pool, email: EmailService, appBaseUrl: string) {
  const router = Router()
  router.get('/members', requireBusinessPermission(pool, 'team.read'), async (_request, response, next) => {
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
  router.patch('/members/:userId', requireBusinessPermission(pool, 'team.manage'), async (request, response, next) => {
    const parsed = z.object({ role: memberRole }).safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid member role.', parsed.error.flatten()); return }
    if (parsed.data.role === 'Owner') { fail(response, 403, 'OWNER_ROLE_PROTECTED', 'The owner role cannot be assigned.'); return }
    try {
      const current = await pool.query('SELECT role FROM business_members WHERE business_id = $1 AND user_id = $2', [getBusinessId(response), request.params.userId])
      if (!current.rowCount) { fail(response, 404, 'MEMBER_NOT_FOUND', 'Team member not found.'); return }
      if (current.rows[0]!.role === 'Owner') { fail(response, 409, 'OWNER_ROLE_PROTECTED', 'The business owner role cannot be changed here.'); return }
      const targetRole = await pool.query<{ id: string }>(
        'SELECT id FROM roles WHERE business_id IS NULL AND is_system = true AND name = $1',
        [parsed.data.role],
      )
      const client = await pool.connect()
      let permitted = false
      try {
        permitted = Boolean(targetRole.rows[0] && await mayGrantRole(client, getBusinessId(response), getUserId(response), targetRole.rows[0].id))
      } finally { client.release() }
      if (!permitted) { fail(response, 403, 'ROLE_ESCALATION_DENIED', 'You cannot assign a role with permissions you do not have.'); return }
      const result = await pool.query(
        'UPDATE business_members SET role = $1 WHERE business_id = $2 AND user_id = $3 RETURNING user_id AS id, role',
        [parsed.data.role, getBusinessId(response), request.params.userId],
      )
      await audit(pool, getBusinessId(response), getUserId(response), 'team.member_role_updated', 'business_member', request.params.userId, { role: parsed.data.role })
      response.json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })
  router.get('/invitations', requireBusinessPermission(pool, 'team.read'), async (_request, response, next) => {
    try {
      const result = await pool.query(
        `SELECT id, email, role, expires_at AS "expiresAt", delivery_status AS "deliveryStatus",
           (expires_at <= now()) AS expired, (cancelled_at IS NOT NULL) AS cancelled,
           created_at AS "createdAt"
         FROM business_invitations WHERE business_id = $1 AND accepted_at IS NULL
         ORDER BY created_at DESC`,
        [getBusinessId(response)],
      )
      response.json({ success: true, data: result.rows })
    } catch (error) { next(error) }
  })
  router.post('/invitations', requireBusinessPermission(pool, 'team.invite'), async (request, response, next) => {
    const parsed = z.object({ email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()), role: memberRole.exclude(['Owner']).default('Cashier') }).safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid invitation.', parsed.error.flatten()); return }
    const rawToken = randomBytes(32).toString('base64url')
    const client = await pool.connect()
    let invitation: { id: string; email: string; role: string; businessName: string } | undefined
    try {
      await client.query('BEGIN')
      const member = await client.query(
        'SELECT 1 FROM business_members bm JOIN users u ON u.id = bm.user_id WHERE bm.business_id = $1 AND lower(u.email) = $2',
        [getBusinessId(response), parsed.data.email],
      )
      if (member.rowCount) {
        await client.query('ROLLBACK')
        fail(response, 409, 'ALREADY_BUSINESS_MEMBER', 'This account is already a member of the business.')
        return
      }
      const targetRole = await client.query<{ id: string }>(
        'SELECT id FROM roles WHERE business_id IS NULL AND is_system = true AND name = $1',
        [parsed.data.role],
      )
      const mayGrant = Boolean(
        targetRole.rows[0]
        && await mayGrantRole(client, getBusinessId(response), getUserId(response), targetRole.rows[0].id),
      )
      if (!mayGrant) {
        await client.query('ROLLBACK')
        fail(response, 403, 'ROLE_ESCALATION_DENIED', 'You cannot invite a member with permissions you are not authorized to grant.')
        return
      }
      const result = await client.query(
        `INSERT INTO business_invitations(business_id, email, role, invited_by, token_hash, expires_at)
         VALUES ($1,$2,$3,$4,$5,now() + interval '7 days')
         ON CONFLICT (business_id, email) DO UPDATE SET role = EXCLUDED.role, invited_by = EXCLUDED.invited_by,
           token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at,
           accepted_at = NULL, cancelled_at = NULL, delivery_status = 'pending'
         WHERE business_invitations.accepted_at IS NOT NULL OR business_invitations.cancelled_at IS NOT NULL
           OR business_invitations.expires_at <= now() OR business_invitations.delivery_status = 'failed'
         RETURNING id, email, role, expires_at AS "expiresAt"`,
        [getBusinessId(response), parsed.data.email, parsed.data.role, getUserId(response), createHash('sha256').update(rawToken).digest('hex')],
      )
      if (!result.rowCount) {
        await client.query('ROLLBACK')
        fail(response, 409, 'INVITATION_ALREADY_PENDING', 'An active invitation already exists. Resend or cancel it first.')
        return
      }
      const business = await client.query('SELECT name FROM businesses WHERE id = $1', [getBusinessId(response)])
      const createdInvitation = { ...result.rows[0]!, businessName: business.rows[0]!.name }
      invitation = createdInvitation
      await audit(client, getBusinessId(response), getUserId(response), 'team.invitation_created', 'business_invitation', createdInvitation.id, { email: createdInvitation.email, role: createdInvitation.role })
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      next(error)
      return
    } finally { client.release() }
    if (!invitation) return
    const issued = invitation
    if (!await deliverInvitation(pool, email, appBaseUrl, issued, rawToken)) {
      response.status(503).json({ success: false, error: { code: 'EMAIL_DELIVERY_FAILED', message: 'Invitation email could not be delivered. You may retry delivery from the invitation list.', details: {} } })
      return
    }
    response.status(201).json({ success: true, data: { id: issued.id, email: issued.email, role: issued.role, deliveryStatus: 'sent' } })
  })
  router.post('/invitations/:id/resend', requireBusinessPermission(pool, 'team.invite'), async (request, response, next) => {
    const rawToken = randomBytes(32).toString('base64url')
    const client = await pool.connect()
    let invitation: { id: string; email: string; role: string; businessName: string } | undefined
    try {
      await client.query('BEGIN')
      const result = await client.query(
        `UPDATE business_invitations invitation
         SET token_hash = $1, expires_at = now() + interval '7 days', delivery_status = 'pending'
         FROM businesses business
         WHERE invitation.business_id = $2 AND invitation.id = $3
           AND business.id = invitation.business_id AND invitation.accepted_at IS NULL
           AND invitation.cancelled_at IS NULL
         RETURNING invitation.id, invitation.email, invitation.role, business.name AS "businessName"`,
        [createHash('sha256').update(rawToken).digest('hex'), getBusinessId(response), request.params.id],
      )
      if (!result.rowCount) {
        await client.query('ROLLBACK')
        fail(response, 404, 'INVITATION_NOT_FOUND', 'Pending invitation not found.')
        return
      }
      const updatedInvitation = result.rows[0] as { id: string; email: string; role: string; businessName: string }
      invitation = updatedInvitation
      await audit(client, getBusinessId(response), getUserId(response), 'team.invitation_resent', 'business_invitation', updatedInvitation.id)
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      next(error)
      return
    } finally { client.release() }
    if (!invitation) return
    const issued = invitation
    if (!await deliverInvitation(pool, email, appBaseUrl, issued, rawToken)) {
      response.status(503).json({ success: false, error: { code: 'EMAIL_DELIVERY_FAILED', message: 'Invitation email could not be delivered. You may retry delivery.', details: {} } })
      return
    }
    response.json({ success: true, data: { id: issued.id, email: issued.email, role: issued.role, deliveryStatus: 'sent' } })
  })
  router.delete('/invitations/:id', requireBusinessPermission(pool, 'team.manage'), async (request, response, next) => {
    try {
      const result = await pool.query(
        `UPDATE business_invitations SET cancelled_at = now()
         WHERE business_id = $1 AND id = $2 AND accepted_at IS NULL AND cancelled_at IS NULL
         RETURNING id`,
        [getBusinessId(response), request.params.id],
      )
      if (!result.rowCount) { fail(response, 404, 'INVITATION_NOT_FOUND', 'Invitation not found.'); return }
      await audit(pool, getBusinessId(response), getUserId(response), 'team.invitation_cancelled', 'business_invitation', request.params.id)
      response.json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })
  router.get('/roles', requireBusinessPermission(pool, 'team.read'), async (_request, response, next) => {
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
  router.post('/roles', requireBusinessPermission(pool, 'team.manage'), async (request, response, next) => {
    const parsed = roleSchema.safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid custom role.', parsed.error.flatten()); return }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const actorPermissions = await getMemberPermissions(client, getBusinessId(response), getUserId(response))
      const unauthorized = parsed.data.permissions.filter((code) => !actorPermissions.has(code))
      if (unauthorized.length) {
        await client.query('ROLLBACK')
        fail(response, 403, 'ROLE_ESCALATION_DENIED', 'Custom roles may only include permissions you are authorized to grant.', { permissions: unauthorized })
        return
      }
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
  router.post('/members/:userId/roles/:roleId', requireBusinessPermission(pool, 'team.manage'), async (request, response, next) => {
    const client = await pool.connect()
    try {
      const allowed = await mayGrantRole(client, getBusinessId(response), getUserId(response), request.params.roleId)
      if (!allowed) { fail(response, 403, 'ROLE_ESCALATION_DENIED', 'You cannot assign a role with permissions you do not have.'); return }
      const result = await client.query(
        `INSERT INTO member_role_assignments(business_id, user_id, role_id, assigned_by)
         SELECT $1,$2,r.id,$4 FROM roles r JOIN business_members bm ON bm.business_id = $1 AND bm.user_id = $2
         WHERE r.id = $3 AND r.business_id = $1 RETURNING role_id AS "roleId"`,
        [getBusinessId(response), request.params.userId, request.params.roleId, getUserId(response)],
      )
      if (!result.rowCount) { fail(response, 404, 'MEMBER_OR_ROLE_NOT_FOUND', 'Member or custom role not found for this business.'); return }
      response.status(201).json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) } finally { client.release() }
  })
  return router
}
