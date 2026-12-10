import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Eye, EyeOff, KeyRound, MailCheck, RefreshCw } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { AuthApiError, authRequest } from '../services/authApi'
import { AuthField, AuthFormError, AuthLayout, AuthSubmitButton } from '../components/AuthLayout'
import './AuthPages.css'

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.'
}

function fieldErrors(error: unknown) {
  return error instanceof AuthApiError ? error.fields ?? {} : {}
}

export function LoginPage() {
  const { session, loading: authLoading, refresh } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  if (!authLoading && session) return <Navigate to="/dashboard" replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setErrors({})
    setBusy(true)
    try {
      await authRequest('/auth/login', { method: 'POST', body: JSON.stringify({ email, password, rememberMe: remember }) })
      await refresh()
      const state = location.state as { from?: { pathname?: string } } | null
      const next = state?.from?.pathname
      navigate(next?.startsWith('/') && !next.startsWith('//') ? next : '/dashboard', { replace: true })
    } catch (requestError) {
      setError(messageFrom(requestError))
      setErrors(fieldErrors(requestError))
    } finally {
      setBusy(false)
    }
  }

  return <AuthLayout title="Welcome back" description="Sign in to continue to your SMEFlow workspace." onSubmit={submit} footer={<>New to SMEFlow? <Link to="/register">Create an account</Link></>}>
    <AuthFormError message={error} />
    <AuthField label="Email address" id="email" type="email" value={email} onChange={setEmail} autoComplete="email" placeholder="you@business.com" error={errors.email} />
    <AuthField label="Password" id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={setPassword} autoComplete="current-password" placeholder="Enter your password" error={errors.password} right={<button className="auth-password-toggle" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button>} />
    <div className="auth-form-options"><label className="auth-checkbox"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} /><span>Remember me</span></label><Link to="/forgot-password">Forgot password?</Link></div>
    {error.includes('Verify your email') && <button className="auth-inline-action" type="button" onClick={() => navigate(`/verify-email?email=${encodeURIComponent(email)}`)}>Verify your email address</button>}
    <AuthSubmitButton loading={busy}>Sign in</AuthSubmitButton>
  </AuthLayout>
}

export function RegisterPage() {
  const { session, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirmPassword: '', businessName: '', businessType: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  if (!authLoading && session) return <Navigate to="/dashboard" replace />
  const update = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setErrors({})
    if (form.password !== form.confirmPassword) {
      setErrors({ confirmPassword: 'Passwords do not match.' })
      return
    }
    setBusy(true)
    try {
      await authRequest('/auth/register', { method: 'POST', body: JSON.stringify(form) })
      navigate(`/verify-email?email=${encodeURIComponent(form.email.trim())}`, { replace: true })
    } catch (requestError) {
      setError(messageFrom(requestError))
      setErrors(fieldErrors(requestError))
    } finally {
      setBusy(false)
    }
  }

  return <AuthLayout title="Create your account" description="Set up your login and business workspace." onSubmit={submit} footer={<>Already have an account? <Link to="/login">Sign in</Link></>}>
    <AuthFormError message={error} />
    <div className="auth-form-row"><AuthField label="Full name" id="fullName" value={form.fullName} onChange={update('fullName')} autoComplete="name" placeholder="Your name" error={errors.fullName} /><AuthField label="Business name" id="businessName" value={form.businessName} onChange={update('businessName')} autoComplete="organization" placeholder="Your business" error={errors.businessName} /></div>
    <AuthField label="Email address" id="email" type="email" value={form.email} onChange={update('email')} autoComplete="email" placeholder="you@business.com" error={errors.email} />
    <div className="auth-field"><label htmlFor="businessType">Business type</label><select id="businessType" name="businessType" value={form.businessType} onChange={(event) => update('businessType')(event.target.value)} aria-invalid={Boolean(errors.businessType)} aria-describedby={errors.businessType ? 'businessType-error' : undefined} required><option value="">Select a business type</option>{['Retail shop', 'Fashion & beauty', 'Restaurant & food', 'Wholesaler & distributor', 'Service business', 'Online seller', 'Other'].map((type) => <option key={type} value={type}>{type}</option>)}</select>{errors.businessType && <span className="auth-field-error" id="businessType-error" role="alert">{errors.businessType}</span>}</div>
    <AuthField label="Password" id="password" type={showPassword ? 'text' : 'password'} value={form.password} onChange={update('password')} autoComplete="new-password" placeholder="At least 12 characters" error={errors.password} right={<button className="auth-password-toggle" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button>} />
    <p className="auth-password-hint">Use 12+ characters, including uppercase, lowercase and a number.</p>
    <AuthField label="Confirm password" id="confirmPassword" type="password" value={form.confirmPassword} onChange={update('confirmPassword')} autoComplete="new-password" placeholder="Enter the password again" error={errors.confirmPassword} />
    <p className="auth-terms-copy">By creating an account, you agree to use SMEFlow in accordance with its terms and privacy notice. These documents will be published before public launch.</p>
    <AuthSubmitButton loading={busy}>Create account</AuthSubmitButton>
  </AuthLayout>
}

