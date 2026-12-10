import argon2 from 'argon2'
import { Router, type Request, type Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { Pool } from 'pg'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import type { EmailService } from '../email/emailService.js'
import { passwordResetEmail, verificationEmail } from '../email/emailService.js'
import type { AppConfig } from '../config.js'
import { loginSchema, registerSchema, resetPasswordSchema, tokenSchema } from './schemas.js'
import { createRawToken, hashToken } from './token.js'

const sessionDayMs = 24 * 60 * 60 * 1000
const verificationLifetimeHours = 24
const resetLifetimeMinutes = 60
const dummyPasswordHash = argon2.hash(randomBytes(32).toString('hex'), { type: argon2.argon2id })

function rateLimiter(windowMs: number, limit: number, message: string) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: message },
  })
}

function validationError(response: Response, error: { issues: Array<{ path: PropertyKey[]; message: string }> }) {
  response.status(400).json({
    error: 'Check the highlighted fields and try again.',
    code: 'validation_failed',
    fields: Object.fromEntries(error.issues.map((issue) => [String(issue.path[0] ?? 'form'), issue.message])),
  })
}

function writeAuthEvent(pool: Pool, request: Request, eventType: string, userId: string | null, metadata: Record<string, unknown> = {}) {
  return pool.query(
    'INSERT INTO authentication_events(user_id, event_type, ip_address, user_agent, metadata) VALUES ($1, $2, $3, $4, $5)',
    [userId, eventType, request.ip ?? null, request.get('user-agent')?.slice(0, 512) ?? null, metadata],
  )
}

function verificationLink(config: AppConfig, token: string) {
  const link = new URL('/verify-email', config.APP_BASE_URL)
  link.searchParams.set('token', token)
  return link.toString()
}

function resetLink(config: AppConfig, token: string) {
  const link = new URL('/reset-password', config.APP_BASE_URL)
  link.searchParams.set('token', token)
  return link.toString()
}

async function issueEmailToken(pool: Pool, email: string, purpose: 'verification' | 'password-reset') {
  const table = purpose === 'verification' ? 'email_verification_tokens' : 'password_reset_tokens'
  const expiry = purpose === 'verification' ? "interval '24 hours'" : "interval '60 minutes'"
  const verifiedClause = purpose === 'verification' ? 'AND email_verified_at IS NULL' : ''
  const client = await pool.connect()
  const token = createRawToken()
  try {
    await client.query('BEGIN')
    const user = await client.query<{ id: string; full_name: string }>(
      `SELECT id, full_name FROM users WHERE email = $1 ${verifiedClause} FOR UPDATE`,
      [email],
    )
    const account = user.rows[0]
    if (account) {
      await client.query(`DELETE FROM ${table} WHERE user_id = $1 AND consumed_at IS NULL`, [account.id])
      await client.query(
        `INSERT INTO ${table}(user_id, token_hash, expires_at) VALUES ($1, $2, now() + ${expiry})`,
        [account.id, hashToken(token)],
      )
    }
    await client.query('COMMIT')
    return account ? { ...account, token } : undefined
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

async function sendGenericResponse(response: Response, startedAt: number, message: string) {
  const remaining = 200 - (Date.now() - startedAt)
  if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining))
  response.json({ message })
}

