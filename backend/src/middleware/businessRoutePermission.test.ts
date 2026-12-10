import { describe, expect, it, vi } from 'vitest'
import type { Request, Response } from 'express'
import type { Pool } from 'pg'
import { requireBusinessRoutePermission } from './businessRoutePermission.js'

function runGuard(method: string, url: string, hasPermission: boolean, module: Parameters<typeof requireBusinessRoutePermission>[1] = 'sales') {
  const query = vi.fn().mockResolvedValue({ rowCount: hasPermission ? 1 : 0 })
  const pool = { query } as unknown as Pool
  const response = {
    locals: { businessId: 'business-id', userId: 'user-id' },
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
  } as unknown as Response
  const next = vi.fn()
  const request = { method, originalUrl: url } as Request

  return { guard: requireBusinessRoutePermission(pool, module), request, response, next, query }
}

describe('business route permissions', () => {
  it('allows a member only when the role has the route permission', async () => {
    const context = runGuard('GET', '/api/v1/sales', true)
    await context.guard(context.request, context.response, context.next)

    expect(context.query).toHaveBeenCalledWith(expect.any(String), ['business-id', 'user-id', 'sales.read'])
    expect(context.next).toHaveBeenCalledOnce()
    expect(context.response.status).not.toHaveBeenCalled()
  })

  it('denies access when a role lacks the required permission', async () => {
    const context = runGuard('POST', '/api/v1/sales', false)
    await context.guard(context.request, context.response, context.next)

    expect(context.response.status).toHaveBeenCalledWith(403)
    expect(context.response.json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: 'BUSINESS_PERMISSION_DENIED' }),
    }))
    expect(context.next).not.toHaveBeenCalled()
  })

  it('requires the refund permission for refund operations', async () => {
    const context = runGuard('POST', '/api/v1/sales/sale-id/refunds', true)
    await context.guard(context.request, context.response, context.next)

    expect(context.query).toHaveBeenCalledWith(expect.any(String), ['business-id', 'user-id', 'sales.refund'])
  })

  it('uses the invitation permission for resend actions', async () => {
    const context = runGuard('POST', '/api/v1/team/invitations/invitation-id/resend', true, 'team')
    await context.guard(context.request, context.response, context.next)

    expect(context.query).toHaveBeenCalledWith(expect.any(String), ['business-id', 'user-id', 'team.invite'])
  })

  it('uses the payment permission for invoice collections', async () => {
    const context = runGuard('POST', '/api/v1/invoices/invoice-id/payments', true, 'invoices')
    await context.guard(context.request, context.response, context.next)

    expect(context.query).toHaveBeenCalledWith(expect.any(String), ['business-id', 'user-id', 'invoices.payments'])
  })

  it('uses product permissions for category management', async () => {
    const context = runGuard('POST', '/api/v1/business/categories', true, 'business')
    await context.guard(context.request, context.response, context.next)

    expect(context.query).toHaveBeenCalledWith(expect.any(String), ['business-id', 'user-id', 'products.write'])
  })
})
