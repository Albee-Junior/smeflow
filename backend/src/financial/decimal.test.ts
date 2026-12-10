import { describe, expect, it } from 'vitest'
import { decimalInput, divideScaledRatio, fromScaled, multiplyScaled, toScaled } from './decimal.js'

describe('fixed precision financial arithmetic', () => {
  it('keeps decimal inputs exact to the database precision', () => {
    expect(fromScaled(toScaled(decimalInput('123456789.1234')))).toBe('123456789.1234')
    expect(fromScaled(toScaled(decimalInput(0.1)))).toBe('0.1000')
  })

  it('rounds multiplication half-up at four decimal places', () => {
    expect(fromScaled(multiplyScaled(toScaled('0.3333'), toScaled('0.3333')))).toBe('0.1111')
    expect(fromScaled(multiplyScaled(toScaled('0.0001'), toScaled('0.5000')))).toBe('0.0001')
  })

  it('allocates a partial refund without binary floating point', () => {
    const itemTotal = toScaled('1.0000')
    const refund = divideScaledRatio(itemTotal, toScaled('1.0000'), toScaled('3.0000'))
    expect(fromScaled(refund)).toBe('0.3333')
  })

  it('rejects exponent notation and excess precision', () => {
    expect(() => decimalInput('1e-7')).toThrow()
    expect(() => decimalInput('0.00001')).toThrow()
    expect(() => decimalInput('-1.00')).toThrow()
    expect(() => decimalInput('1000000000000')).toThrow()
    expect(decimalInput('999999999999.9999')).toBe('999999999999.9999')
  })
})
