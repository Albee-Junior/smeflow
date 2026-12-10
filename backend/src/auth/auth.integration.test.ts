import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../app.js'
import { loadConfig } from '../config.js'
import type { AuthEmail, EmailService } from '../email/emailService.js'
import { hashToken } from './token.js'

const databaseUrl = process.env.AUTH_TEST_DATABASE_URL
const runIntegration = Boolean(databaseUrl)
const emails: AuthEmail[] = []
const emailService: EmailService = {
  async send(message) {
    emails.push({ id: randomUUID(), ...message })
  },
}

const pool = databaseUrl ? new pg.Pool({ connectionString: databaseUrl, max: 4 }) : null
let app: ReturnType<typeof createApp>

const testConfig = () => loadConfig({
  NODE_ENV: 'test',
  PORT: '4000',
  FRONTEND_ORIGIN: 'http://localhost:5173',
  DATABASE_URL: databaseUrl ?? 'postgres://unused:unused@localhost:5432/unused',
  SESSION_SECRET: 'integration-session-secret-longer-than-thirty-two',
  CSRF_SECRET: 'integration-csrf-secret-longer-than-thirty-two',
  APP_BASE_URL: 'http://localhost:5173',
  EMAIL_FROM: 'SMEFlow <no-reply@example.test>',
  SMTP_PORT: '587',
  SMTP_SECURE: 'false',
})

function getToken(message: AuthEmail) {
  const token = message.text.match(/[?&]token=([A-Za-z0-9_-]+)/)?.[1]
  if (!token) throw new Error('Test email did not contain an expected link token.')
  return token
}

