import type { NextFunction, Request, Response } from 'express'
import type { Pool } from 'pg'

export function requireBusinessPermission(pool: Pool, permissionCode: string) {
  return async (_request: Request, response: Response, next: NextFunction) => {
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
        response.status(403).json({ success: false, error: { code: 'BUSINESS_PERMISSION_DENIED', message: 'You do not have permission to perform this action.', details: { permission: permissionCode } } })
        return
      }
      next()
    } catch (error) {
      next(error)
    }
  }
}
