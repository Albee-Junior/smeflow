import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { pool } from './pool.js'

async function migrate() {
  const migrationPath = fileURLToPath(new URL('./migrations/001_auth.sql', import.meta.url))
  const migration = await readFile(migrationPath, 'utf8')
  await pool.query(migration)
  const corePath = fileURLToPath(new URL('./migrations/002_business_core.sql', import.meta.url))
  await pool.query(await readFile(corePath, 'utf8'))
  const featuresPath = fileURLToPath(new URL('./migrations/003_business_features.sql', import.meta.url))
  await pool.query(await readFile(featuresPath, 'utf8'))
  console.info('Database migrations 001_auth.sql, 002_business_core.sql, and 003_business_features.sql applied.')
}

migrate()
  .catch((error: unknown) => {
    console.error('Database migration failed.', error)
    process.exitCode = 1
  })
  .finally(() => pool.end())
