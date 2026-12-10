import pg from 'pg'
import { loadConfig } from '../config.js'

const config = loadConfig()

export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ...(config.NODE_ENV === 'production' ? { ssl: { rejectUnauthorized: true } } : {}),
})

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error.', error)
})
