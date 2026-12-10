import argon2 from 'argon2'
import pg from 'pg'
import { randomUUID } from 'node:crypto'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import { createApp } from '../app.js'
import { loadConfig } from '../config.js'
import type { EmailService } from '../email/emailService.js'

const databaseUrl = process.env.SMEFLOW_TEST_DATABASE_URL
const testDatabaseUrl = databaseUrl ? new URL(databaseUrl) : undefined
const enabled = Boolean(
  testDatabaseUrl
  && ['localhost', '127.0.0.1', '::1'].includes(testDatabaseUrl.hostname)
  && /(?:security|integration).*test/i.test(testDatabaseUrl.pathname),
)

describe.skipIf(!enabled)('isolated business authorization integration tests', () => {
  const config = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: databaseUrl!,
    FRONTEND_ORIGIN: 'http://localhost:5173',
    SESSION_SECRET: 'integration-session-secret-longer-than-32-bytes',
    CSRF_SECRET: 'integration-csrf-secret-longer-than-32-bytes',
    APP_BASE_URL: 'http://localhost:5173',
    EMAIL_FROM: 'test@smeflow.local',
  })
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 }) as Pool
  const sentEmails: Array<{ to: string; text: string }> = []
  const email: EmailService = { async send(message) { sentEmails.push({ to: message.to, text: message.text }) } }
  const app = createApp(config, pool, email)
  const createdBusinesses: string[] = []
  const createdUsers: string[] = []

  afterAll(async () => {
    if (createdBusinesses.length) await pool.query('DELETE FROM businesses WHERE id = ANY($1::uuid[])', [createdBusinesses])
    if (createdUsers.length) await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUsers])
    await pool.end()
  })

  async function createUser(emailAddress: string) {
    const result = await pool.query<{ id: string }>(
      `INSERT INTO users(full_name, email, password_hash, email_verified_at)
       VALUES ($1, $2, $3, now()) RETURNING id`,
      [emailAddress.split('@')[0], emailAddress, await argon2.hash('TestPassword2026!', { type: argon2.argon2id })],
    )
    createdUsers.push(result.rows[0]!.id)
    return result.rows[0]!.id
  }

  async function createBusiness(name: string, userId: string, role: 'Admin' | 'Owner') {
    const business = await pool.query<{ id: string }>(
      'INSERT INTO businesses(name, business_type) VALUES ($1, $2) RETURNING id',
      [name, 'Test business'],
    )
    const businessId = business.rows[0]!.id
    createdBusinesses.push(businessId)
    await pool.query(
      'INSERT INTO business_members(business_id, user_id, role) VALUES ($1, $2, $3)',
      [businessId, userId, role],
    )
    return businessId
  }

  async function login(emailAddress: string) {
    const agent = request.agent(app)
    const csrf = await agent.get('/api/auth/csrf')
    const response = await agent.post('/api/auth/login')
      .set('X-CSRF-Token', csrf.body.csrfToken)
      .send({ email: emailAddress, password: 'TestPassword2026!', rememberMe: false })
    expect(response.status).toBe(200)
    return { agent, csrfToken: csrf.body.csrfToken as string }
  }

  it('blocks cross-tenant access through API aliases, prevents role-grant escalation, and rejects suspension bypasses', async () => {
    const adminEmail = `tenant-admin-${randomUUID()}@test.local`
    const customEmail = `invite-only-${randomUUID()}@test.local`
    const ownerEmail = `tenant-owner-${randomUUID()}@test.local`
    const adminUser = await createUser(adminEmail)
    const customUser = await createUser(customEmail)
    const ownerUser = await createUser(ownerEmail)
    const businessA = await createBusiness(`Tenant A ${randomUUID()}`, adminUser, 'Admin')
    const businessB = await createBusiness(`Tenant B ${randomUUID()}`, ownerUser, 'Owner')
    await pool.query('INSERT INTO business_members(business_id, user_id, role) VALUES ($1,$2,\'Custom\')', [businessA, customUser])

    const customRole = await pool.query<{ id: string }>(
      'INSERT INTO roles(business_id, name) VALUES ($1,$2) RETURNING id',
      [businessA, `Invite only ${randomUUID()}`],
    )
    await pool.query(
      `INSERT INTO role_permissions(role_id, permission_id)
       SELECT $1, id FROM permissions WHERE code = 'team.invite'`,
      [customRole.rows[0]!.id],
    )
    await pool.query(
      'INSERT INTO member_role_assignments(business_id, user_id, role_id, assigned_by) VALUES ($1,$2,$3,$4)',
      [businessA, customUser, customRole.rows[0]!.id, adminUser],
    )

    const foreignProduct = await pool.query<{ id: string }>(
      `INSERT INTO products(business_id, name, sku, cost_price, selling_price)
       VALUES ($1,'Tenant B product',$2,1,2) RETURNING id`,
      [businessB, `SKU-${randomUUID()}`],
    )
    const foreignCustomer = await pool.query<{ id: string }>(
      'INSERT INTO customers(business_id, name) VALUES ($1,$2) RETURNING id',
      [businessB, 'Tenant B customer'],
    )
    const foreignSale = await pool.query<{ id: string }>(
      `INSERT INTO sales(business_id, customer_id, sale_number, subtotal, total, outstanding_amount, payment_status)
       VALUES ($1,$2,$3,10,10,10,'Unpaid') RETURNING id`,
      [businessB, foreignCustomer.rows[0]!.id, `SALE-${randomUUID()}`],
    )
    const foreignTicket = await pool.query<{ id: string }>(
      'INSERT INTO support_tickets(business_id, created_by, subject) VALUES ($1,$2,$3) RETURNING id',
      [businessB, ownerUser, 'Tenant B private ticket'],
    )
    const businessCustomer = await pool.query<{ id: string }>(
      'INSERT INTO customers(business_id, name) VALUES ($1,$2) RETURNING id',
      [businessA, 'Tenant A customer'],
    )
    const businessProduct = await pool.query<{ id: string }>(
      `INSERT INTO products(business_id, name, sku, cost_price, selling_price, available_stock)
       VALUES ($1,'Tenant A product',$2,2,10,0) RETURNING id`,
      [businessA, `SKU-${randomUUID()}`],
    )
    const paymentSale = await pool.query<{ id: string }>(
      `INSERT INTO sales(business_id, customer_id, cashier_id, sale_number, subtotal, total, amount_paid, outstanding_amount, payment_status)
       VALUES ($1,$2,$3,$4,10,10,0,10,'Unpaid') RETURNING id`,
      [businessA, businessCustomer.rows[0]!.id, adminUser, `SALE-${randomUUID()}`],
    )
    const refundSale = await pool.query<{ id: string }>(
      `INSERT INTO sales(business_id, customer_id, cashier_id, sale_number, subtotal, total, amount_paid, outstanding_amount, payment_status)
       VALUES ($1,$2,$3,$4,10,10,10,0,'Paid') RETURNING id`,
      [businessA, businessCustomer.rows[0]!.id, adminUser, `SALE-${randomUUID()}`],
    )
    const refundSaleItem = await pool.query<{ id: string }>(
      `INSERT INTO sale_items(business_id, sale_id, product_id, historical_name, historical_sku, quantity,
         unit_selling_price, unit_cost_snapshot, line_total)
       VALUES ($1,$2,$3,'Tenant A product','SKU',1,10,2,10) RETURNING id`,
      [businessA, refundSale.rows[0]!.id, businessProduct.rows[0]!.id],
    )
    const adminSession = await login(adminEmail)

    const paymentKey = randomUUID()
    const paymentAttempts = await Promise.all([1, 2].map(() => adminSession.agent.post(`/api/v1/sales/${paymentSale.rows[0]!.id}/payments`)
      .set('X-CSRF-Token', adminSession.csrfToken)
      .send({ amount: '6.0000', method: 'Cash', idempotencyKey: paymentKey })))
    expect(paymentAttempts.map(({ status }) => status).sort()).toEqual([200, 201])
    const recordedPayments = await pool.query<{ amount: string }>(
      "SELECT amount FROM payments WHERE business_id = $1 AND sale_id = $2 AND payment_type = 'Sale' AND idempotency_key = $3",
      [businessA, paymentSale.rows[0]!.id, paymentKey],
    )
    expect(recordedPayments.rows).toHaveLength(1)
    expect(recordedPayments.rows[0]!.amount).toBe('6.0000')
    const changedPayment = await adminSession.agent.post(`/api/v1/sales/${paymentSale.rows[0]!.id}/payments`)
      .set('X-CSRF-Token', adminSession.csrfToken)
      .send({ amount: '5.0000', method: 'Cash', idempotencyKey: paymentKey })
    expect(changedPayment.status).toBe(409)
    expect(changedPayment.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED')

    const refundKey = randomUUID()
    const refundAttempts = await Promise.all([1, 2].map(() => adminSession.agent.post(`/api/v1/sales/${refundSale.rows[0]!.id}/refunds`)
      .set('X-CSRF-Token', adminSession.csrfToken)
      .send({ itemId: refundSaleItem.rows[0]!.id, quantity: '1.0000', reason: 'Controlled integration test', restock: true, idempotencyKey: refundKey })))
    expect(refundAttempts.map(({ status }) => status).sort()).toEqual([200, 201])
    expect(refundAttempts.filter(({ body }) => body.data?.idempotent).length).toBe(1)
    const alteredRefund = await adminSession.agent.post(`/api/v1/sales/${refundSale.rows[0]!.id}/refunds`)
      .set('X-CSRF-Token', adminSession.csrfToken)
      .send({ itemId: refundSaleItem.rows[0]!.id, quantity: '1.0000', reason: 'Changed request', restock: false, idempotencyKey: refundKey })
    expect(alteredRefund.status).toBe(409)
    expect(alteredRefund.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED')
    const restockedProduct = await pool.query<{ available_stock: string }>(
      'SELECT available_stock FROM products WHERE business_id = $1 AND id = $2',
      [businessA, businessProduct.rows[0]!.id],
    )
    expect(restockedProduct.rows[0]!.available_stock).toBe('1.0000')

    for (const prefix of ['/api/v1', '/api']) {
      const productResult = await adminSession.agent.patch(`${prefix}/products/${foreignProduct.rows[0]!.id}`)
        .set('X-CSRF-Token', adminSession.csrfToken)
        .send({ name: 'Attempted cross-tenant update' })
      expect(productResult.status).toBe(404)

      const paymentResult = await adminSession.agent.post(`${prefix}/sales/${foreignSale.rows[0]!.id}/payments`)
        .set('X-CSRF-Token', adminSession.csrfToken)
        .send({ amount: '1.0000', method: 'Cash', idempotencyKey: randomUUID() })
      expect(paymentResult.status).toBe(404)
    }
    const foreignCustomerResult = await adminSession.agent.get(`/api/v1/customers/${foreignCustomer.rows[0]!.id}`)
    expect(foreignCustomerResult.status).toBe(404)
    const foreignMessages = await adminSession.agent.get(`/api/v1/support/tickets/${foreignTicket.rows[0]!.id}/messages`)
    expect(foreignMessages.status).toBe(404)
    const injectionSearch = await adminSession.agent.get('/api/v1/products').query({ search: "' OR 1=1 --" })
    expect(injectionSearch.status).toBe(200)
    expect(injectionSearch.body.data).toEqual([])

    const platformResult = await adminSession.agent.get('/api/v1/platform/admin/overview')
    expect(platformResult.status).toBe(403)
    const staffResult = await adminSession.agent.get('/api/v1/staff/tickets')
    expect(staffResult.status).toBe(403)
    const csrfBypass = await adminSession.agent.post('/api/v1/team/invitations')
      .set('Origin', 'https://attacker.invalid')
      .set('X-CSRF-Token', adminSession.csrfToken)
      .send({ email: `csrf-${randomUUID()}@test.local`, role: 'Cashier' })
    expect(csrfBypass.status).toBe(403)
    expect(csrfBypass.body.code).toBe('origin_not_allowed')

    const restrictedSession = await login(customEmail)
    const escalation = await restrictedSession.agent.post('/api/v1/team/invitations')
      .set('X-CSRF-Token', restrictedSession.csrfToken)
      .send({ email: `attacker-controlled-${randomUUID()}@test.local`, role: 'Admin' })
    expect(escalation.status).toBe(403)
    expect(escalation.body.error.code).toBe('ROLE_ESCALATION_DENIED')

    const inviteeEmail = `invited-${randomUUID()}@test.local`
    const invitationResponse = await adminSession.agent.post('/api/v1/team/invitations')
      .set('X-CSRF-Token', adminSession.csrfToken)
      .send({ email: inviteeEmail, role: 'Cashier' })
    expect(invitationResponse.status).toBe(201)
    expect(invitationResponse.body.data).not.toHaveProperty('token')
    expect(sentEmails.at(-1)?.to).toBe(inviteeEmail)
    const invitationUrl = /Accept the invitation within 7 days:\s*(\S+)/.exec(sentEmails.at(-1)!.text)?.[1]
    const invitationToken = invitationUrl ? new URL(invitationUrl).searchParams.get('token') : null
    expect(invitationToken).toBeTruthy()
    const storedInvitation = await pool.query<{ token_hash: string; accepted_at: Date | null }>(
      'SELECT token_hash, accepted_at FROM business_invitations WHERE id = $1',
      [invitationResponse.body.data.id],
    )
    expect(storedInvitation.rows[0]!.token_hash).not.toBe(invitationToken)
    expect(storedInvitation.rows[0]!.token_hash).toMatch(/^[a-f0-9]{64}$/)

    const inviteeUser = await createUser(inviteeEmail)
    await createBusiness(`Invitee workspace ${randomUUID()}`, inviteeUser, 'Owner')
    const inviteeSession = await login(inviteeEmail)
    const accepted = await inviteeSession.agent.post('/api/auth/business-invitations/accept')
      .set('X-CSRF-Token', inviteeSession.csrfToken)
      .send({ token: invitationToken })
    expect(accepted.status).toBe(200)
    expect(accepted.body.data.role).toBe('Cashier')
    const replay = await inviteeSession.agent.post('/api/auth/business-invitations/accept')
      .set('X-CSRF-Token', inviteeSession.csrfToken)
      .send({ token: invitationToken })
    expect(replay.status).toBe(410)
    await inviteeSession.agent.post('/api/auth/logout').set('X-CSRF-Token', inviteeSession.csrfToken).send({})

    await pool.query("UPDATE businesses SET account_status = 'suspended' WHERE id = $1", [businessA])
    const bypassAttempt = await adminSession.agent.get('/api/v1/sales?x=/support')
    expect(bypassAttempt.status).toBe(403)
    expect(bypassAttempt.body.error.code).toBe('BUSINESS_SUSPENDED')
    const supportAccess = await adminSession.agent.get('/api/v1/support/tickets')
    expect(supportAccess.status).toBe(200)

    const preservedProduct = await pool.query('SELECT name FROM products WHERE business_id = $1 AND id = $2', [businessB, foreignProduct.rows[0]!.id])
    expect(preservedProduct.rows[0]!.name).toBe('Tenant B product')

    const resetToken = randomUUID() + randomUUID()
    await pool.query(
      `INSERT INTO password_reset_tokens(user_id, token_hash, expires_at)
       VALUES ($1, encode(digest($2, 'sha256'), 'hex'), now() + interval '1 minute')`,
      [adminUser, resetToken],
    )
    const reset = await adminSession.agent.post('/api/auth/reset-password')
      .set('X-CSRF-Token', adminSession.csrfToken)
      .send({ token: resetToken, password: 'NewTestPassword2026!', confirmPassword: 'NewTestPassword2026!' })
    expect(reset.status).toBe(200)
    const resetReplay = await adminSession.agent.post('/api/auth/reset-password')
      .set('X-CSRF-Token', adminSession.csrfToken)
      .send({ token: resetToken, password: 'AnotherPassword2026!', confirmPassword: 'AnotherPassword2026!' })
    expect(resetReplay.status).toBe(400)
    expect((await adminSession.agent.get('/api/auth/me')).status).toBe(401)
    const newPasswordSession = request.agent(app)
    const newPasswordCsrf = await newPasswordSession.get('/api/auth/csrf')
    const oldPasswordLogin = await newPasswordSession.post('/api/auth/login')
      .set('X-CSRF-Token', newPasswordCsrf.body.csrfToken)
      .send({ email: adminEmail, password: 'TestPassword2026!', rememberMe: false })
    expect(oldPasswordLogin.status).toBe(401)
    const validNewPasswordLogin = await newPasswordSession.post('/api/auth/login')
      .set('X-CSRF-Token', newPasswordCsrf.body.csrfToken)
      .send({ email: adminEmail, password: 'NewTestPassword2026!', rememberMe: false })
    expect(validNewPasswordLogin.status).toBe(200)
    const wrongPassword = await request(app).post('/api/auth/login')
      .set('X-CSRF-Token', adminSession.csrfToken)
      .set('Cookie', `smeflow_csrf=${encodeURIComponent(adminSession.csrfToken)}`)
      .send({ email: adminEmail, password: 'WrongPassword2026!', rememberMe: false })
    const unknownUser = await request(app).post('/api/auth/login')
      .set('X-CSRF-Token', adminSession.csrfToken)
      .set('Cookie', `smeflow_csrf=${encodeURIComponent(adminSession.csrfToken)}`)
      .send({ email: `missing-${randomUUID()}@test.local`, password: 'WrongPassword2026!', rememberMe: false })
    expect(unknownUser.body).toEqual(wrongPassword.body)
    await pool.query("UPDATE businesses SET account_status = 'active' WHERE id = $1", [businessA])
    expect((await adminSession.agent.post('/api/auth/logout').set('X-CSRF-Token', adminSession.csrfToken).send({})).status).toBe(204)

  }, 30_000)
})
