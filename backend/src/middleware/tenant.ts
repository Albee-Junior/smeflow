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
      const membership = await pool.query(
        'SELECT 1 FROM business_members WHERE business_id = $1 AND user_id = $2',
        [auth.activeBusinessId, auth.userId],
      )
      if (!membership.rowCount) {
        response.status(403).json({ success: false, error: { code: 'BUSINESS_ACCESS_DENIED', message: 'You do not have access to this business.', details: {} } })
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
