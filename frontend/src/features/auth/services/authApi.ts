export interface AuthUser {
  id: string
  fullName: string
  email: string
}

export interface AuthBusiness {
  id: string
  name: string
  businessType: string
  role: string
}

export interface AuthSession {
  user: AuthUser
  activeBusinessId: string
  businesses: AuthBusiness[]
}

export interface ApiErrorData {
  error?: string
  code?: string
  fields?: Record<string, string>
}

export class AuthApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly fields?: Record<string, string>

  constructor(message: string, status: number, data: ApiErrorData = {}) {
    super(message)
    this.name = 'AuthApiError'
    this.status = status
    this.code = data.code
    this.fields = data.fields
  }
}

const apiBase = import.meta.env.VITE_API_BASE_URL || '/api'
let csrfToken = ''

async function ensureCsrfToken() {
  const response = await fetch(`${apiBase}/auth/csrf`, { credentials: 'include' })
  if (!response.ok) throw new AuthApiError('Could not establish a secure connection. Try again.', response.status)
  const data = await response.json() as { csrfToken: string }
  csrfToken = data.csrfToken
  return csrfToken
}

export async function authRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = options.method ?? 'GET'
  const headers = new Headers(options.headers)
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) {
    headers.set('X-CSRF-Token', csrfToken || await ensureCsrfToken())
  }
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
  })
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => ({})) as ApiErrorData & T
  if (!response.ok) {
    if (response.status === 403 && data.code === 'csrf_invalid') {
      csrfToken = ''
    }
    throw new AuthApiError(data.error ?? 'The request could not be completed.', response.status, data)
  }
  return data
}

export async function readAuthSession() {
  return authRequest<AuthSession>('/auth/me')
}

export async function logoutRequest() {
  return authRequest<void>('/auth/logout', { method: 'POST' })
}
