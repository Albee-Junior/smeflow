import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, { type NextFunction, type Request, type Response } from 'express'
import session from 'express-session'
import helmet from 'helmet'
import connectPgSimple from 'connect-pg-simple'
import type { Pool } from 'pg'
import { createAuthRouter } from './auth/router.js'
import type { AppConfig } from './config.js'
import type { EmailService } from './email/emailService.js'
import { csrfProtection, issueCsrfToken, setCsrfCookie } from './security/csrf.js'
import { requireBusiness } from './middleware/tenant.js'
import { requireBusinessRoutePermission } from './middleware/businessRoutePermission.js'
import { createBusinessRouter } from './modules/business/router.js'
import { createProductRouter } from './modules/products/router.js'
import { createCustomersRouter } from './modules/customers/router.js'
import { createSuppliersRouter } from './modules/suppliers/router.js'
import { createExpensesRouter } from './modules/expenses/router.js'
import { createSalesRouter } from './modules/sales/router.js'
import { createInvoicesRouter } from './modules/invoices/router.js'
import { createDashboardRouter } from './modules/dashboard/router.js'
import { createReportsRouter } from './modules/reports/router.js'
import { createTeamRouter } from './modules/team/router.js'
import { createSettingsRouter } from './modules/settings/router.js'
import { createNotificationsRouter } from './modules/notifications/router.js'
import { createSupportRouter } from './modules/support/router.js'
import { createSubscriptionsRouter } from './modules/subscriptions/router.js'
import { createPlatformRouter } from './modules/platform/router.js'
import { createStaffRouter } from './modules/staff/router.js'

export function createApp(config: AppConfig, pool: Pool, email: EmailService) {
  const app = express()
  const PgSessionStore = connectPgSimple(session)

  if (config.NODE_ENV === 'production') app.set('trust proxy', 1)
  app.disable('x-powered-by')
  app.use(helmet())
  app.use(cors({
    origin: config.FRONTEND_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Idempotency-Key'],
  }))
  app.use(express.json({ limit: '32kb' }))
  app.use(cookieParser())
  app.use(session({
    name: 'smeflow.sid',
    secret: config.SESSION_SECRET,
    store: new PgSessionStore({
      pool,
      tableName: 'sessions',
      createTableIfMissing: false,
      pruneSessionInterval: 15 * 60,
    }),
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      secure: config.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 24 * 60 * 60 * 1000,
    },
  }))
  app.use('/api', csrfProtection(config))

  app.get('/api/auth/csrf', (_request, response) => {
    const token = issueCsrfToken(config.CSRF_SECRET)
    setCsrfCookie(response, token, config)
    response.json({ csrfToken: token })
  })

  app.use('/api/auth', createAuthRouter(pool, email, config))
  app.use('/api/platform/admin', createPlatformRouter(pool))
  app.use('/api/v1/platform/admin', createPlatformRouter(pool))
  app.use('/api/v1/staff', createStaffRouter(pool))

  app.get(['/api/business/context', '/api/v1/business/context'], async (request, response, next) => {
    const auth = request.session.auth
    if (!auth) {
      response.status(401).json({ error: 'Sign in to continue.', code: 'unauthenticated' })
      return
    }
    try {
      const membership = await pool.query<{ id: string; name: string; business_type: string; role: string }>(
        `SELECT b.id, b.name, b.business_type, bm.role
         FROM businesses b JOIN business_members bm ON bm.business_id = b.id
         WHERE b.id = $1 AND bm.user_id = $2`,
        [auth.activeBusinessId, auth.userId],
      )
      const business = membership.rows[0]
      if (!business) {
        response.status(404).json({ error: 'Business not found.', code: 'business_not_found' })
        return
      }
      response.json({ business: { id: business.id, name: business.name, businessType: business.business_type, role: business.role } })
    } catch (error) {
      next(error)
    }
  })

  const tenant = requireBusiness(pool)
  const featureRouters = [
    ['/customers', 'customers', createCustomersRouter(pool)],
    ['/suppliers', 'suppliers', createSuppliersRouter(pool)],
    ['/expenses', 'expenses', createExpensesRouter(pool)],
    ['/sales', 'sales', createSalesRouter(pool)],
    ['/invoices', 'invoices', createInvoicesRouter(pool)],
    ['/dashboard', 'dashboard', createDashboardRouter(pool)],
    ['/reports', 'reports', createReportsRouter(pool)],
    ['/team', 'team', createTeamRouter(pool, email, config.APP_BASE_URL)],
    ['/settings', 'settings', createSettingsRouter(pool)],
    ['/notifications', 'notifications', createNotificationsRouter(pool)],
    ['/support', 'support', createSupportRouter(pool)],
    ['/subscriptions', 'subscriptions', createSubscriptionsRouter(pool)],
    ['/products', 'products', createProductRouter(pool)],
    ['/business', 'business', createBusinessRouter(pool)],
  ] as const
  for (const [path, permissionModule, router] of featureRouters) {
    const permission = requireBusinessRoutePermission(pool, permissionModule)
    app.use(`/api/v1${path}`, tenant, permission, router)
    app.use(`/api${path}`, tenant, permission, router)
  }

  app.get('/api/health', (_request, response) => response.json({ status: 'ok' }))

  app.use((_request, response) => response.status(404).json({ error: 'Not found.', code: 'not_found' }))
  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    console.error('Unhandled API request error.', error)
    response.status(500).json({ error: 'Something went wrong. Please try again.', code: 'internal_error' })
  })

  return app
}
