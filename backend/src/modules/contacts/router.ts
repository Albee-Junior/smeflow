import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { fail, getBusinessId } from '../shared.js'

const customerInput = z.object({
  name: z.string().trim().min(1).max(160),
  customerType: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(80).nullable().optional(),
  email: z.string().trim().email().max(254).nullable().optional(),
  address: z.string().trim().max(2000).nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
  status: z.enum(['Active', 'Archived']).optional(),
})
const supplierInput = z.object({
  name: z.string().trim().min(1).max(160),
  contactPerson: z.string().trim().max(160).nullable().optional(),
  phone: z.string().trim().max(80).nullable().optional(),
  email: z.string().trim().email().max(254).nullable().optional(),
  address: z.string().trim().max(2000).nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
  status: z.enum(['Active', 'Archived']).optional(),
})

type ContactConfig = {
  table: 'customers' | 'suppliers'
  schema: typeof customerInput | typeof supplierInput
  columns: Record<string, string>
  fields: string
}

function createContactRouter(pool: Pool, config: ContactConfig) {
  const router = Router()
  router.get('/', async (request, response, next) => {
    const businessId = getBusinessId(response)
    const search = typeof request.query.search === 'string' ? request.query.search.trim() : ''
    try {
      const result = await pool.query(
        `SELECT ${config.fields} FROM ${config.table}
         WHERE business_id = $1 AND ($2 = '' OR name ILIKE '%' || $2 || '%')
         ORDER BY name`,
        [businessId, search],
      )
      response.json({ success: true, data: result.rows, meta: { total: result.rowCount } })
    } catch (error) { next(error) }
  })

  router.post('/', async (request, response, next) => {
    const parsed = config.schema.safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid contact.', parsed.error.flatten()); return }
    const values: unknown[] = [getBusinessId(response)]
    const columns = ['business_id']
    const placeholders = ['$1']
    for (const [key, column] of Object.entries(config.columns)) {
      const value = (parsed.data as Record<string, unknown>)[key]
      if (value !== undefined) {
        columns.push(column); values.push(value); placeholders.push(`$${values.length}`)
      }
    }
    try {
      const result = await pool.query(
        `INSERT INTO ${config.table}(${columns.join(',')}) VALUES (${placeholders.join(',')}) RETURNING ${config.fields}`,
        values,
      )
      response.status(201).json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })

  router.get('/:id', async (request, response, next) => {
    try {
      const result = await pool.query(
        `SELECT ${config.fields} FROM ${config.table} WHERE business_id = $1 AND id = $2`,
        [getBusinessId(response), request.params.id],
      )
      if (!result.rowCount) { fail(response, 404, 'CONTACT_NOT_FOUND', 'Contact not found.'); return }
      response.json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })

  router.patch('/:id', async (request, response, next) => {
    const parsed = config.schema.partial().safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Invalid contact.', parsed.error.flatten()); return }
    const values: unknown[] = [getBusinessId(response), request.params.id]
    const changes: string[] = []
    for (const [key, column] of Object.entries(config.columns)) {
      const value = (parsed.data as Record<string, unknown>)[key]
      if (value !== undefined) { values.push(value); changes.push(`${column} = $${values.length}`) }
    }
    if (!changes.length) { fail(response, 400, 'NO_CHANGES', 'Provide at least one field to update.'); return }
    changes.push('updated_at = now()')
    try {
      const result = await pool.query(
        `UPDATE ${config.table} SET ${changes.join(', ')} WHERE business_id = $1 AND id = $2 RETURNING ${config.fields}`,
        values,
      )
      if (!result.rowCount) { fail(response, 404, 'CONTACT_NOT_FOUND', 'Contact not found.'); return }
      response.json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })
  return router
}

export function createCustomerRouter(pool: Pool) {
  return createContactRouter(pool, {
    table: 'customers', schema: customerInput,
    columns: { name: 'name', customerType: 'customer_type', phone: 'phone', email: 'email', address: 'address', notes: 'notes', status: 'status' },
    fields: `id, name, customer_type AS "customerType", phone, email, address, notes, status, created_at AS "createdAt", updated_at AS "updatedAt"`,
  })
}

export function createSupplierRouter(pool: Pool) {
  return createContactRouter(pool, {
    table: 'suppliers', schema: supplierInput,
    columns: { name: 'name', contactPerson: 'contact_person', phone: 'phone', email: 'email', address: 'address', notes: 'notes', status: 'status' },
    fields: `id, name, contact_person AS "contactPerson", phone, email, address, notes, status, created_at AS "createdAt", updated_at AS "updatedAt"`,
  })
}
