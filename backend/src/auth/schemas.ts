import { z } from 'zod'

const passwordSchema = z.string()
  .min(12, 'Use at least 12 characters.')
  .max(128, 'Password must be 128 characters or fewer.')
  .refine((value) => /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value), 'Include an uppercase letter, a lowercase letter, and a number.')

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254))

export const registerSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  email: emailSchema,
  password: passwordSchema,
  confirmPassword: z.string(),
  businessName: z.string().trim().min(1).max(160),
  businessType: z.string().trim().min(1).max(80),
}).refine((input) => input.password === input.confirmPassword, {
  message: 'Passwords do not match.',
  path: ['confirmPassword'],
})

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
  rememberMe: z.boolean().default(false),
})

export const tokenSchema = z.object({ token: z.string().min(32).max(256) })

export const resetPasswordSchema = z.object({
  token: z.string().min(32).max(256),
  password: passwordSchema,
  confirmPassword: z.string(),
}).refine((input) => input.password === input.confirmPassword, {
  message: 'Passwords do not match.',
  path: ['confirmPassword'],
})
