# SMEFlow

SMEFlow is a React + TypeScript business management frontend with an Express + TypeScript API and PostgreSQL-backed authentication.

## Local development

Requirements: Node.js 20+, npm, Docker Desktop (or a local PostgreSQL 13+ server).

1. Start PostgreSQL: `docker compose up -d postgres` (development host port is `55432`)
2. Copy `backend/.env.example` to `backend/.env`. Replace `SESSION_SECRET` and `CSRF_SECRET` with different, random secrets, each at least 32 characters.
3. In `backend/`: `npm install`, `npm run db:migrate`, `npm run dev`
4. In `frontend/`: `npm install`, `npm run dev`

The Vite dev server proxies `/api` to `http://localhost:4000`. Registration creates an unverified account. In development the email service prepares messages in memory and prints an opaque email ID to the API log. Inspect a message by requesting `http://localhost:4000/api/auth/dev/emails/<id>`. This endpoint and raw verification/reset links are only available outside production and are lost when the API restarts.

## Platform Owner bootstrap

Platform access is separate from business membership roles. Apply migrations with `npm run db:migrate` from `backend/`, then provision the first Platform Owner only after creating and verifying that account through the normal authentication flow. Run `npm run platform:bootstrap -- verified-account@example.com` with `PLATFORM_BOOTSTRAP_SECRET` set in the deployment environment to a high-entropy secret of at least 32 bytes. The CLI verifies the active account and verified email, serializes bootstrap attempts, and refuses to proceed if an owner already exists. The operation is written to the platform audit log. Remove the bootstrap secret from the environment immediately after use. Public registration cannot create platform staff or assign platform roles.

## Production setup

Set `NODE_ENV=production`, `PORT`, `FRONTEND_ORIGIN`, `DATABASE_URL`, `SESSION_SECRET`, `CSRF_SECRET`, `APP_BASE_URL`, `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, and `SMTP_PASSWORD`. Production mode requires HTTPS app/frontend URLs and SMTP configuration. Use independently generated secret values, managed PostgreSQL with TLS, a configured email provider, and a reverse proxy that routes `/api` to the API. Apply database changes from `backend/` with `npm run db:migrate`.

Build the API with `npm run build` in `backend/` and run it with `npm start`. Build the frontend with `npm run build` in `frontend/` and serve `frontend/dist` behind the HTTPS reverse proxy. Point the frontend to a same-origin API using `VITE_API_BASE_URL=/api`.

## Tests

Run API unit/security tests with `npm test` and compile the API with `npm run build` from `backend/`. Build and lint the frontend with `npm run build` and `npm run lint` from `frontend/`. The GitHub Actions workflow starts a disposable PostgreSQL service, applies migrations and runs the database-backed authorization regression tests alongside the backend suite. To run those tests locally, set `SMEFLOW_TEST_DATABASE_URL` and `DATABASE_URL` to a dedicated disposable test database with a name containing `security_test`, configure the other backend environment values, and run migrations first. Never point test cleanup at a shared or production database. No dedicated frontend test suite is configured yet.

## Current implementation and limitations

The API currently provides PostgreSQL-backed authentication and business routers for products, customers, suppliers, expenses, sales, invoices, dashboard, reports, team, settings, notifications, support, subscriptions and business context. Platform-admin and staff API areas are separate from business membership. The frontend still contains local/demo state in several business modules; available API routes do not mean every screen is connected to persistence. Do not treat this repository as production-ready until the remaining integration, tenant-isolation, financial, authorization and operational work is completed and verified.

Login sessions use opaque HTTP-only cookies stored in PostgreSQL. The frontend does not persist authentication tokens in local storage. Email verification is required before login. Password reset invalidates server sessions. Business routes check active membership and centralized route permissions. Business invitations store a token hash and require a verified account with a matching email. Sensitive financial amounts are stored as PostgreSQL `NUMERIC(16,4)`; the sales, invoice and expense workflows use fixed-scale arithmetic for core totals and payments.

## Engineering documentation

- [API surface, authentication and authorization](docs/API.md)
- [Database schema and migration workflow](docs/DATABASE.md)
- [Adding and extending features](docs/FEATURES.md)

The documentation describes the current code, not a guarantee that every listed router is fully integrated with the frontend. Update it alongside future migrations and API behavior changes.
