import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { pool } from './pool.js'

async function migrate() {
  const migrations = [
    { version: '001_auth', sentinel: 'users', file: './migrations/001_auth.sql' },
    { version: '002_business_core', sentinel: 'products', file: './migrations/002_business_core.sql' },
    { version: '003_business_features', sentinel: 'support_tickets', file: './migrations/003_business_features.sql' },
    { version: '004_platform_access', sentinel: 'platform_permissions', file: './migrations/004_platform_access.sql' },
    { version: '005_business_permissions', sentinel: null, file: './migrations/005_business_permissions.sql' },
    { version: '006_financial_idempotency', sentinel: null, file: './migrations/006_financial_idempotency.sql' },
    { version: '007_stock_movement_date', sentinel: null, file: './migrations/007_stock_movement_date.sql' },
    { version: '008_idempotency_payload_hash', sentinel: null, file: './migrations/008_idempotency_payload_hash.sql' },
  ] as const

  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`)

  for (const migration of migrations) {
    const recorded = await pool.query('SELECT 1 FROM schema_migrations WHERE version = $1', [migration.version])
    if (recorded.rowCount) continue

    if (migration.sentinel) {
      const existing = await pool.query<{ relation: string | null }>(
        'SELECT to_regclass($1)::text AS relation',
        [`public.${migration.sentinel}`],
      )
      if (existing.rows[0]?.relation) {
        await pool.query('INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT DO NOTHING', [migration.version])
        console.info(`Adopted existing migration ${migration.version}.`)
        continue
      }
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const migrationPath = fileURLToPath(new URL(migration.file, import.meta.url))
      await client.query(await readFile(migrationPath, 'utf8'))
      await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [migration.version])
      await client.query('COMMIT')
      console.info(`Applied migration ${migration.version}.`)
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }
}

migrate()
  .catch((error: unknown) => {
    console.error('Database migration failed.', error)
    process.exitCode = 1
  })
  .finally(() => pool.end())
