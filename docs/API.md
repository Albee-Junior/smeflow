# API reference and access model

## Base paths

The Express application exposes business feature routers under both `/api` and `/api/v1`. The frontend should prefer `/api/v1`. Authentication routes use `/api/auth`; platform administration uses `/api/v1/platform/admin` (and the legacy `/api/platform/admin` alias); internal staff routes use `/api/v1/staff`.

The feature router prefixes are:

| Prefix | Area |
|---|---|
| `/business` | Business profile and context operations |
| `/products` | Products, categories and stock adjustments |
| `/customers` | Customers |
| `/suppliers` | Suppliers |
| `/expenses` | Expenses and expense payments |
| `/sales` | Sales, payments and refunds |
| `/invoices` | Invoices and invoice payments |
| `/dashboard` | Business dashboard data |
| `/reports` | Business reports and exports |
| `/team` | Business members, roles and invitations |
| `/settings` | Business preferences |
| `/notifications` | Business notifications |
| `/support` | Business support tickets |
| `/subscriptions` | Business subscription and plans |

Use the route declarations in `backend/src/app.ts` and each module router as the source of truth for individual operations. Endpoint behavior and coverage are still evolving.

## Authentication and request security

- Sessions are server-side PostgreSQL sessions represented by an HTTP-only `smeflow.sid` cookie.
- Obtain a CSRF token from `GET /api/auth/csrf`; send it in `X-CSRF-Token` for state-changing requests.
- Authentication endpoints include registration, login, logout, current-user lookup, business activation, email verification, password reset and invitation acceptance.
- Registration does not accept a business or platform role.
- Development email previews are only available outside production.
- The API returns generic internal-error responses to clients; server logs contain diagnostic errors.

## Business authorization

Business feature routes first resolve the session's active business membership, then apply `requireBusinessRoutePermission`. Permission codes are selected by module, HTTP method and sensitive route patterns. The default role grants are seeded in migration `005_business_permissions.sql`. Role membership and custom role assignments are stored server-side; frontend state is not authorization.

Key sensitive mappings include stock adjustments (`inventory.write`), refunds (`sales.refund`), invoice collections (`invoices.payments`), invitation creation/resend (`team.invite`) and report export (`reports.export`). Keep the central mapping synchronized with every new route. A module permission must fail closed when no mapping exists.

## Response conventions

Many business routes use `{ success, data, meta? }` on success and a structured `{ success: false, error: { code, message, details } }` for validation or business-rule failures. Authentication and older routes may use `{ error, code }`; inspect the specific handler rather than assuming a single envelope. PostgreSQL numeric columns are returned as decimal strings by `pg`, so client code should not assume monetary values are JavaScript numbers.

Common business errors include validation failures, permission denial, missing resources, duplicate identifiers, insufficient stock, payment exceeding the remaining balance, idempotency-key reuse and email delivery failure. Retry only transient failures; do not retry a non-idempotent operation without reusing the same client-generated `Idempotency-Key`.

## Current integration status

API router existence is not proof of end-to-end UI integration. Several frontend business pages still use local/demo records and need React Query services, loading/error/empty states, mutation invalidation and recoverable form errors before those workflows are considered persisted.
