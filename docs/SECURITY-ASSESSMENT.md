# SMEFlow security assessment

Assessment date: 2026-12-10

## Scope and limits

Assessment covered repository-level review plus HTTP tests against a local Express application connected only to the explicitly created disposable PostgreSQL database `smeflow_security_test_20261210b`. Test users and businesses were generated solely for this suite. It did not contact the public GitHub repository, external services, production, or customer data.

The assessment is a bounded development verification, not a penetration-test certification or proof of application security.

## Findings and remediation

| Finding | Severity | Fixed | Retested | Remaining risk |
|---|---|---:|---:|---|
| An inviter with only `team.invite` could select a higher-privilege role during invitation. | High | Yes | Yes | Existing invitation workflows and custom-role grant ceilings need wider role-matrix tests. |
| A suspended business could bypass the suspension check by putting `/support` in another endpoint's query string. | Medium | Yes | Yes | Only the intended support path prefix is exempt; suspended-account UX still needs broader review. |
| Reusing a financial idempotency key with a changed payload could be mistaken for an identical retry; concurrent duplicate refunds could return a conflict after the first commit. | Medium | Yes | Yes | Old records have no payload hash; retries created before migration 008 cannot be compared against their original request. |
| Invitation acceptance could fail with a database UUID/text comparison error after a valid token was supplied. | Low (reliability) | Yes | Yes | This was a verified server error, not evidence of unauthorized membership creation. |

No unresolved vulnerability was confirmed by this bounded test run. This must not be interpreted as zero vulnerabilities in the application.

## Attack surface inventory

| Surface | Routes / controls | Current assessment |
|---|---|---|
| Public application | Landing, help, privacy, terms and pricing pages | UI-reviewed only; no browser test suite configured. |
| Authentication | `/api/auth`: registration, login, logout, session lookup, business activation, verification, reset, invitation acceptance and development email preview | CSRF/session, reset-token replay, session invalidation and user-enumeration response parity were tested. Login rate-limit thresholds were not stress-tested. |
| Business APIs | `/api/*` and `/api/v1/*` feature routes, tenant middleware then permission middleware | Tested selected cross-tenant IDs, permission denial, alias behavior and suspended-business bypass. Not every resource/verb was exercised. |
| Platform administration | `/api/v1/platform/admin/*` plus `/api/platform/admin/*` alias | Business account was denied access to the platform overview. Full permission/role matrix and administrative mutations were not tested. |
| Internal staff | `/api/v1/staff/*` | Ordinary business account was denied access. Staff role matrix, workload boundaries and privilege changes were not exhaustively tested. |
| Files | A database `files` table exists, but no upload/download router was found in the inspected route declarations. | Upload and download attacks were not applicable to a routed file feature in this worktree. Recheck if routes are added. |
| Search | Contact list search and product query filtering; no complete global search route was found. | Harmless SQL injection payload was tested against product search; broad search behavior remains incomplete. |
| Database | PostgreSQL accessed through `pg`; module routers contain parameterized SQL with a few dynamic table/column identifiers constrained by internal constants. | Disposable database migrations and selected tenant-scoped queries were exercised. Schema-wide composite tenant constraints are not complete. |
| External services | SMTP/Nodemailer in production; in-memory email preview in development; no payment provider integration found. | SMTP was not configured or contacted. No payment processing attack was applicable. |

## Security tests executed

- Cross-business product updates, customer lookup, sale payment and support-message lookup using tenant A credentials against tenant B IDs: denied with not-found responses; API aliases were checked for product and payment requests.
- Restricted custom-role invitation attempting to grant `Admin`: denied with `ROLE_ESCALATION_DENIED`.
- Normal invitation send, token-hash persistence, matching-email acceptance and token replay: accepted once; raw token omitted from API result; replay denied.
- Unauthorized business access to platform-admin and staff routes: denied.
- Suspended business access via `/sales?x=/support`: denied; intended support route remained accessible.
- Missing/invalid cross-origin CSRF attempt: denied. The existing app test also verifies missing CSRF tokens are rejected.
- Password reset, reset-token replay and invalidation of the old session: verified. A new password authenticated successfully; the old password did not.
- Unknown-user and incorrect-password response bodies: compared and equal.
- Harmless SQL injection search string: treated as search data and returned no records.
- Concurrent duplicate sale payments: one payment row was written; the identical retry received an idempotent response. Reusing the key with a changed amount was denied.
- Concurrent duplicate refunds: one stock restock and refund were recorded; identical retry was idempotent. Reusing the key with a changed payload was denied. Migration 008 persists a hash of the normalized request payload for new idempotent operations.
- Fresh migration application through migration 008: passed. Migration re-run and pricing preservation should be included in deployment rehearsal.

## Tooling actually executed

- Backend TypeScript build and Vitest suite.
- PostgreSQL 17 in a local Docker container using disposable databases.
- `npm audit` in backend and frontend: zero reported vulnerabilities for each lockfile at assessment time.
- A read-only specialized security review of current repository code.

Semgrep, OWASP ZAP, Gitleaks and browser-driven security testing were not available/executed in this environment. No frontend test suite exists yet.

## Verification commands

Backend build and all backend tests, including integration tests, passed locally when `SMEFLOW_TEST_DATABASE_URL` pointed to the disposable test database. Frontend build and lint passed in the same work period; they do not establish that the business pages use live APIs. See the task delivery report for exact current-run results.

## Remaining risks and untested areas

- Full frontend-to-API integration remains incomplete; several business pages still use in-memory or local sample records.
- No complete frontend test suite or browser security test was run.
- Not every business endpoint, API alias, tenant ID, nested relationship or role/permission combination was tested.
- Subscription-entitlement enforcement, customer/supplier lifecycle, financial reports, business settings, notifications, and platform plan/staff/user management need dedicated security and integration tests.
- No load, denial-of-service, SMTP, production TLS, deployed CORS, or reverse-proxy tests were performed.
- Database composite foreign keys or equivalent cross-tenant constraints are incomplete. API validation remains important and should not be treated as a substitute for schema-level relationship protections.
- Existing payments predate payload-hash storage; idempotency hashes are available for newly accepted operations after migration 008.
- A passing build or limited adversarial suite is not evidence that SMEFlow is secure or production-ready.
