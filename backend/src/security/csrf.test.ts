import { describe, expect, it } from 'vitest'
import { isValidCsrfToken, issueCsrfToken } from './csrf.js'

describe('CSRF token signing', () => {
  const secret = 'a-test-secret-longer-than-thirty-two-characters'

  it('accepts a signed token and rejects changed or malformed values', () => {
    const token = issueCsrfToken(secret)
    expect(isValidCsrfToken(token, secret)).toBe(true)
    expect(isValidCsrfToken(`${token}x`, secret)).toBe(false)
    expect(isValidCsrfToken('not-a-token', secret)).toBe(false)
    expect(isValidCsrfToken(undefined, secret)).toBe(false)
  })

  it('binds tokens to the configured CSRF secret', () => {
    expect(isValidCsrfToken(issueCsrfToken(secret), `${secret}-different`)).toBe(false)
  })
})
