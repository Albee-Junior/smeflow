import type { NextFunction, Request, Response } from 'express'
import type { Pool } from 'pg'

type BusinessModule =
  | 'dashboard'
  | 'products'
  | 'customers'
  | 'suppliers'
  | 'expenses'
  | 'sales'
  | 'invoices'
  | 'reports'
  | 'team'
  | 'settings'
  | 'subscriptions'
  | 'notifications'
  | 'support'
  | 'business'

function getPermission(module: BusinessModule, request: Request): string | null {
  const path = new URL(request.originalUrl, 'http://localhost').pathname
  const method = request.method.toUpperCase()
  const isRead = method === 'GET' || method === 'HEAD'

  if (module === 'dashboard') return 'dashboard.read'
  if (module === 'products') {
    if (/\/adjust-stock\/?$/.test(path)) return 'inventory.write'
    if (/\/stock-movements\/?$/.test(path)) return 'inventory.read'
    if (path.includes('/categories')) return isRead ? 'products.read' : 'products.write'
    return isRead ? 'products.read' : 'products.write'
  }
  if (module === 'customers') return isRead ? 'customers.read' : 'customers.write'
  if (module === 'suppliers') return isRead ? 'suppliers.read' : 'suppliers.write'
  if (module === 'expenses') return isRead ? 'expenses.read' : 'expenses.write'
  if (module === 'sales') {
    if (method === 'POST' && /\/refunds\/?$/.test(path)) return 'sales.refund'
    return isRead ? 'sales.read' : 'sales.write'
  }
  if (module === 'invoices') {
    if (method === 'POST' && /\/payments\/?$/.test(path)) return 'invoices.payments'
    return isRead ? 'invoices.read' : 'invoices.write'
  }
  if (module === 'reports') return /\/export\/?$/.test(path) ? 'reports.export' : 'reports.read'
  if (module === 'team') {
    if (method === 'GET') return 'team.read'
    if (method === 'POST' && /\/invitations(?:\/[^/]+\/resend)?\/?$/.test(path)) return 'team.invite'
    return 'team.manage'
  }
  if (module === 'settings') return isRead ? 'settings.read' : 'settings.manage'
  if (module === 'subscriptions') return isRead ? 'subscriptions.read' : 'subscriptions.manage'
  if (module === 'notifications') return isRead ? 'notifications.read' : 'notifications.manage'
  if (module === 'support') return isRead ? 'support.read' : 'support.write'
  if (module === 'business') {
    if (path.includes('/categories')) return isRead ? 'products.read' : 'products.write'
    return isRead ? 'settings.read' : 'settings.manage'
  }
  return null
}

export function requireBusinessRoutePermission(pool: Pool, module: BusinessModule) {
  return async (request: Request, response: Response, next: NextFunction) => {
    const permissionCode = getPermission(module, request)
    if (!permissionCode) {
      response.status(403).json({
        success: false,
        error: { code: 'BUSINESS_PERMISSION_UNMAPPED', message: 'This action is not available for this account.', details: {} },
      })
      return
    }

    try {
      const access = await pool.query(
        `SELECT 1
         FROM business_members member
         JOIN roles role ON (
           (role.is_system = true AND role.business_id IS NULL AND role.name = member.role)
           OR (role.is_system = false AND role.business_id = member.business_id
             AND EXISTS (
               SELECT 1 FROM member_role_assignments assignment
               WHERE assignment.business_id = member.business_id
                 AND assignment.user_id = member.user_id AND assignment.role_id = role.id
             ))
         )
         JOIN role_permissions role_permission ON role_permission.role_id = role.id
         JOIN permissions permission ON permission.id = role_permission.permission_id
         WHERE member.business_id = $1 AND member.user_id = $2 AND permission.code = $3
         LIMIT 1`,
        [response.locals.businessId, response.locals.userId, permissionCode],
      )
      if (!access.rowCount) {
        response.status(403).json({
          success: false,
          error: {
            code: 'BUSINESS_PERMISSION_DENIED',
            message: 'You do not have permission to perform this action.',
            details: { permission: permissionCode },
          },
        })
        return
      }
      next()
    } catch (error) {
      next(error)
    }
  }
}
