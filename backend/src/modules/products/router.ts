import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { financialDecimalSchema, fromScaled, positiveFinancialDecimalSchema, toScaled } from '../../financial/decimal.js'
import { audit, pagination } from '../shared.js'

const productSchema = z.object({
  name: z.string().trim().min(1).max(160),
  sku: z.string().trim().min(1).max(80),
  barcode: z.string().trim().max(80).optional().nullable(),
  description: z.string().trim().max(5000).optional().default(''),
  categoryId: z.string().uuid().optional().nullable(),
  costPrice: financialDecimalSchema,
  sellingPrice: financialDecimalSchema,
  availableStock: financialDecimalSchema.optional(),
  lowStockThreshold: financialDecimalSchema.optional(),
  unitOfMeasurement: z.string().trim().min(1).max(40).optional().default('unit'),
  tracksStock: z.boolean().optional().default(true),
  imageUrl: z.string().trim().optional().nullable(),
  archived: z.boolean().optional(),
})

export function createProductRouter(pool: Pool) {
  const router = Router()

  router.get('/', async (request, response, next) => {
    const search = typeof request.query.search === 'string' ? request.query.search.trim() : ''
    const categoryId = typeof request.query.categoryId === 'string' ? request.query.categoryId : ''
    const status = typeof request.query.status === 'string' ? request.query.status : 'active'
    const page = Math.max(1, Number(request.query.page ?? 1))
    const pageSize = Math.min(100, Math.max(1, Number(request.query.pageSize ?? 20)))
    try {
      const clauses = ['p.business_id = $1']
      const values: unknown[] = [response.locals.businessId]
      if (search) { values.push(`%${search}%`); clauses.push(`(p.name ILIKE $${values.length} OR p.sku ILIKE $${values.length})`) }
      if (categoryId) { values.push(categoryId); clauses.push(`p.category_id = $${values.length}`) }
      if (status === 'active') clauses.push('p.archived = false')
      if (status === 'archived') clauses.push('p.archived = true')
      const where = clauses.join(' AND ')
      const count = await pool.query(`SELECT COUNT(*)::int AS count FROM products p WHERE ${where}`, values)
      values.push(pageSize, (page - 1) * pageSize)
      const result = await pool.query(
        `SELECT p.id, p.name, p.sku, p.barcode, p.description, p.category_id AS "categoryId",
                pc.name AS category, p.cost_price AS "costPrice", p.selling_price AS "sellingPrice",
                p.available_stock AS "availableStock", p.low_stock_threshold AS "lowStockThreshold",
                p.unit_of_measure AS "unitOfMeasurement", p.tracks_stock AS "tracksStock",
                p.image_url AS "imageUrl", p.archived, p.created_at AS "createdAt", p.updated_at AS "updatedAt"
         FROM products p LEFT JOIN product_categories pc ON pc.id = p.category_id AND pc.business_id = p.business_id
         WHERE ${where} ORDER BY p.name ASC LIMIT $${values.length - 1} OFFSET $${values.length}`,
        values,
      )
      response.json({ success: true, data: result.rows, meta: { page, pageSize, total: count.rows[0].count, totalPages: Math.ceil(count.rows[0].count / pageSize) } })
    } catch (error) { next(error) }
  })

  router.get('/:id/stock-movements', async (request, response, next) => {
    const { page, pageSize, offset } = pagination(request.query)
    try {
      const product = await pool.query(
        'SELECT 1 FROM products WHERE business_id = $1 AND id = $2',
        [response.locals.businessId, request.params.id],
      )
      if (!product.rowCount) {
        response.status(404).json({ success: false, error: { code: 'PRODUCT_NOT_FOUND', message: 'Product not found.', details: {} } })
        return
      }
      const [result, count] = await Promise.all([
        pool.query(
          `SELECT movement.id, movement.type, movement.quantity_change AS "quantityChange",
                  movement.previous_quantity AS "previousQuantity", movement.new_quantity AS "newQuantity",
                  movement.movement_date AS date, movement.reference, movement.reason,
                  movement.created_at AS "createdAt", user_record.full_name AS "createdBy"
           FROM stock_movements movement
           LEFT JOIN users user_record ON user_record.id = movement.created_by
           WHERE movement.business_id = $1 AND movement.product_id = $2
           ORDER BY movement.movement_date DESC, movement.created_at DESC
           LIMIT $3 OFFSET $4`,
          [response.locals.businessId, request.params.id, pageSize, offset],
        ),
        pool.query(
          'SELECT COUNT(*)::int AS total FROM stock_movements WHERE business_id = $1 AND product_id = $2',
          [response.locals.businessId, request.params.id],
        ),
      ])
      response.json({ success: true, data: result.rows, meta: { page, pageSize, total: count.rows[0]!.total } })
    } catch (error) { next(error) }
  })

  router.post('/', async (request, response, next) => {
    const parsed = productSchema.safeParse(request.body)
    if (!parsed.success) {
      response.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid product.', details: parsed.error.flatten() } })
      return
    }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      if (parsed.data.categoryId) {
        const category = await client.query(
          'SELECT 1 FROM product_categories WHERE business_id = $1 AND id = $2 AND archived = false',
          [response.locals.businessId, parsed.data.categoryId],
        )
        if (!category.rowCount) {
          await client.query('ROLLBACK')
          response.status(400).json({ success: false, error: { code: 'INVALID_CATEGORY', message: 'Product category is not available in this business.', details: {} } })
          return
        }
      }
      const openingStock = parsed.data.availableStock ?? '0'
      const result = await client.query(
        `INSERT INTO products(business_id, category_id, name, sku, barcode, description, cost_price,
         selling_price, available_stock, low_stock_threshold, unit_of_measure, tracks_stock, image_url)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         RETURNING id, name, sku, barcode, description, category_id AS "categoryId", cost_price AS "costPrice",
                   selling_price AS "sellingPrice", available_stock AS "availableStock",
                   low_stock_threshold AS "lowStockThreshold", unit_of_measure AS "unitOfMeasurement",
                   tracks_stock AS "tracksStock", image_url AS "imageUrl", archived, created_at AS "createdAt", updated_at AS "updatedAt"`,
        [response.locals.businessId, parsed.data.categoryId ?? null, parsed.data.name, parsed.data.sku, parsed.data.barcode ?? null,
         parsed.data.description, parsed.data.costPrice, parsed.data.sellingPrice, openingStock,
         parsed.data.lowStockThreshold ?? 0, parsed.data.unitOfMeasurement, parsed.data.tracksStock, parsed.data.imageUrl ?? null],
      )
      const product = result.rows[0]
      if (toScaled(openingStock) !== 0n) {
        await client.query(
          `INSERT INTO stock_movements(business_id, product_id, type, quantity_change, previous_quantity, new_quantity, reason, created_by)
           VALUES ($1,$2,'initial',$3,0,$3,'Opening stock',$4)`,
          [response.locals.businessId, product.id, openingStock, response.locals.userId],
        )
      }
      await client.query(
        'INSERT INTO audit_logs(business_id, user_id, action, resource_type, resource_id) VALUES ($1,$2,$3,$4,$5)',
        [response.locals.businessId, response.locals.userId, 'product.created', 'product', product.id],
      )
      await client.query('COMMIT')
      response.status(201).json({ success: true, data: product })
    } catch (error) {
      await client.query('ROLLBACK')
      if (typeof error === 'object' && error && 'code' in error && error.code === '23505') {
        response.status(409).json({ success: false, error: { code: 'DUPLICATE_SKU', message: 'This SKU already exists in the business.', details: {} } })
        return
      }
      next(error)
    } finally { client.release() }
  })

  router.patch('/:id', async (request, response, next) => {
    const parsed = productSchema.partial().safeParse(request.body)
    if (!parsed.success) {
      response.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid product.', details: parsed.error.flatten() } })
      return
    }
    try {
      if (parsed.data.categoryId) {
        const category = await pool.query(
          'SELECT 1 FROM product_categories WHERE business_id = $1 AND id = $2 AND archived = false',
          [response.locals.businessId, parsed.data.categoryId],
        )
        if (!category.rowCount) {
          response.status(400).json({ success: false, error: { code: 'INVALID_CATEGORY', message: 'Product category is not available in this business.', details: {} } })
          return
        }
      }
      const map: Record<string, string> = {
        name: 'name', sku: 'sku', barcode: 'barcode', description: 'description', categoryId: 'category_id',
        costPrice: 'cost_price', sellingPrice: 'selling_price', lowStockThreshold: 'low_stock_threshold',
        unitOfMeasurement: 'unit_of_measure', tracksStock: 'tracks_stock', imageUrl: 'image_url', archived: 'archived',
      }
      const values: unknown[] = [response.locals.businessId, request.params.id]
      const fields: string[] = []
      for (const [key, column] of Object.entries(map)) {
        const value = (parsed.data as Record<string, unknown>)[key]
        if (value !== undefined) { values.push(value); fields.push(`${column} = $${values.length}`) }
      }
      if (!fields.length) { response.status(400).json({ success: false, error: { code: 'NO_CHANGES', message: 'No product changes supplied.', details: {} } }); return }
      fields.push('updated_at = now()')
      const result = await pool.query(
        `UPDATE products SET ${fields.join(', ')} WHERE business_id = $1 AND id = $2
         RETURNING id, name, sku, barcode, description, category_id AS "categoryId", cost_price AS "costPrice",
                   selling_price AS "sellingPrice", available_stock AS "availableStock",
                   low_stock_threshold AS "lowStockThreshold", unit_of_measure AS "unitOfMeasurement",
                   tracks_stock AS "tracksStock", image_url AS "imageUrl", archived, created_at AS "createdAt", updated_at AS "updatedAt"`,
        values,
      )
      if (!result.rowCount) { response.status(404).json({ success: false, error: { code: 'PRODUCT_NOT_FOUND', message: 'Product not found.', details: {} } }); return }
      response.json({ success: true, data: result.rows[0] })
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error && error.code === '23505') {
        response.status(409).json({ success: false, error: { code: 'DUPLICATE_SKU', message: 'This SKU already exists in the business.', details: {} } })
        return
      }
      next(error)
    }
  })

  router.post('/:id/adjust-stock', async (request, response, next) => {
    const parsed = z.object({
      type: z.enum(['manual_increase', 'manual_decrease', 'stock_correction', 'damaged', 'purchase']),
      quantity: positiveFinancialDecimalSchema,
      reason: z.string().trim().min(1).max(500),
      reference: z.string().trim().max(100).optional(),
      date: z.string().date().optional(),
    }).safeParse(request.body)
    if (!parsed.success) { response.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid stock adjustment.', details: parsed.error.flatten() } }); return }
    const movementDate = parsed.data.date ?? new Date().toISOString().slice(0, 10)
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const product = await client.query(
        'SELECT id, available_stock FROM products WHERE business_id = $1 AND id = $2 FOR UPDATE',
        [response.locals.businessId, request.params.id],
      )
      if (!product.rowCount) { await client.query('ROLLBACK'); response.status(404).json({ success: false, error: { code: 'PRODUCT_NOT_FOUND', message: 'Product not found.', details: {} } }); return }
      const previous = product.rows[0].available_stock as string
      const increase = ['manual_increase', 'purchase', 'stock_correction'].includes(parsed.data.type)
      const quantity = toScaled(parsed.data.quantity)
      const previousScaled = toScaled(previous)
      const nextScaled = increase ? previousScaled + quantity : previousScaled - quantity
      if (nextScaled < 0n) { await client.query('ROLLBACK'); response.status(409).json({ success: false, error: { code: 'INSUFFICIENT_STOCK', message: 'The adjustment would make stock negative.', details: { availableStock: previous } } }); return }
      const change = fromScaled(increase ? quantity : -quantity)
      const nextQuantity = fromScaled(nextScaled)
      await client.query('UPDATE products SET available_stock = $1, updated_at = now() WHERE id = $2', [nextQuantity, request.params.id])
      await client.query(
        `INSERT INTO stock_movements(business_id, product_id, type, quantity_change, previous_quantity, new_quantity, reference, reason, created_by, movement_date)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [response.locals.businessId, request.params.id, parsed.data.type, change, previous, nextQuantity, parsed.data.reference ?? null, parsed.data.reason, response.locals.userId, movementDate],
      )
      await audit(client, response.locals.businessId, response.locals.userId, 'inventory.stock_adjusted', 'product', request.params.id, { type: parsed.data.type, quantity: parsed.data.quantity, reason: parsed.data.reason, date: movementDate })
      await client.query('COMMIT')
      response.json({ success: true, data: { availableStock: nextQuantity } })
    } catch (error) { await client.query('ROLLBACK'); next(error) } finally { client.release() }
  })

  return router
}
