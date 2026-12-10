import type { Pool } from 'pg'
import { createCustomerRouter } from '../contacts/router.js'

export function createCustomersRouter(pool: Pool) {
  return createCustomerRouter(pool)
}
