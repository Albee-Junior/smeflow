import type { Response } from 'express'
import type { Pool, PoolClient } from 'pg'

export function fail(response: Response, status: number, code: string, message: string, details: unknown = {}) {
  response.status(status).json({ success: false, error: { code, message, details } })
}

export async function audit(
  client: Pool | PoolClient,
  businessId: string,
  userId: string | null,
  action: string,
  resourceType: string,
  resourceId: string | null,
  metadata: Record<string, unknown> = {},
) {
  await client.query(
    `INSERT INTO audit_logs(business_id, user_id, action, resource_type, resource_id, metadata)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [businessId, userId, action, resourceType, resourceId, metadata],
  )
}

export function routeError(next: (error?: unknown) => void, error: unknown) {
  next(error)
}

export function getBusinessId(response: Response): string {
  return response.locals.businessId as string
}

export function getUserId(response: Response): string {
  return response.locals.userId as string
}

export function pagination(requestQuery: Record<string, unknown>) {
  const pageInput = Number(requestQuery.page ?? 1)
  const sizeInput = Number(requestQuery.pageSize ?? 20)
  const page = Number.isFinite(pageInput) ? Math.max(1, Math.floor(pageInput)) : 1
  const pageSize = Number.isFinite(sizeInput) ? Math.min(100, Math.max(1, Math.floor(sizeInput))) : 20
  return { page, pageSize, offset: (page - 1) * pageSize }
}
