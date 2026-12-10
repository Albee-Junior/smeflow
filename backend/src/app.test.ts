import { describe, expect, it } from 'vitest'
import request from 'supertest'
import type { Pool } from 'pg'
import { createApp } from './app.js'
import { loadConfig } from './config.js'
import type { EmailService } from './email/emailService.js'

const config = loadConfig({
  NODE_ENV: 'test',
  PORT: '4000',
  FRONTEND_ORIGIN: 'http://localhost:5173',
  DATABASE_URL: 'postgres://unused:unused@localhost:5432/unused',
  SESSION_SECRET: 'session-secret-for-tests-longer-than-32-characters',
  CSRF_SECRET: 'csrf-secret-for-tests-longer-than-32-characters',
  APP_BASE_URL: 'http://localhost:5173',
  EMAIL_FROM: 'SMEFlow <no-reply@example.test>',
  SMTP_PORT: '587',
  SMTP_SECURE: 'false',
})
const unusedPool = {} as Pool
const emailService: EmailService = { async send() {} }

describe('API security basics', () => {
  const app = createApp(config, unusedPool, emailService)

  it('serves a health endpoint without a database session', async () => {
    const response = await request(app).get('/api/health')
    expect(response.status).toBe(200)
    expect(response.body.status).toBe('ok')
  })

  it('issues a signed double-submit CSRF cookie and token', async () => {
    const response = await request(app).get('/api/auth/csrf')
    expect(response.status).toBe(200)
    expect(response.body.csrfToken).toMatch(/^[A-Za-z0-9_-]+\.[a-f0-9]{64}$/)
    expect(response.headers['set-cookie']).toEqual(expect.arrayContaining([
      expect.stringContaining('smeflow_csrf='),
    ]))
  })

  it('rejects state-changing requests without a CSRF token before reaching handlers', async () => {
    const response = await request(app).post('/api/auth/logout').send({})
    expect(response.status).toBe(403)
    expect(response.body.code).toBe('csrf_invalid')
  })

  it.each(['/api/v1/customers', '/api/sales'])('protects business APIs at %s', async (path) => {
    const response = await request(app).get(path)
    expect(response.status).toBe(401)
    expect(response.body.error.code).toBe('UNAUTHENTICATED')
  })
})
