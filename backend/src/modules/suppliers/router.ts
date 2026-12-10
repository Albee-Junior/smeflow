import type { Pool } from 'pg'
import { createSupplierRouter } from '../contacts/router.js'

export function createSuppliersRouter(pool: Pool) {
  return createSupplierRouter(pool)
}
