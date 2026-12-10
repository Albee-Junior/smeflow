import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, CircleHelp, FileText, LifeBuoy, LockKeyhole, MessageSquareText } from 'lucide-react'
import { Link } from 'react-router-dom'
import { SMEFlowMark } from '../../../components/SMEFlowMark'
import { authRequest } from '../../auth/services/authApi'
import './PublicInfoPages.css'

export type PublicInfoPageKind = 'help' | 'privacy' | 'terms'

const pageDetails: Record<PublicInfoPageKind, { title: string; description: string; eyebrow: string }> = {
  help: {
    title: 'How can we help?',
    description: 'Find answers about SMEFlow or send our team a support request.',
    eyebrow: 'HELP & SUPPORT',
  },
  privacy: {
    title: 'Privacy policy',
    description: 'A clear overview of the information used by SMEFlow and the choices available to you.',
    eyebrow: 'YOUR PRIVACY',
  },
  terms: {
    title: 'Terms of service',
    description: 'The terms for accessing SMEFlow and using its business management tools.',
    eyebrow: 'USING SMEFLOW',
  },
}

export function PublicInfoPage({ page }: { page: PublicInfoPageKind }) {
  const details = pageDetails[page]

  useEffect(() => {
    const previousTitle = document.title
    document.title = `${details.title} | SMEFlow`
    return () => { document.title = previousTitle }
  }, [details.title])

  return (
    <div className="public-info-page">
      <header className="public-info-header">
        <div className="public-info-header-inner">
          <Link className="public-info-brand" to="/" aria-label="SMEFlow home">
            <SMEFlowMark />
            <span>SMEFlow</span>
          </Link>
          <nav className="public-info-nav" aria-label="Help and legal pages">
            <Link to="/help" aria-current={page === 'help' ? 'page' : undefined}>Help</Link>
            <Link to="/privacy" aria-current={page === 'privacy' ? 'page' : undefined}>Privacy</Link>
            <Link to="/terms" aria-current={page === 'terms' ? 'page' : undefined}>Terms</Link>
          </nav>
          <Link className="public-info-back" to="/"><ArrowLeft size={15} /> Back to SMEFlow</Link>
        </div>
      </header>

      <main className={`public-info-main public-info-${page}`}>
        <div className="public-info-hero">
          <span className="public-info-eyebrow"><span />{details.eyebrow}</span>
          <h1>{details.title}</h1>
          <p>{details.description}</p>
        </div>
        {page === 'help' && <HelpContent />}
        {page === 'privacy' && <PrivacyContent />}
        {page === 'terms' && <TermsContent />}
      </main>

      <footer className="public-info-footer">
        <Link className="public-info-footer-brand" to="/"><SMEFlowMark /><span>SMEFlow</span></Link>
        <span>© {new Date().getFullYear()} SMEFlow. All rights reserved.</span>
        <div><Link to="/help">Help</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link></div>
      </footer>
    </div>
  )
}

function HelpContent() {
  return (
    <div className="help-content">
      <section className="public-info-panel help-topics">
        <div className="public-info-panel-heading">
          <span className="public-info-icon"><CircleHelp size={18} /></span>
          <div><h2>Frequently asked</h2><p>Quick answers to common questions.</p></div>
        </div>
        <div className="help-faq-list">
          <details><summary>What is SMEFlow?</summary><p>SMEFlow brings everyday records such as sales, products, inventory, expenses, customers, suppliers and invoices together in one business workspace.</p></details>
          <details><summary>Is this a live business account?</summary><p>Some parts of this experience are a preview and may use sample data or local demonstrations. Review the <Link to="/terms">Terms of service</Link> for current product limitations.</p></details>
          <details><summary>How do I get started?</summary><p>Create an account, set up your business details, then add the products and records you want to manage. You can also <Link to="/register">create an account</Link> from the landing page.</p></details>
          <details><summary>How do I contact support?</summary><p>Use the form on this page to send a request. Ticket submission depends on availability of the support service.</p></details>
        </div>
      </section>

      <SupportTicketForm />
    </div>
  )
}

function SupportTicketForm() {
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<'idle' | 'sent' | 'unavailable'>('idle')

  async function submitTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const form = event.currentTarget
    const values = new FormData(form)
    setSubmitting(true)
    setResult('idle')

    try {
      await authRequest('/v1/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          name: values.get('name'),
          email: values.get('email'),
          subject: values.get('subject'),
          message: values.get('message'),
        }),
      })
      setResult('sent')
      form.reset()
    } catch {
      setResult('unavailable')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="public-info-panel support-panel">
      <div className="public-info-panel-heading">
        <span className="public-info-icon"><MessageSquareText size={18} /></span>
        <div><h2>Send us a support request</h2><p>Tell us what you need help with. Please don’t include passwords or payment details.</p></div>
      </div>
      <form className="support-form" onSubmit={(event) => void submitTicket(event)}>
        <div className="support-form-grid">
          <label>Name<input name="name" autoComplete="name" required maxLength={100} /></label>
          <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={160} /></label>
        </div>
        <label>What can we help with?
          <select name="subject" defaultValue="" required>
            <option value="" disabled>Select a topic</option>
            <option value="account">Account access</option>
            <option value="business">Business setup</option>
            <option value="billing">Plans and billing</option>
            <option value="bug">Something isn’t working</option>
            <option value="other">Other question</option>
          </select>
        </label>
        <label>Message<textarea name="message" rows={5} required minLength={10} maxLength={4000} placeholder="Share a few details so we can point you in the right direction." /></label>
        <div className="support-form-bottom">
          <span>We’ll only use these details to respond to your request.</span>
          <button type="submit" disabled={submitting}>{submitting ? 'Sending…' : 'Send request'}<ArrowRight size={15} /></button>
        </div>
        {result === 'sent' && <p className="support-form-result success" role="status"><CheckCircle2 size={16} /> Your request has been sent. Thank you for getting in touch.</p>}
        {result === 'unavailable' && <p className="support-form-result unavailable" role="alert"><LifeBuoy size={16} /> Support ticket submission is currently unavailable. Please try again later.</p>}
      </form>
    </section>
  )
}

