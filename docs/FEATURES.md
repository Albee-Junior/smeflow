# Extending SMEFlow

Use this guide when adding a business, platform or staff feature. Follow existing patterns and update the API, schema, UI, tests and docs as one change.

## Business feature checklist

1. Define the request/response types and validation schema. Keep financial fields as validated decimal strings.
2. Add or extend the router under `backend/src/modules/<feature>/`. Scope every query to the active business and verify all related IDs belong to it.
3. Add a permission code or reuse an existing one. Seed default-role grants with an additive migration and update `backend/src/middleware/businessRoutePermission.ts` for each protected operation. Add allow/deny tests.
4. Put multi-row writes in a PostgreSQL transaction. Use row locks for stock, balances or status transitions; persist audit/movement records with the state change.
5. Add a migration for schema changes. Keep it safe for existing deployments and do not silently rewrite or delete business data.
6. Add an organized frontend API service and React Query hooks. Invalidate affected queries after successful mutations; retain form state on recoverable errors and show server errors accurately.
7. Implement explicit loading, empty, retry and error states. Do not use local mock state as a production fallback or display success before the API succeeds.
8. Add focused backend and frontend tests, run the relevant build/lint/test commands, and update [API.md](./API.md), [DATABASE.md](./DATABASE.md) and this guide when behavior changes.

## Platform and staff boundaries

Platform roles are separate from business roles. Never infer platform access from business ownership or staff status. Keep support access narrow, task-specific and auditable; do not expose customer financial records to staff by default. Platform audit history must remain append-only to ordinary administrators.

## Verification commands

From `backend/`: `npm run build` and `npm test`.

From `frontend/`: `npm run build` and `npm run lint`.

Database integration tests require a dedicated disposable PostgreSQL test database. Record configuration-dependent skips or failures honestly; a successful compile alone does not establish production readiness.
