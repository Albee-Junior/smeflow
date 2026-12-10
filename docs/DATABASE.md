# Database and migrations

## Runtime

PostgreSQL is the source of truth for authentication, sessions, businesses and the business/platform records represented in the schema. PostgreSQL `NUMERIC` is used for financial values and stock quantities; business monetary totals use `NUMERIC(16,4)`. Preserve decimal strings at API boundaries and do not replace these columns with floating-point types.

## Migration history

SQL migrations live in `backend/src/db/migrations/` and are applied in ascending version order by `backend/src/db/migrate.ts`:

| Version | Purpose |
|---|---|
| `001_auth` | Users, authentication and session foundations |
| `002_business_core` | Businesses, members, products, stock, sales, payments and core records |
| `003_business_features` | Additional business modules, plans and support infrastructure |
| `004_platform_access` | Platform authorization, staff and administrative foundations |
| `005_business_permissions` | Canonical business permissions, role grants and invitation delivery state |
| `006_financial_idempotency` | Payment idempotency keys |
| `007_stock_movement_date` | Business-entered stock movement date |
| `008_idempotency_payload_hash` | Bind idempotency keys to the normalized operation payload |

The runner records successful versions in `schema_migrations`, applies each new SQL migration in a transaction, and can adopt known pre-ledger installations when its legacy sentinel is present. Review the migration SQL and the target database before running migrations. Do not manually delete migration records, drop schemas, or reset shared/production data.

Run migrations from `backend/`:

```powershell
npm run db:migrate
```

For integration tests, create a dedicated disposable PostgreSQL database and explicitly point the test configuration to it. Never use cleanup scripts against a shared or production database.

## Data integrity guidance

- Every business query must include the resolved `business_id`; IDs received from the client are not proof of tenant ownership.
- Validate related records (customer, supplier, category, product, invoice) against the active business before writing.
- Keep multi-record financial and stock operations in a transaction, lock rows when checking balances or stock, and record the corresponding movement/audit event in that transaction.
- Use `NUMERIC` in SQL and fixed-scale integer/decimal arithmetic in TypeScript. Never calculate authoritative totals with JavaScript `Number`.
- Use idempotency keys for retryable financial operations. The same key must not be silently accepted for a different resource.
- Schema changes must be additive where possible and must preserve existing records.

## Seed data

`npm run db:seed` runs the backend seed command. Inspect its implementation and environment target before use; development/demo sample data must remain clearly distinguishable from real business records.
