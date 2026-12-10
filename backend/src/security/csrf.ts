import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import type { AppConfig } from '../config.js'

const cookieName = 'smeflow_csrf'
const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS'])

function sign(token: string, secret: string) {
  return createHmac('sha256', secret).update(token).digest('hex')
}

export function issueCsrfToken(secret: string) {
  const token = randomBytes(32).toString('base64url')
  return `${token}.${sign(token, secret)}`
}

export function isValidCsrfToken(value: string | undefined, secret: string) {
  if (!value) return false
  const separator = value.lastIndexOf('.')
  if (separator <= 0) return false
  const token = value.slice(0, separator)
  const supplied = Buffer.from(value.slice(separator + 1))
  const expected = Buffer.from(sign(token, secret))
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

export function setCsrfCookie(response: Response, token: string, config: AppConfig) {
  response.cookie(cookieName, token, {
    httpOnly: false,
    secure: config.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  })
}

export function csrfProtection(config: AppConfig) {
  return (request: Request, response: Response, next: NextFunction) => {
    if (safeMethods.has(request.method)) return next()
    const origin = request.get('origin')
    if (origin && origin !== config.FRONTEND_ORIGIN) {
      response.status(403).json({ error: 'Request origin is not allowed.', code: 'origin_not_allowed' })
      return
    }
    const cookieToken = request.cookies?.[cookieName] as string | undefined
    const headerToken = request.get('x-csrf-token')
    if (!isValidCsrfToken(cookieToken, config.CSRF_SECRET) || !headerToken || cookieToken !== headerToken) {
      response.status(403).json({ error: 'Your session security check expired. Refresh and try again.', code: 'csrf_invalid' })
      return
    }
    next()
  }
}