export function createAuthRouter(pool: Pool, email: EmailService, config: AppConfig) {
  const router = Router()
  const registrationLimit = rateLimiter(60 * 60 * 1000, 5, 'Too many registration attempts. Please wait and try again.')
  const loginLimit = rateLimiter(15 * 60 * 1000, 10, 'Too many authentication attempts. Please wait and try again.')
  const verificationLimit = rateLimiter(15 * 60 * 1000, 10, 'Too many link attempts. Please wait and try again.')
  const resendLimit = rateLimiter(60 * 60 * 1000, 3, 'Too many requests. Please wait before trying again.')

  router.post('/register', registrationLimit, async (request, response, next) => {
    const parsed = registerSchema.safeParse(request.body)
    if (!parsed.success) return validationError(response, parsed.error)
    const input = parsed.data
    const client = await pool.connect()
    const rawToken = createRawToken()
    let userId = ''

    try {
      await client.query('BEGIN')
      const user = await client.query<{ id: string }>(
        'INSERT INTO users(full_name, email, password_hash) VALUES ($1, $2, $3) RETURNING id',
        [input.fullName, input.email, await argon2.hash(input.password, { type: argon2.argon2id })],
      )
      userId = user.rows[0]!.id
      const business = await client.query<{ id: string }>(
        'INSERT INTO businesses(name, business_type) VALUES ($1, $2) RETURNING id',
        [input.businessName, input.businessType],
      )
      const businessId = business.rows[0]!.id
      await client.query(
        'INSERT INTO business_members(business_id, user_id, role) VALUES ($1, $2, $3)',
        [businessId, userId, 'Owner'],
      )
      await client.query(
        `INSERT INTO business_settings(business_id, settings)
         VALUES ($1, $2)`,
        [businessId, {
          business: { name: input.businessName, type: input.businessType, country: 'Ghana' },
          regional: { country: 'Ghana', currency: 'GHS', timezone: 'Africa/Accra', dateFormat: 'DD/MM/YYYY', numberFormat: '1,234.56' },
          tax: { enabled: false, name: '', percentage: 0, registrationNumber: '', additionalSettings: '' },
          documents: { businessName: input.businessName, invoicePrefix: 'SME-INV', paymentTerms: '14 days', invoiceFooter: 'Thank you for your business.', receiptFooter: '', defaultInvoiceNotes: '' },
          notifications: { lowStock: true, newSales: true, invoiceDue: true, overdueInvoices: true, expenseActivity: false, teamInvitations: true, subscription: true },
        }],
      )
      await client.query(
        'INSERT INTO email_verification_tokens(user_id, token_hash, expires_at) VALUES ($1, $2, now() + ($3 * interval \'1 hour\'))',
        [userId, hashToken(rawToken), verificationLifetimeHours],
      )
      await client.query(
        'INSERT INTO authentication_events(user_id, event_type, ip_address, user_agent) VALUES ($1, $2, $3, $4)',
        [userId, 'registration_created', request.ip ?? null, request.get('user-agent')?.slice(0, 512) ?? null],
      )
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
        response.status(409).json({ error: 'An account with this email may already exist.', code: 'email_unavailable' })
        return
      }
      next(error)
      return
    } finally {
      client.release()
    }

    try {
      await email.send({ to: input.email, ...verificationEmail(input.fullName, verificationLink(config, rawToken)) })
    } catch (error) {
      const errorName = error instanceof Error ? error.name : 'UnknownError'
      console.error(`Verification email delivery failed for account ${userId} (${errorName}).`)
      response.status(503).json({ error: 'Your account was created, but verification email delivery failed. Please request a new email.', code: 'email_delivery_failed' })
      return
    }
    response.status(201).json({ message: 'Account created. Check your email to verify your address.', verificationRequired: true })
  })

  router.post('/business-invitations/accept', verificationLimit, async (request, response, next) => {
    const parsed = tokenSchema.safeParse(request.body)
    if (!parsed.success) return validationError(response, parsed.error)
    const userId = request.session.auth?.userId
    if (!userId) {
      response.status(401).json({ error: 'Sign in to accept this invitation.', code: 'unauthenticated' })
      return
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const user = await client.query<{ email: string; email_verified_at: Date | null; account_status: string }>(
        'SELECT email, email_verified_at, account_status FROM users WHERE id = $1 FOR UPDATE',
        [userId],
      )
      if (!user.rowCount || !user.rows[0]!.email_verified_at || user.rows[0]!.account_status !== 'active') {
        await client.query('ROLLBACK')
        response.status(403).json({ error: 'A verified, active account is required to accept an invitation.', code: 'account_not_eligible' })
        return
      }

      const invitation = await client.query<{ id: string; business_id: string; email: string; role: string }>(
        `SELECT id, business_id, email, role FROM business_invitations
         WHERE token_hash = $1 AND accepted_at IS NULL AND cancelled_at IS NULL
           AND expires_at > now() AND delivery_status = 'sent'
         FOR UPDATE`,
        [hashToken(parsed.data.token)],
      )
      if (!invitation.rowCount) {
        await client.query('ROLLBACK')
        response.status(410).json({ error: 'This invitation is invalid, expired or has already been used.', code: 'invitation_unavailable' })
        return
      }
      const invite = invitation.rows[0]!
      if (user.rows[0]!.email.toLowerCase() !== invite.email.toLowerCase()) {
        await client.query('ROLLBACK')
        response.status(403).json({ error: 'Sign in with the email address that received this invitation.', code: 'invitation_email_mismatch' })
        return
      }
      const existing = await client.query(
        'SELECT 1 FROM business_members WHERE business_id = $1 AND user_id = $2',
        [invite.business_id, userId],
      )
      if (existing.rowCount) {
        await client.query('ROLLBACK')
        response.status(409).json({ error: 'This account is already a member of the business.', code: 'already_business_member' })
        return
      }
      await client.query(
        'INSERT INTO business_members(business_id, user_id, role) VALUES ($1,$2,$3)',
        [invite.business_id, userId, invite.role],
      )
      await client.query(
        'UPDATE business_invitations SET accepted_at = now() WHERE id = $1',
        [invite.id],
      )
      await client.query(
        `INSERT INTO audit_logs(business_id, user_id, action, resource_type, resource_id)
         VALUES ($1,$2,'team.invitation_accepted','business_invitation',$3)`,
        [invite.business_id, userId, invite.id],
      )
      await client.query(
        `INSERT INTO notifications(business_id, user_id, title, message, type, metadata)
         SELECT $1, invitation.invited_by, 'Team invitation accepted',
           $2, 'team', jsonb_build_object('invitationId', $3::text)
         FROM business_invitations invitation
         WHERE invitation.id = $3::uuid AND invitation.invited_by IS NOT NULL`,
        [invite.business_id, `${user.rows[0]!.email} accepted the team invitation.`, invite.id],
      )
      const business = await client.query<{ id: string; name: string }>(
        'SELECT id, name FROM businesses WHERE id = $1',
        [invite.business_id],
      )
      await client.query('COMMIT')
      response.json({ success: true, data: { business: business.rows[0], role: invite.role } })
    } catch (error) {
      await client.query('ROLLBACK')
      next(error)
    } finally {
      client.release()
    }
  })

  router.post('/login', loginLimit, async (request, response, next) => {
    const parsed = loginSchema.safeParse(request.body)
    if (!parsed.success) return validationError(response, parsed.error)
    try {
      const result = await pool.query<{
        id: string
        full_name: string
        email: string
        password_hash: string
        email_verified_at: Date | null
      }>('SELECT id, full_name, email, password_hash, email_verified_at FROM users WHERE email = $1', [parsed.data.email])
      const user = result.rows[0]
      const passwordHash = user?.password_hash ?? await dummyPasswordHash
      const passwordMatches = await argon2.verify(passwordHash, parsed.data.password)
      if (!user || !passwordMatches) {
        await writeAuthEvent(pool, request, 'login_failed', user?.id ?? null)
        response.status(401).json({ error: 'Email or password is incorrect.', code: 'invalid_credentials' })
        return
      }
      if (!user.email_verified_at) {
        await writeAuthEvent(pool, request, 'login_unverified', user.id)
        response.status(403).json({ error: 'Verify your email address before signing in.', code: 'email_not_verified' })
        return
      }
      const membership = await pool.query<{ business_id: string }>(
        'SELECT business_id FROM business_members WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1',
        [user.id],
      )
      const firstMembership = membership.rows[0]
      if (!firstMembership) {
        response.status(403).json({ error: 'This account does not have an active business membership.', code: 'membership_required' })
        return
      }
      await new Promise<void>((resolve, reject) => {
        request.session.regenerate((error) => error ? reject(error) : resolve())
      })
      request.session.auth = {
        userId: user.id,
        activeBusinessId: firstMembership.business_id,
        rememberMe: parsed.data.rememberMe,
      }
      request.session.cookie.maxAge = (parsed.data.rememberMe ? 30 : 1) * sessionDayMs
      await new Promise<void>((resolve, reject) => {
        request.session.save((error) => error ? reject(error) : resolve())
      })
      await writeAuthEvent(pool, request, 'login_succeeded', user.id)
      response.json({ user: { id: user.id, fullName: user.full_name, email: user.email }, activeBusinessId: firstMembership.business_id })
    } catch (error) {
      next(error)
    }
  })

  router.post('/logout', async (request, response, next) => {
    const userId = request.session.auth?.userId ?? null
    request.session.destroy(async (error) => {
      if (error) {
        next(error)
        return
      }
      response.clearCookie('smeflow.sid', {
        httpOnly: true,
        secure: config.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
      })
      if (userId) {
        try {
          await writeAuthEvent(pool, request, 'logout', userId)
        } catch (eventError) {
          console.error('Could not write logout audit event.', eventError)
        }
      }
      response.status(204).end()
    })
  })

  router.get('/me', async (request, response, next) => {
    const auth = request.session.auth
    if (!auth) {
      response.status(401).json({ error: 'Sign in to continue.', code: 'unauthenticated' })
      return
    }
    try {
      const result = await pool.query<{
        id: string
        full_name: string
        email: string
        business_id: string
        business_name: string
        business_type: string
        role: string
      }>(
        `SELECT u.id, u.full_name, u.email, b.id AS business_id, b.name AS business_name,
                b.business_type, bm.role
         FROM users u
         JOIN business_members bm ON bm.user_id = u.id
         JOIN businesses b ON b.id = bm.business_id
         WHERE u.id = $1
         ORDER BY bm.created_at`,
        [auth.userId],
      )
      const activeBusiness = result.rows.find((row) => row.business_id === auth.activeBusinessId)
      if (!activeBusiness) {
        request.session.auth = undefined
        response.status(401).json({ error: 'Your business access has changed. Sign in again.', code: 'membership_invalid' })
        return
      }
      response.json({
        user: { id: activeBusiness.id, fullName: activeBusiness.full_name, email: activeBusiness.email },
        activeBusinessId: activeBusiness.business_id,
        businesses: result.rows.map((row) => ({ id: row.business_id, name: row.business_name, businessType: row.business_type, role: row.role })),
      })
    } catch (error) {
      next(error)
    }
  })

  router.post('/businesses/:businessId/activate', async (request, response, next) => {
    const userId = request.session.auth?.userId
    if (!userId) {
      response.status(401).json({ error: 'Sign in to continue.', code: 'unauthenticated' })
      return
    }
    try {
      const membership = await pool.query(
        'SELECT 1 FROM business_members WHERE user_id = $1 AND business_id = $2',
        [userId, request.params.businessId],
      )
      if (!membership.rowCount) {
        response.status(404).json({ error: 'Business not found.', code: 'business_not_found' })
        return
      }
      const currentAuth = request.session.auth
      if (!currentAuth) {
        response.status(401).json({ error: 'Sign in to continue.', code: 'unauthenticated' })
        return
      }
      request.session.auth = { ...currentAuth, activeBusinessId: request.params.businessId }
      response.json({ activeBusinessId: request.params.businessId })
    } catch (error) {
      next(error)
    }
  })

  router.post('/verify-email', verificationLimit, async (request, response, next) => {
    const parsed = tokenSchema.safeParse(request.body)
    if (!parsed.success) return validationError(response, parsed.error)
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const token = await client.query<{ id: string; user_id: string }>(
        `SELECT id, user_id FROM email_verification_tokens
         WHERE token_hash = $1 AND consumed_at IS NULL AND expires_at > now()
         FOR UPDATE`,
        [hashToken(parsed.data.token)],
      )
      const found = token.rows[0]
      if (!found) {
        await client.query('ROLLBACK')
        response.status(400).json({ error: 'This verification link is invalid or has expired. Request a new one to continue.', code: 'verification_link_invalid' })
        return
      }
      await client.query('UPDATE email_verification_tokens SET consumed_at = now() WHERE id = $1', [found.id])
      await client.query('UPDATE users SET email_verified_at = now() WHERE id = $1', [found.user_id])
      await client.query(
        'INSERT INTO authentication_events(user_id, event_type, ip_address, user_agent) VALUES ($1, $2, $3, $4)',
        [found.user_id, 'email_verified', request.ip ?? null, request.get('user-agent')?.slice(0, 512) ?? null],
      )
      await client.query('COMMIT')
      response.json({ message: 'Email verified. You can now sign in.' })
    } catch (error) {
      await client.query('ROLLBACK')
      next(error)
    } finally {
      client.release()
    }
  })

  router.post('/resend-verification', resendLimit, async (request, response, next) => {
    const startedAt = Date.now()
    const emailAddress = typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : ''
    const emailParsed = z.email().safeParse(emailAddress)
    if (!emailParsed.success) {
      await sendGenericResponse(response, startedAt, 'If that account needs verification, an email will be sent.')
      return
    }
    try {
      const issued = await issueEmailToken(pool, emailParsed.data, 'verification')
      if (issued) {
        void email.send({ to: emailParsed.data, ...verificationEmail(issued.full_name, verificationLink(config, issued.token)) }).catch((emailError: unknown) => {
          const errorName = emailError instanceof Error ? emailError.name : 'UnknownError'
          console.error(`Verification email delivery failed during resend (${errorName}).`)
        })
        void writeAuthEvent(pool, request, 'verification_resent', issued.id).catch(() => {
          console.error('Could not write verification-resend audit event.')
        })
      }
      await sendGenericResponse(response, startedAt, 'If that account needs verification, an email will be sent.')
    } catch (error) {
      next(error)
    }
  })

  router.post('/forgot-password', resendLimit, async (request, response, next) => {
    const startedAt = Date.now()
    const emailAddress = typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : ''
    const emailParsed = z.email().safeParse(emailAddress)
    if (!emailParsed.success) {
      await sendGenericResponse(response, startedAt, 'If an account exists for that email, password reset instructions will be sent.')
      return
    }
    try {
      const issued = await issueEmailToken(pool, emailParsed.data, 'password-reset')
      if (issued) {
        void email.send({ to: emailParsed.data, ...passwordResetEmail(issued.full_name, resetLink(config, issued.token)) }).catch((emailError: unknown) => {
          const errorName = emailError instanceof Error ? emailError.name : 'UnknownError'
          console.error(`Password reset email delivery failed (${errorName}).`)
        })
        void writeAuthEvent(pool, request, 'password_reset_requested', issued.id).catch(() => {
          console.error('Could not write password-reset audit event.')
        })
      }
      await sendGenericResponse(response, startedAt, 'If an account exists for that email, password reset instructions will be sent.')
    } catch (error) {
      next(error)
    }
  })

  router.post('/reset-password', verificationLimit, async (request, response, next) => {
    const parsed = resetPasswordSchema.safeParse(request.body)
    if (!parsed.success) return validationError(response, parsed.error)
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const token = await client.query<{ id: string; user_id: string }>(
        `SELECT id, user_id FROM password_reset_tokens
         WHERE token_hash = $1 AND consumed_at IS NULL AND expires_at > now()
         FOR UPDATE`,
        [hashToken(parsed.data.token)],
      )
      const found = token.rows[0]
      if (!found) {
        await client.query('ROLLBACK')
        response.status(400).json({ error: 'This reset link is invalid or has expired. Request a new one to continue.', code: 'reset_link_invalid' })
        return
      }
      await client.query('UPDATE password_reset_tokens SET consumed_at = now() WHERE id = $1', [found.id])
      await client.query(
        'UPDATE users SET password_hash = $1 WHERE id = $2',
        [await argon2.hash(parsed.data.password, { type: argon2.argon2id }), found.user_id],
      )
      await client.query('DELETE FROM sessions WHERE sess::jsonb #>> \'{auth,userId}\' = $1', [found.user_id])
      await client.query(
        'INSERT INTO authentication_events(user_id, event_type, ip_address, user_agent) VALUES ($1, $2, $3, $4)',
        [found.user_id, 'password_reset_completed', request.ip ?? null, request.get('user-agent')?.slice(0, 512) ?? null],
      )
      await client.query('COMMIT')
      response.json({ message: 'Password updated. Sign in with your new password.' })
    } catch (error) {
      await client.query('ROLLBACK')
      next(error)
    } finally {
      client.release()
    }
  })

  router.get('/dev/emails/:id', (request, response) => {
    if (config.NODE_ENV === 'production' || !email.getDevelopmentMessage) {
      response.status(404).json({ error: 'Not found.' })
      return
    }
    if (!['localhost', '127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.ip ?? '')) {
      response.status(404).json({ error: 'Not found.' })
      return
    }
    const message = email.getDevelopmentMessage(request.params.id)
    if (!message) {
      response.status(404).json({ error: 'Email preview not found.' })
      return
    }
    response.json(message)
  })

  return router
}
