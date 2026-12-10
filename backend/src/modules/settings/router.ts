import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { fail, getBusinessId } from '../shared.js'

const settingsSchema = z.record(z.string(), z.unknown()).refine((value) => JSON.stringify(value).length <= 32000, 'Settings payload is too large.')

export function createSettingsRouter(pool: Pool) {
  const router = Router()
  router.get('/', async (_request, response, next) => {
    try {
      const result = await pool.query(
        `INSERT INTO business_settings(business_id) VALUES ($1)
         ON CONFLICT (business_id) DO UPDATE SET business_id = EXCLUDED.business_id
         RETURNING settings, updated_at AS "updatedAt"`,
        [getBusinessId(response)],
      )
      response.json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })
  router.patch('/', async (request, response, next) => {
    const parsed = settingsSchema.safeParse(request.body)
    if (!parsed.success) { fail(response, 400, 'VALIDATION_ERROR', 'Settings must be a JSON object.', parsed.error.flatten()); return }
    try {
      const result = await pool.query(
        `INSERT INTO business_settings(business_id, settings) VALUES ($1,$2)
         ON CONFLICT (business_id) DO UPDATE SET settings = business_settings.settings || EXCLUDED.settings, updated_at = now()
         RETURNING settings, updated_at AS "updatedAt"`,
        [getBusinessId(response), parsed.data],
      )
      response.json({ success: true, data: result.rows[0] })
    } catch (error) { next(error) }
  })
  return router
}
