import { z } from 'zod'

const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  FRONTEND_ORIGIN: z.string().url().transform((value) => new URL(value).origin),
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(32),
  CSRF_SECRET: z.string().min(32),
  APP_BASE_URL: z.string().url(),
  EMAIL_FROM: z.string().min(3),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z.string().default('false').transform((value) => value === 'true'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASSWORD: z.string().optional().default(''),
})

export type AppConfig = z.infer<typeof configSchema>

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = configSchema.parse(environment)
  if (parsed.SESSION_SECRET === parsed.CSRF_SECRET) {
    throw new Error('SESSION_SECRET and CSRF_SECRET must be different values.')
  }
  if (parsed.NODE_ENV === 'production') {
    if (!parsed.SMTP_HOST || !parsed.SMTP_USER || !parsed.SMTP_PASSWORD) {
      throw new Error('Production email delivery requires SMTP_HOST, SMTP_USER, and SMTP_PASSWORD.')
    }
    if (parsed.APP_BASE_URL.startsWith('http://') || parsed.FRONTEND_ORIGIN.startsWith('http://')) {
      throw new Error('Production application and frontend URLs must use HTTPS.')
    }
  }
  return parsed
}
