import { z } from 'zod'

const decimalPattern = /^(0|[1-9]\d{0,11})(?:\.(\d{1,4}))?$/
const scale = 10_000n

export const financialDecimalSchema = z.union([z.string(), z.number().finite()])
  .transform((value) => String(value))
  .refine((value) => decimalPattern.test(value), 'Use a non-negative decimal with at most twelve integer and four fractional digits.')

export const positiveFinancialDecimalSchema = financialDecimalSchema.refine((value) => toScaled(value) > 0n, 'Value must be greater than zero.')

export function decimalInput(value: unknown) {
  const text = typeof value === 'number' && Number.isFinite(value) ? String(value) : typeof value === 'string' ? value.trim() : ''
  if (!decimalPattern.test(text)) throw new Error('Invalid decimal value.')
  return text
}

export function toScaled(value: string) {
  const match = decimalPattern.exec(value)
  if (!match) throw new Error('Invalid decimal value.')
  const whole = BigInt(match[1]!)
  const fraction = BigInt((match[2] ?? '').padEnd(4, '0') || '0')
  return whole * scale + fraction
}

export function fromScaled(value: bigint) {
  const whole = value / scale
  const fraction = (value % scale).toString().padStart(4, '0')
  return `${whole}.${fraction}`
}

export function multiplyScaled(left: bigint, right: bigint) {
  const product = left * right
  const quotient = product / scale
  const remainder = product % scale
  return remainder * 2n >= scale ? quotient + 1n : quotient
}

export function divideScaledRatio(value: bigint, numerator: bigint, denominator: bigint) {
  if (denominator <= 0n) throw new Error('Denominator must be positive.')
  const dividend = value * numerator
  const quotient = dividend / denominator
  const remainder = dividend % denominator
  return remainder * 2n >= denominator ? quotient + 1n : quotient
}
