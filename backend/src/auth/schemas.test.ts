import { describe, expect, it } from 'vitest'
import { loginSchema, registerSchema, resetPasswordSchema } from './schemas.js'

const validRegistration = {
  fullName: 'Ama Mensah',
  email: 'Ama.Mensah@example.com ',
  password: 'BusinessSecure2026',
  confirmPassword: 'BusinessSecure2026',
  businessName: 'Ama’s Store',
  businessType: 'Retail shop',
}

describe('authentication request schemas', () => {
  it('normalizes registration email and validates required onboarding fields', () => {
    const result = registerSchema.parse(validRegistration)
    expect(result.email).toBe('ama.mensah@example.com')
    expect(result.businessName).toBe('Ama’s Store')
  })

  it('rejects short passwords and mismatched confirmation', () => {
    expect(registerSchema.safeParse({ ...validRegistration, password: 'weak', confirmPassword: 'weak' }).success).toBe(false)
    expect(registerSchema.safeParse({ ...validRegistration, confirmPassword: 'DifferentSecure2026' }).success).toBe(false)
  })

  it('defaults remember-me to false and rejects malformed email', () => {
    expect(loginSchema.parse({ email: 'ama@example.com', password: 'x' }).rememberMe).toBe(false)
    expect(loginSchema.safeParse({ email: 'not-an-email', password: 'x' }).success).toBe(false)
  })

  it('requires matching reset passwords', () => {
    expect(resetPasswordSchema.safeParse({
      token: 'a'.repeat(43),
      password: 'AnotherSecure2026',
      confirmPassword: 'AnotherSecure2026',
    }).success).toBe(true)
    expect(resetPasswordSchema.safeParse({
      token: 'a'.repeat(43),
      password: 'AnotherSecure2026',
      confirmPassword: 'not-matching',
    }).success).toBe(false)
  })
})
