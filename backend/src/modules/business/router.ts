import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'

export function createBusinessRouter(pool: Pool) {
  const router = Router()

  router.get('/categories', async (_request, response, next) => {
    try {
      const result = await pool.query(
        `SELECT id, name, archived, created_at AS "createdAt", updated_at AS "updatedAt"
         FROM product_categories WHERE business_id = $1 ORDER BY name`,
        [response.locals.businessId],
      )
      response.json({ success: true, data: result.rows, meta: {} })
    } catch (error) { next(error) }
  })

  const categorySchema = z.object({ name: z.string().trim().min(1).max(100), archived: z.boolean().optional() })
  router.post('/categories', async (request, response, next) => {
    const parsed = categorySchema.safeParse(request.body)
    if (!parsed.success) {
      response.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid category.', details: parsed.error.flatten() } })
      return
    }
    try {
      const result = await pool.query(
        `INSERT INTO product_categories(business_id, name) VALUES ($1, $2)
         RETURNING id, name, archived, created_at AS "createdAt", updated_at AS "updatedAt"`,
        [response.locals.businessId, parsed.data.name],
      )
      response.status(201).json({ success: true, data: result.rows[0] })
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error && error.code === '23505') {
        response.status(409).json({ success: false, error: { code: 'DUPLICATE_CATEGORY', message: 'A category with this name already exists.', details: {} } })
        return
      }
      next(error)
    }
  })

  router.patch('/categories/:id', async (request, response, next) => {
    const parsed = categorySchema.partial().safeParse(request.body)
    if (!parsed.success) {
      response.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid category.', details: parsed.error.flatten() } })
      return
    }
    try {
      const fields: string[] = []
      const values: unknown[] = [response.locals.businessId, request.params.id]
      if (parsed.data.name !== undefined) { fields.push(`name = $${values.push(parsed.data.name)}`) }
      if (parsed.data.archived !== undefined) { fields.push(`archived = $${values.push(parsed.data.archived)}`) }
      if (!fields.length) { response.status(400).json({ success: false, error: { code: 'NO_CHANGES', message: 'No category changes supplied.', details: {} } }); return }
      fields.push('updated_at = now()')
      const result = await pool.query(
        `UPDATE product_categories SET ${fields.join(', ')} WHERE business_id = $1 AND id = $2
         RETURNING id, name, archived, created_at AS "createdAt", updated_at AS "updatedAt"`,
        values,
      )
      if (!result.rowCount) { response.status(404).json({ success: false, error: { code: 'CATEGORY_NOT_FOUND', message: 'Category not found.', details: {} } }); return }
      response.json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })

  return router
}