describe.skipIf(!runIntegration)('PostgreSQL authentication flows', () => {
  beforeAll(async () => {
    if (!databaseUrl || !pool) throw new Error('AUTH_TEST_DATABASE_URL is required.')
    const databaseName = new URL(databaseUrl).pathname.replace(/^\//, '')
    if (!databaseName.toLowerCase().endsWith('test')) {
      throw new Error('AUTH_TEST_DATABASE_URL must point to a dedicated database whose name ends in "test".')
    }
    const migrationFile = fileURLToPath(new URL('../db/migrations/001_auth.sql', import.meta.url))
    await pool.query(await readFile(migrationFile, 'utf8'))
    await pool.query('TRUNCATE authentication_events, password_reset_tokens, email_verification_tokens, sessions, business_settings, business_members, businesses, users RESTART IDENTITY CASCADE')
    app = createApp(testConfig(), pool, emailService)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('registers atomically, enforces verification, persists sessions, resets passwords, and checks memberships', async () => {
    const email = `auth-${randomUUID()}@example.test`
    const client = request.agent(app)
    const csrf = (await client.get('/api/auth/csrf').expect(200)).body.csrfToken as string
    const payload = {
      fullName: 'Ama Mensah',
      email,
      password: 'BusinessSecure2026',
      confirmPassword: 'BusinessSecure2026',
      businessName: 'Ama’s Store',
      businessType: 'Retail shop',
    }

    await client.post('/api/auth/register').set('X-CSRF-Token', csrf).send({ ...payload, password: 'bad' }).expect(400)
    const registration = await client.post('/api/auth/register').set('X-CSRF-Token', csrf).send(payload).expect(201)
    expect(registration.body.verificationRequired).toBe(true)
    await client.post('/api/auth/register').set('X-CSRF-Token', csrf).send(payload).expect(409)
    await client.post('/api/auth/login').set('X-CSRF-Token', csrf).send({ email, password: payload.password }).expect(403)

    const verificationEmail = [...emails].reverse().find((message) => message.to === email)
    expect(verificationEmail).toBeDefined()
    const verificationToken = getToken(verificationEmail!)
    await client.post('/api/auth/verify-email').set('X-CSRF-Token', csrf).send({ token: verificationToken }).expect(200)
    await client.post('/api/auth/verify-email').set('X-CSRF-Token', csrf).send({ token: verificationToken }).expect(400)

    await client.post('/api/auth/login').set('X-CSRF-Token', csrf).send({ email, password: 'WrongSecure2026' }).expect(401)
    await client.post('/api/auth/login').set('X-CSRF-Token', csrf).send({ email, password: payload.password, rememberMe: true }).expect(200)
    const signedIn = await client.get('/api/auth/me').expect(200)
    const ownBusinessId = signedIn.body.activeBusinessId as string
    expect(signedIn.body.businesses[0].role).toBe('Owner')
    await client.get('/api/auth/me').expect(200)

    const unrelated = await pool!.query<{ id: string }>(
      'INSERT INTO businesses(name, business_type) VALUES ($1, $2) RETURNING id',
      [`Other ${randomUUID()}`, 'Retail shop'],
    )
    await client.post(`/api/auth/businesses/${unrelated.rows[0]!.id}/activate`).set('X-CSRF-Token', csrf).send({}).expect(404)
    await client.get('/api/business/context').expect(200)

    const forgot = await request.agent(app)
    const forgotCsrf = (await forgot.get('/api/auth/csrf').expect(200)).body.csrfToken as string
    await forgot.post('/api/auth/forgot-password').set('X-CSRF-Token', forgotCsrf).send({ email }).expect(200)
    const resetEmail = [...emails].reverse().find((message) => message.to === email && message.subject.includes('Reset'))
    expect(resetEmail).toBeDefined()
    const resetToken = getToken(resetEmail!)
    await forgot.post('/api/auth/reset-password').set('X-CSRF-Token', forgotCsrf).send({
      token: resetToken,
      password: 'AnotherSecure2026',
      confirmPassword: 'AnotherSecure2026',
    }).expect(200)
    await client.get('/api/auth/me').expect(401)
    await forgot.post('/api/auth/reset-password').set('X-CSRF-Token', forgotCsrf).send({
      token: resetToken,
      password: 'AnotherSecure2026',
      confirmPassword: 'AnotherSecure2026',
    }).expect(400)

    const verifiedLogin = await request.agent(app)
    const loginCsrf = (await verifiedLogin.get('/api/auth/csrf').expect(200)).body.csrfToken as string
    await verifiedLogin.post('/api/auth/login').set('X-CSRF-Token', loginCsrf).send({ email, password: 'AnotherSecure2026' }).expect(200)
    await verifiedLogin.post('/api/auth/logout').set('X-CSRF-Token', loginCsrf).send({}).expect(204)
    await verifiedLogin.get('/api/auth/me').expect(401)

    expect(ownBusinessId).toBeTruthy()
  })

  it('rejects an expired verification token and returns the same forgot-password response for unknown emails', async () => {
    const email = `expired-${randomUUID()}@example.test`
    const client = request.agent(app)
    const csrf = (await client.get('/api/auth/csrf').expect(200)).body.csrfToken as string
    await client.post('/api/auth/register').set('X-CSRF-Token', csrf).send({
      fullName: 'Kojo Asare',
      email,
      password: 'BusinessSecure2026',
      confirmPassword: 'BusinessSecure2026',
      businessName: 'Kojo Retail',
      businessType: 'Retail shop',
    }).expect(201)
    const verification = [...emails].reverse().find((message) => message.to === email && message.subject.includes('Verify'))
    const token = getToken(verification!)
    await client.post('/api/auth/resend-verification').set('X-CSRF-Token', csrf).send({ email }).expect(200)
    const resentVerification = [...emails].reverse().find((message) => message.to === email && message.subject.includes('Verify'))
    const resentToken = getToken(resentVerification!)
    await pool!.query('UPDATE email_verification_tokens SET expires_at = now() - interval \'1 minute\' WHERE token_hash = $1', [hashToken(resentToken)])
    await client.post('/api/auth/verify-email').set('X-CSRF-Token', csrf).send({ token: resentToken }).expect(400)

    const first = await client.post('/api/auth/forgot-password').set('X-CSRF-Token', csrf).send({ email }).expect(200)
    const second = await client.post('/api/auth/forgot-password').set('X-CSRF-Token', csrf).send({ email: `missing-${randomUUID()}@example.test` }).expect(200)
    expect(first.body).toEqual(second.body)
    const reset = [...emails].reverse().find((message) => message.to === email && message.subject.includes('Reset'))
    const resetToken = getToken(reset!)
    await pool!.query('UPDATE password_reset_tokens SET expires_at = now() - interval \'1 minute\' WHERE token_hash = $1', [hashToken(resetToken)])
    await client.post('/api/auth/reset-password').set('X-CSRF-Token', csrf).send({
      token: resetToken,
      password: 'AnotherSecure2026',
      confirmPassword: 'AnotherSecure2026',
    }).expect(400)
  })
})
