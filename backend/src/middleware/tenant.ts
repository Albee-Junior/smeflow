import type { NextFunction, Request, Response } from 'express'
import type { Pool } from 'pg'

export function requireBusiness(pool: Pool) {
  return async (request: Request, response: Response, next: NextFunction) => {
    const auth = request.session.auth
    if (!auth) {
      response.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.', details: {} } })
      return
    }
    try {
      const membership = await pool.query<{ business_status: string; user_status: string }>(
        `SELECT b.account_status AS business_status, u.account_status AS user_status
         FROM business_members member
         JOIN businesses b ON b.id = member.business_id
         JOIN users u ON u.id = member.user_id
         WHERE member.business_id = $1 AND member.user_id = $2`,
        [auth.activeBusinessId, auth.userId],
      )
      if (!membership.rowCount) {
        response.status(403).json({ success: false, error: { code: 'BUSINESS_ACCESS_DENIED', message: 'You do not have access to this business.', details: {} } })
        return
      }
      if (membership.rows[0]!.user_status !== 'active') {
        response.status(403).json({ success: false, error: { code: 'USER_SUSPENDED', message: 'This account is unavailable. Contact SMEFlow support for assistance.', details: {} } })
        return
      }
      const requestPath = new URL(request.originalUrl, 'http://localhost').pathname
      const supportAccess = /^\/api(?:\/v1)?\/support(?:\/|$)/.test(requestPath)
      if (membership.rows[0]!.business_status !== 'active' && !supportAccess) {
        response.status(403).json({ success: false, error: { code: 'BUSINESS_SUSPENDED', message: 'This business account is suspended. Account notices and support remain available.', details: {} } })
        return
      }
      response.locals.businessId = auth.activeBusinessId
      response.locals.userId = auth.userId
      next()
    } catch (error) {
      next(error)
    }
  }
}