function PrivacyContent() {
  return (
    <article className="public-info-panel legal-content">
      <div className="legal-intro"><span className="public-info-icon"><LockKeyhole size={18} /></span><p><strong>Last updated: December 10, 2026</strong><br />This policy explains how SMEFlow handles information when you browse the site, create an account, use the product or contact support.</p></div>
      <section><h2>1. Information you provide</h2><p>Depending on how you use SMEFlow, this may include account details such as your name and email address, business and workspace details, records you enter into the product, and information you submit in a support request. Do not send sensitive authentication credentials or payment card information through support forms.</p></section>
      <section><h2>2. How information is used</h2><p>Information may be used to provide and maintain requested features, manage account access, respond to support requests, protect the service from misuse, and communicate important service or policy updates. We do not describe the current preview as a payment processor or as a substitute for your own business records.</p></section>
      <section><h2>3. Product preview and local data</h2><p>Some features are demonstrations that use illustrative records or browser-local storage. Data saved in a preview may be limited to the browser or device in use and may not be backed up or available on another device. Avoid entering confidential or production-critical information unless the relevant service and data handling terms have been confirmed.</p></section>
      <section><h2>4. Cookies and technical information</h2><p>SMEFlow may use essential browser storage, cookies or similar technologies to support account sessions, security and core product behavior. The browser may also provide technical information such as device and request details when connecting to the service.</p></section>
      <section><h2>5. Sharing and service providers</h2><p>Information may be processed by service providers that help operate the product, or disclosed where required to protect users, comply with applicable law, or respond to valid legal requests. We do not sell personal information as part of the current product preview.</p></section>
      <section><h2>6. Retention and your choices</h2><p>Information is retained only as needed for the purposes described above, subject to operational and legal requirements. You can contact us to ask about access, correction or deletion options. Certain account and data-management actions may not yet be available in the preview.</p></section>
      <section><h2>7. Security and children</h2><p>Reasonable safeguards are used for information processed by the service, but no internet service can promise absolute security. SMEFlow is intended for business users and is not designed for children.</p></section>
      <section><h2>8. Changes and contact</h2><p>This policy may be updated as SMEFlow develops. Material changes will be reflected on this page. For privacy questions, please use the <Link to="/help">help and support page</Link>.</p></section>
    </article>
  )
}

function TermsContent() {
  return (
    <article className="public-info-panel legal-content">
      <div className="legal-intro"><span className="public-info-icon"><FileText size={18} /></span><p><strong>Last updated: December 10, 2026</strong><br />These terms apply when you access SMEFlow’s public website, account experience and business management tools.</p></div>
      <section><h2>1. Access and accounts</h2><p>Provide accurate information when creating an account, keep your sign-in details secure, and use only accounts you are authorized to access. You are responsible for activity performed through your account and for maintaining appropriate access to your business workspace.</p></section>
      <section><h2>2. Acceptable use</h2><p>Use SMEFlow lawfully and do not interfere with the service, attempt unauthorized access, upload malicious content, misrepresent another person or business, or use the product to violate the rights of others.</p></section>
      <section><h2>3. Preview features and data</h2><p>SMEFlow is under development. Features, plans, limits and pricing may change, and some workflows may be demonstrations that do not communicate with a production service. Sample information is illustrative only. You are responsible for reviewing your records and maintaining independent copies of important business information.</p></section>
      <section><h2>4. No payment or professional advice</h2><p>Unless a feature clearly states otherwise, plan selection and billing screens in the preview do not process payments or create a real subscription. SMEFlow does not provide legal, accounting, tax or financial advice. You are responsible for assessing requirements that apply to your business.</p></section>
      <section><h2>5. Your content and service materials</h2><p>You retain rights to information you submit. You authorize SMEFlow to process that information as needed to provide and protect the service. SMEFlow’s name, branding, software and product materials remain protected by applicable intellectual-property laws.</p></section>
      <section><h2>6. Availability and liability</h2><p>The service is provided on an “as available” basis to the extent permitted by law. We do not guarantee uninterrupted access or that every feature will meet every business requirement. Nothing in these terms limits rights or remedies that cannot lawfully be limited.</p></section>
      <section><h2>7. Suspension and changes</h2><p>Access may be limited where needed to protect the service, comply with law, or address misuse. These terms may be updated as the product develops; continued use after an update means you accept the revised terms to the extent permitted by law.</p></section>
      <section><h2>8. Contact</h2><p>Questions about these terms? Visit the <Link to="/help">help and support page</Link> to get in touch.</p></section>
    </article>
  )
}