export function VerifyEmailPage() {
  const [search] = useSearchParams()
  const token = search.get('token') ?? ''
  const email = search.get('email') ?? ''
  const didVerify = useRef(false)
  const [state, setState] = useState<'checking' | 'success' | 'invalid' | 'resend' | 'resent'>('checking')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [resendEmail, setResendEmail] = useState(email)

  useEffect(() => {
    if (!token) return
    if (didVerify.current) return
    didVerify.current = true
    window.history.replaceState(window.history.state, '', `/verify-email${email ? `?email=${encodeURIComponent(email)}` : ''}`)
    void authRequest('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) })
      .then(() => setState('success'))
      .catch(() => setState('invalid'))
  }, [token, email])

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await authRequest('/auth/resend-verification', { method: 'POST', body: JSON.stringify({ email: resendEmail }) })
      setState('resent')
    } catch (requestError) {
      setError(messageFrom(requestError))
    } finally {
      setBusy(false)
    }
  }

  const currentState = token ? state : 'resend'
  if (currentState === 'checking') return <AuthLayout title="Checking your link" description="We’re verifying this single-use email confirmation link." onSubmit={(event) => event.preventDefault()}><div className="auth-loading-state"><span className="auth-spinner" /> Checking verification link…</div></AuthLayout>
  if (state === 'success') return <AuthLayout title="Email verified" description="Your email address is confirmed. Sign in to continue to your business workspace." onSubmit={(event) => event.preventDefault()}><div className="auth-result-card success"><MailCheck size={25} /><strong>Your account is ready to sign in.</strong></div><Link className="auth-submit-button auth-link-button" to="/login">Continue to sign in</Link></AuthLayout>
  return <AuthLayout title={currentState === 'resent' ? 'Check your email' : 'Verify your email'} description={currentState === 'invalid' ? 'This verification link is invalid, expired or has already been used. Request a fresh link below.' : currentState === 'resent' ? 'If the account needs verification, a new link has been sent.' : 'Enter the email address used to create your SMEFlow account.'} onSubmit={resend}>
    {currentState === 'resent' && <div className="auth-result-card success"><MailCheck size={23} /><strong>Verification instructions requested.</strong></div>}
    <AuthFormError message={error} />
    {currentState !== 'resent' && <><AuthField label="Email address" id="email" type="email" value={resendEmail} onChange={setResendEmail} autoComplete="email" placeholder="you@business.com" /><AuthSubmitButton loading={busy}><RefreshCw size={15} /> Resend verification email</AuthSubmitButton></>}
    <p className="auth-switch-copy">Already verified? <Link to="/login">Sign in</Link></p>
  </AuthLayout>
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await authRequest('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) })
      setSent(true)
    } catch (requestError) {
      setError(messageFrom(requestError))
    } finally {
      setBusy(false)
    }
  }

  return <AuthLayout title={sent ? 'Check your inbox' : 'Reset your password'} description={sent ? 'If an account exists for that email, password reset instructions will be sent.' : 'Enter your account email and we’ll send password reset instructions if an account matches.'} onSubmit={submit} footer={<Link to="/login">Back to sign in</Link>}>
    {sent ? <div className="auth-result-card"><MailCheck size={24} /><strong>Request received</strong><span>For your privacy, this confirmation is the same whether or not an account exists.</span></div> : <><AuthFormError message={error} /><AuthField label="Email address" id="email" type="email" value={email} onChange={setEmail} autoComplete="email" placeholder="you@business.com" /><AuthSubmitButton loading={busy}>Send reset instructions</AuthSubmitButton></>}
  </AuthLayout>
}

export function ResetPasswordPage() {
  const [search] = useSearchParams()
  const [form, setForm] = useState({ password: '', confirmPassword: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [complete, setComplete] = useState(false)
  const token = search.get('token') ?? ''
  const update = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }))

  useEffect(() => {
    if (token) window.history.replaceState(window.history.state, '', '/reset-password')
  }, [token])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setErrors({})
    if (form.password !== form.confirmPassword) {
      setErrors({ confirmPassword: 'Passwords do not match.' })
      return
    }
    setBusy(true)
    try {
      await authRequest('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, ...form }) })
      setComplete(true)
    } catch (requestError) {
      setError(messageFrom(requestError))
      setErrors(fieldErrors(requestError))
    } finally {
      setBusy(false)
    }
  }

  if (!token) return <AuthLayout title="Reset link unavailable" description="This password reset link is incomplete or invalid." onSubmit={(event) => event.preventDefault()}><div className="auth-result-card"><KeyRound size={23} /><span>Request a new link to continue.</span></div><Link className="auth-submit-button auth-link-button" to="/forgot-password">Request reset link</Link></AuthLayout>
  if (complete) return <AuthLayout title="Password updated" description="Your password has been changed and other active sessions have been signed out." onSubmit={(event) => event.preventDefault()}><div className="auth-result-card success"><KeyRound size={23} /><strong>Use your new password to sign in.</strong></div><Link className="auth-submit-button auth-link-button" to="/login">Continue to sign in</Link></AuthLayout>

  return <AuthLayout title="Choose a new password" description="Use a strong password you have not used for this account before." onSubmit={submit}>
    <AuthFormError message={error} />
    <AuthField label="New password" id="password" type={showPassword ? 'text' : 'password'} value={form.password} onChange={update('password')} autoComplete="new-password" placeholder="At least 12 characters" error={errors.password} right={<button className="auth-password-toggle" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button>} />
    <p className="auth-password-hint">Use 12+ characters, including uppercase, lowercase and a number.</p>
    <AuthField label="Confirm new password" id="confirmPassword" type="password" value={form.confirmPassword} onChange={update('confirmPassword')} autoComplete="new-password" placeholder="Enter the password again" error={errors.confirmPassword} />
    <AuthSubmitButton loading={busy}>Update password</AuthSubmitButton>
  </AuthLayout>
}
