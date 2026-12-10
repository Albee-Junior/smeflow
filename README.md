# SMEFlow

SMEFlow is a React + TypeScript business management frontend with an Express + TypeScript API and PostgreSQL-backed authentication.

## Local development

Requirements: Node.js 20+, npm, Docker Desktop (or a local PostgreSQL 13+ server).

1. Start PostgreSQL: `docker compose up -d postgres` (development host port is `55432`)
2. Copy `backend/.env.example` to `backend/.env`. Replace `SESSION_SECRET` and `CSRF_SECRET` with different, random secrets, each at least 32 characters.
3. In `backend/`: `npm install`, `npm run db:migrate`, `npm run dev`
4. In `frontend/`: `npm install`, `npm run dev`

The Vite dev server proxies `/api` to `http://localhost:4000`. Registration creates an unverified account. In development the email service prepares messages in memory and prints an opaque email ID to the API log. Inspect a message by requesting `http://localhost:4000/api/auth/dev/emails/<id>`. This endpoint and raw verification/reset links are only available outside production and are lost when the API restarts.

## Production setup

Set `NODE_ENV=production`, `PORT`, `FRONTEND_ORIGIN`, `DATABASE_URL`, `SESSION_SECRET`, `CSRF_SECRET`, `APP_BASE_URL`, `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, and `SMTP_PASSWORD`. Production mode requires HTTPS app/frontend URLs and SMTP configuration. Use independently generated secret values, managed PostgreSQL with TLS, a configured email provider, and a reverse proxy that routes `/api` to the API. Apply database changes from `backend/` with `npm run db:migrate`.

Build the API with `npm run build` in `backend/` and run it with `npm start`. Build the frontend with `npm run build` in `frontend/` and serve `frontend/dist` behind the HTTPS reverse proxy. Point the frontend to a same-origin API using `VITE_API_BASE_URL=/api`.

## Tests

Run API unit/security tests with `npm test` and compile the API with `npm run build` from `backend/`. API endpoint integration testing against PostgreSQL should use a dedicated disposable test database; never point test cleanup at a shared or production database.

## Authentication boundaries

Login sessions use opaque HTTP-only cookies stored in PostgreSQL. The frontend does not persist authentication tokens in local storage. Email verification is required before login. Password reset invalidates server sessions. The API checks business membership before changing or reading the active business context. Existing business module records are still frontend mock data and are not yet persisted by this API.
