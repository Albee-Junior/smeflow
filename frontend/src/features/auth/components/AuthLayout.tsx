import type { FormEvent, ReactNode } from 'react'
import { Activity, ArrowLeft, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { SMEFlowMark } from '../../../components/SMEFlowMark'

interface AuthLayoutProps {
  title: string
  description: string
  children: ReactNode
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  footer?: ReactNode
}

export function AuthLayout({ title, description, children, onSubmit, footer }: AuthLayoutProps) {
  return <main className="auth-page">
    <div className="auth-topbar"><Link to="/" className="auth-brand"><SMEFlowMark /><span>SME<span>Flow</span></span></Link><Link to="/" className="auth-back-link"><ArrowLeft size={14} /> Back to SMEFlow</Link></div>
    <div className="auth-layout">
      <section className="auth-story" aria-label="About SMEFlow">
        <div className="auth-story-badge"><Activity size={15} /> BUSINESS MANAGEMENT, MADE CLEAR</div>
        <h1>Bring your business<br /><span>into focus.</span></h1>
        <p>Keep sales, inventory, expenses, customers and everyday operations together in one workspace.</p>
        <div className="auth-story-points"><span><ShieldCheck size={16} /> Private account access</span><span><Activity size={16} /> Your business, organized</span></div>
        <div className="auth-decoration"><span /><span /><span /></div>
      </section>
      <section className="auth-card">
        <div className="auth-card-heading"><p className="auth-eyebrow">WELCOME TO SMEFLOW</p><h2>{title}</h2><p>{description}</p></div>
        <form className="auth-form" onSubmit={onSubmit} noValidate>{children}</form>
        {footer && <div className="auth-footer">{footer}</div>}
      </section>
    </div>
    <footer className="auth-page-footer"><span>© {new Date().getFullYear()} SMEFlow</span><span>Secure account access</span></footer>
  </main>
}

export function AuthField({ label, id, type = 'text', value, onChange, error, autoComplete, placeholder, right, required = true }: {
  label: string
  id: string
  type?: string
  value: string
  onChange: (value: string) => void
  error?: string
  autoComplete?: string
  placeholder?: string
  right?: ReactNode
  required?: boolean
}) {
  return <div className={`auth-field${error ? ' has-error' : ''}`}>
    <label htmlFor={id}>{label}{!required && <span className="auth-optional">Optional</span>}</label>
    <div className="auth-input-wrap"><input id={id} name={id} type={type} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} placeholder={placeholder} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} required={required} />{right}</div>
    {error && <span className="auth-field-error" id={`${id}-error`} role="alert">{error}</span>}
  </div>
}

export function AuthSubmitButton({ children, loading }: { children: ReactNode; loading: boolean }) {
  return <button className="auth-submit-button" type="submit" disabled={loading}>{loading && <span className="auth-spinner" aria-hidden="true" />}{loading ? 'Please wait…' : children}</button>
}

export function AuthFormError({ message }: { message: string }) {
  return message ? <div className="auth-form-error" role="alert">{message}</div> : null
}
