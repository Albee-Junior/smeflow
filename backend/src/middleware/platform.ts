import type { NextFunction, Request, Response } from 'express'
import type { Pool } from 'pg'

export function requirePlatformStaff(pool: Pool) {
  return async (request: Request, response: Response, next: NextFunction) => {
    const userId = request.session.auth?.userId
    if (!userId) {
      response.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.', details: {} } })
      return
    }

    try {
      const staff = await pool.query<{ status: string }>(
        `SELECT ps.status FROM platform_staff ps
         JOIN users u ON u.id = ps.user_id
         WHERE ps.user_id = $1 AND u.email_verified_at IS NOT NULL AND u.account_status = 'active'`,
        [userId],
      )
      if (!staff.rowCount || staff.rows[0]!.status !== 'active') {
        response.status(403).json({ success: false, error: { code: 'PLATFORM_ACCESS_DENIED', message: 'Platform staff access is required.', details: {} } })
        return
      }

      response.locals.platformUserId = userId
      next()
    } catch (error) {
      next(error)
    }
  }
}

export function requirePlatformPermission(pool: Pool, permission: string) {
  const requireStaff = requirePlatformStaff(pool)
  return async (request: Request, response: Response, next: NextFunction) => {
    requireStaff(request, response, async (staffError?: unknown) => {
      if (staffError) {
        next(staffError)
        return
      }
      if (response.headersSent) return

      try {
        const access = await pool.query(
          `SELECT 1
           FROM platform_staff_role_assignments assignment
           JOIN platform_roles role ON role.id = assignment.role_id
           JOIN platform_role_permissions role_permission ON role_permission.role_id = role.id
           JOIN platform_permissions permission ON permission.id = role_permission.permission_id
           WHERE assignment.user_id = $1 AND permission.code = $2`,
          [response.locals.platformUserId, permission],
        )
        if (!access.rowCount) {
          response.status(403).json({ success: false, error: { code: 'PLATFORM_PERMISSION_DENIED', message: 'You do not have permission to perform this action.', details: { permission } } })
          return
        }
        next()
      } catch (error) {
        next(error)
      }
    })
  }
}
