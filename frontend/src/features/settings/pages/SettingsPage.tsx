import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bell, Building2, ChevronRight, CircleHelp, FileText, Globe2, KeyRound, LockKeyhole, Save, ShieldAlert, Trash2, UserRound, Wallet, X } from 'lucide-react'
import type { AppSettings, CurrencyCode, DateFormat } from '../types/settings'

interface SettingsPageProps {
  settings: AppSettings
  onSettingsChange: (settings: AppSettings | ((current: AppSettings) => AppSettings)) => void
  onNotice: (message: string) => void
}

const sections = [
  { id: 'profile', label: 'Profile', icon: UserRound },
  { id: 'business', label: 'Business information', icon: Building2 },
  { id: 'regional', label: 'Regional preferences', icon: Globe2 },
  { id: 'tax', label: 'Tax settings', icon: Wallet },
  { id: 'documents', label: 'Invoices & receipts', icon: FileText },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Security', icon: LockKeyhole },
  { id: 'data', label: 'Data & account', icon: ShieldAlert },
] as const

type SettingsSection = typeof sections[number]['id']

export function SettingsPage({ settings, onSettingsChange, onNotice }: SettingsPageProps) {
  const { section } = useParams()
  const activeSection: SettingsSection = sections.some((item) => item.id === section) ? section as SettingsSection : 'profile'
  const [dialog, setDialog] = useState<'password' | 'sessions' | 'twoFactor' | 'export' | 'archive' | 'delete' | null>(null)
  const [logoPreview, setLogoPreview] = useState('')

  function saveSection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    if (activeSection === 'profile') {
      const fullName = String(data.get('fullName') ?? '').trim()
      const email = String(data.get('email') ?? '').trim()
      const phone = String(data.get('phone') ?? '').trim()
      if (!fullName || !validEmail(email) || !validPhone(phone)) {
        onNotice('Enter a name, valid email and valid phone number.')
        return
      }
      onSettingsChange((current) => ({ ...current, profile: { ...current.profile, fullName, email, phone, avatarUrl: String(data.get('avatarUrl') ?? '').trim(), compactMode: data.get('compactMode') === 'on' } }))
    } else if (activeSection === 'business') {
      const name = String(data.get('name') ?? '').trim()
      const email = String(data.get('email') ?? '').trim()
      if (!name || (email && !validEmail(email))) {
        onNotice('Enter a business name and a valid email address.')
        return
      }
      const business = { ...settings.business, name, type: String(data.get('type') ?? ''), email, phone: String(data.get('phone') ?? '').trim(), address: String(data.get('address') ?? '').trim(), ghanaPostGps: String(data.get('ghanaPostGps') ?? '').trim(), country: String(data.get('country') ?? ''), logoUrl: String(data.get('logoUrl') ?? '').trim(), description: String(data.get('description') ?? '').trim() }
      onSettingsChange((current) => ({ ...current, business, documents: { ...current.documents, businessName: business.name, email: business.email, phone: business.phone, logoUrl: business.logoUrl } }))
      setLogoPreview('')
    } else if (activeSection === 'regional') {
      onSettingsChange((current) => ({ ...current, regional: { currency: String(data.get('currency')) as CurrencyCode, country: String(data.get('country') ?? ''), timezone: String(data.get('timezone') ?? ''), dateFormat: String(data.get('dateFormat')) as DateFormat, numberFormat: String(data.get('numberFormat')) as AppSettings['regional']['numberFormat'] } }))
    } else if (activeSection === 'tax') {
      const percentage = Number(data.get('percentage') || 0)
      if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
        onNotice('Tax percentage must be between 0 and 100. No rate is preconfigured.')
        return
      }
      onSettingsChange((current) => ({ ...current, tax: { enabled: data.get('enabled') === 'on', name: String(data.get('name') ?? '').trim(), percentage, registrationNumber: String(data.get('registrationNumber') ?? '').trim(), additionalSettings: String(data.get('additionalSettings') ?? '').trim() } }))
      onNotice('Tax settings saved. Existing transactions remain unchanged.')
      return
    } else if (activeSection === 'documents') {
      const prefix = String(data.get('invoicePrefix') ?? '').trim()
      if (!prefix) {
        onNotice('Invoice prefix is required.')
        return
      }
      onSettingsChange((current) => ({ ...current, documents: { logoUrl: String(data.get('logoUrl') ?? '').trim(), businessName: String(data.get('businessName') ?? '').trim(), email: String(data.get('email') ?? '').trim(), phone: String(data.get('phone') ?? '').trim(), invoicePrefix: prefix, paymentTerms: String(data.get('paymentTerms') ?? ''), invoiceFooter: String(data.get('invoiceFooter') ?? '').trim(), receiptFooter: String(data.get('receiptFooter') ?? '').trim(), defaultInvoiceNotes: String(data.get('defaultInvoiceNotes') ?? '').trim() } }))
    } else {
      return
    }
    onNotice('Settings saved.')
  }

  function updateNotification(key: keyof AppSettings['notifications'], value: boolean) {
    onSettingsChange((current) => ({ ...current, notifications: { ...current.notifications, [key]: value } }))
  }

  function deleteAccount() {
    setDialog(null)
    onNotice('Account deletion is not connected in this mock interface.')
  }

  function archiveBusiness() {
    setDialog(null)
    onNotice('Business archive is a placeholder and has not changed your business data.')
  }

  return <section className="business-module-page settings-page">
    <div className="page-heading module-heading"><div><p className="eyebrow">WORKSPACE</p><h1>Settings</h1><p className="page-subtitle">Manage your profile, business information and preferences.</p></div></div>
    <div className="settings-layout">
      <nav className="panel settings-nav" aria-label="Settings sections">{sections.map(({ id, label, icon: Icon }) => <Link key={id} to={`/settings/${id}`} className={activeSection === id ? 'active' : ''}><Icon size={16} /><span>{label}</span><ChevronRight size={14} /></Link>)}</nav>
      <section className="panel settings-content">
        {activeSection === 'profile' && <SettingsForm title="Profile settings" description="Your personal account information and display preferences." icon={<UserRound size={17} />} onSubmit={saveSection}><div className="settings-form-grid"><label>Full name <span className="required-mark">*</span><input name="fullName" defaultValue={settings.profile.fullName} required maxLength={100} /></label><label>Email address <span className="required-mark">*</span><input name="email" type="email" defaultValue={settings.profile.email} required maxLength={160} /></label><label>Phone number <input name="phone" type="tel" defaultValue={settings.profile.phone} maxLength={24} /></label><label>Profile image URL <span className="optional-label">Placeholder</span><input name="avatarUrl" defaultValue={settings.profile.avatarUrl} placeholder="https://…" /></label><label className="settings-full-row settings-check-row"><input type="checkbox" name="compactMode" defaultChecked={settings.profile.compactMode} /><span><strong>Compact display</strong><small>Use denser spacing where supported.</small></span></label></div><SaveButton /></SettingsForm>}
        {activeSection === 'business' && <SettingsForm title="Business information" description="Business identity and contact information for documents and workspace details." icon={<Building2 size={17} />} onSubmit={saveSection}><div className="settings-form-grid"><label>Business name <span className="required-mark">*</span><input name="name" defaultValue={settings.business.name} required maxLength={120} /></label><label>Business type<select name="type" defaultValue={settings.business.type}><option>Retail & Craft</option><option>Retail</option><option>Wholesale</option><option>Services</option><option>Food & Beverage</option><option>Manufacturing</option><option>Other</option></select></label><label>Business email<input name="email" type="email" defaultValue={settings.business.email} maxLength={160} /></label><label>Phone number<input name="phone" type="tel" defaultValue={settings.business.phone} maxLength={24} /></label><label className="settings-full-row">Business address<input name="address" defaultValue={settings.business.address} maxLength={200} /></label><label>GhanaPost GPS<input name="ghanaPostGps" defaultValue={settings.business.ghanaPostGps} maxLength={40} /></label><label>Country<input name="country" defaultValue={settings.business.country} maxLength={80} /></label><label className="settings-full-row">Business logo URL<input name="logoUrl" defaultValue={settings.business.logoUrl} onChange={(event) => setLogoPreview(event.currentTarget.value)} placeholder="https://… (preview only)" /></label>{(logoPreview || settings.business.logoUrl) && <div className="settings-logo-preview settings-full-row"><strong>Logo preview</strong><img src={logoPreview || settings.business.logoUrl} alt="Business logo preview" onError={(event) => { event.currentTarget.style.display = 'none' }} /><span>Preview only · use a publicly accessible image URL</span></div>}<label className="settings-full-row">Business description<textarea name="description" rows={3} defaultValue={settings.business.description} maxLength={500} /></label></div><SaveButton /></SettingsForm>}
        {activeSection === 'regional' && <SettingsForm title="Regional preferences" description="Choose display and regional defaults. Currency changes only display labels; it does not convert stored amounts." icon={<Globe2 size={17} />} onSubmit={saveSection}><div className="settings-form-grid"><label>Currency<select name="currency" defaultValue={settings.regional.currency}>{[['GHS','Ghana Cedi (GHS)'],['USD','US Dollar (USD)'],['GBP','Pound Sterling (GBP)'],['EUR','Euro (EUR)'],['NGN','Nigerian Naira (NGN)'],['KES','Kenyan Shilling (KES)']].map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Country<select name="country" defaultValue={settings.regional.country}>{['Ghana','Nigeria','Kenya','South Africa','United Kingdom','United States','Other'].map((country) => <option key={country}>{country}</option>)}</select></label><label>Timezone<select name="timezone" defaultValue={settings.regional.timezone}>{['Africa/Accra','Africa/Lagos','Africa/Nairobi','Africa/Johannesburg','Europe/London','America/New_York','UTC'].map((zone) => <option key={zone}>{zone}</option>)}</select></label><label>Date format<select name="dateFormat" defaultValue={settings.regional.dateFormat}><option>DD/MM/YYYY</option><option>MM/DD/YYYY</option><option>YYYY-MM-DD</option></select></label><label>Number format<select name="numberFormat" defaultValue={settings.regional.numberFormat}><option value="1,234.56">1,234.56</option><option value="1.234,56">1.234,56</option></select></label><div className="settings-preview-card"><small>Preview</small><strong>{formatSample(settings.regional.currency, 1234.56)}</strong><span>{formatSampleDate(new Date(), settings.regional.dateFormat)}</span></div></div><SaveButton /></SettingsForm>}
        {activeSection === 'tax' && <SettingsForm title="Tax settings" description="Configure tax labels and rates for future document workflows. Not tax advice or a compliance guarantee." icon={<Wallet size={17} />} onSubmit={saveSection}><div className="settings-form-grid"><label className="settings-full-row settings-check-row"><input type="checkbox" name="enabled" defaultChecked={settings.tax.enabled} /><span><strong>Enable tax configuration</strong><small>This setting does not alter completed sales or invoices.</small></span></label><label>Tax name<input name="name" defaultValue={settings.tax.name} placeholder="e.g. Sales tax" maxLength={60} /></label><label>Tax percentage<input name="percentage" type="number" min="0" max="100" step="0.01" defaultValue={settings.tax.percentage} /><small className="settings-hint">No tax rate is assumed. Confirm applicable rates with a qualified advisor.</small></label><label className="settings-full-row">Tax registration number<input name="registrationNumber" defaultValue={settings.tax.registrationNumber} maxLength={80} /></label><label className="settings-full-row">Additional settings<textarea name="additionalSettings" rows={3} defaultValue={settings.tax.additionalSettings} maxLength={500} placeholder="Optional notes about tax configuration" /></label></div><SaveButton /></SettingsForm>}
        {activeSection === 'documents' && <SettingsForm title="Invoice & receipt settings" description="Set defaults for business documents and review a live text preview." icon={<FileText size={17} />} onSubmit={saveSection}><div className="settings-form-grid"><label>Invoice prefix <span className="required-mark">*</span><input name="invoicePrefix" defaultValue={settings.documents.invoicePrefix} required maxLength={20} /></label><label>Default payment terms<select name="paymentTerms" defaultValue={settings.documents.paymentTerms}><option>Due on receipt</option><option>7 days</option><option>14 days</option><option>30 days</option><option>Custom</option></select></label><label>Business name<input name="businessName" defaultValue={settings.documents.businessName} maxLength={120} /></label><label>Business logo URL<input name="logoUrl" defaultValue={settings.documents.logoUrl} placeholder="https://…" /></label><label>Business email<input name="email" type="email" defaultValue={settings.documents.email} /></label><label>Business phone<input name="phone" type="tel" defaultValue={settings.documents.phone} /></label><label className="settings-full-row">Default invoice notes<textarea name="defaultInvoiceNotes" rows={2} defaultValue={settings.documents.defaultInvoiceNotes} /></label><label>Invoice footer<textarea name="invoiceFooter" rows={2} defaultValue={settings.documents.invoiceFooter} /></label><label>Receipt footer<textarea name="receiptFooter" rows={2} defaultValue={settings.documents.receiptFooter} /></label><div className="document-live-preview settings-full-row"><span>LIVE PREVIEW</span><strong>{settings.documents.businessName}</strong><small>{settings.documents.invoicePrefix || 'INVOICE'}-2026-001 · {settings.documents.paymentTerms}</small><p>{settings.documents.invoiceFooter || 'Invoice footer preview'}</p><p>{settings.documents.receiptFooter || 'Receipt footer preview'}</p></div></div><SaveButton /></SettingsForm>}
        {activeSection === 'notifications' && <SettingsPanel title="Notification preferences" description="Choose which in-app notifications you want to see." icon={<Bell size={17} />}><div className="settings-toggle-list">{notificationOptions.map(([key, title, detail]) => <ToggleRow key={key} title={title} detail={detail} checked={settings.notifications[key]} onChange={(checked) => updateNotification(key, checked)} />)}</div></SettingsPanel>}
        {activeSection === 'security' && <SettingsPanel title="Security preferences" description="Security controls are placeholders until authentication is implemented." icon={<LockKeyhole size={17} />}><div className="settings-security-list"><SettingsAction icon={<KeyRound size={16} />} title="Change password" detail="Password changes are not connected in this mock application." action="Configure" onClick={() => setDialog('password')} /><SettingsAction icon={<Globe2 size={16} />} title="Active sessions" detail="Review signed-in devices (placeholder)." action="View sessions" onClick={() => setDialog('sessions')} /><SettingsAction icon={<ShieldAlert size={16} />} title="Two-factor authentication" detail="Add an extra verification step (placeholder)." action="Set up" onClick={() => setDialog('twoFactor')} /><ToggleRow title="Login notifications" detail="Show a notification when a new login is detected." checked={settings.security.loginNotifications} onChange={(checked) => onSettingsChange((current) => ({ ...current, security: { loginNotifications: checked } }))} /></div></SettingsPanel>}
        {activeSection === 'data' && <SettingsPanel title="Data & account" description="These actions are placeholders. No account data will be exported, archived or removed." icon={<ShieldAlert size={17} />}><div className="settings-security-list"><SettingsAction icon={<FileText size={16} />} title="Export business data" detail="Prepare a mock data export request. No file is generated." action="Request export" onClick={() => setDialog('export')} /><SettingsAction icon={<Building2 size={16} />} title="Archive business" detail="Archiving is not connected and will not change access." action="Archive business" onClick={() => setDialog('archive')} danger /><SettingsAction icon={<Trash2 size={16} />} title="Delete account" detail="This destructive action is not connected in this mock interface." action="Delete account" onClick={() => setDialog('delete')} danger /></div><div className="settings-placeholder-note"><CircleHelp size={15} /> Account actions require backend support and explicit identity verification.</div></SettingsPanel>}
      </section>
    </div>
    {dialog && <SettingsDialog kind={dialog} onClose={() => setDialog(null)} onConfirm={dialog === 'delete' ? deleteAccount : dialog === 'archive' ? archiveBusiness : () => { const name = dialog; setDialog(null); onNotice(`${dialogLabel(name)} is a mock placeholder.`) }} />}
  </section>
}

const notificationOptions: Array<[keyof AppSettings['notifications'], string, string]> = [
  ['lowStock', 'Low-stock alerts', 'When products reach their configured threshold.'],
  ['newSales', 'New sales', 'When a sale is recorded in the workspace.'],
  ['invoiceDue', 'Invoice due reminders', 'Upcoming invoice payment due dates.'],
  ['overdueInvoices', 'Overdue invoices', 'When an unpaid invoice passes its due date.'],
  ['expenseActivity', 'Expense activity', 'When an expense is added or updated.'],
  ['teamInvitations', 'Team invitations', 'Invitation updates for your team.'],
  ['subscription', 'Subscription notifications', 'Plan and billing status reminders.'],
]

function SettingsForm({ title, description, icon, onSubmit, children }: { title: string; description: string; icon: ReactNode; onSubmit: (event: FormEvent<HTMLFormElement>) => void; children: ReactNode }) {
  return <form className="settings-section-form" onSubmit={onSubmit}><SettingsHeading title={title} description={description} icon={icon} />{children}</form>
}

function SettingsPanel({ title, description, icon, children }: { title: string; description: string; icon: ReactNode; children: ReactNode }) {
  return <div className="settings-section-form"><SettingsHeading title={title} description={description} icon={icon} />{children}</div>
}

function SettingsHeading({ title, description, icon }: { title: string; description: string; icon: ReactNode }) {
  return <div className="settings-content-heading"><span className="settings-heading-icon">{icon}</span><div><h2>{title}</h2><p>{description}</p></div></div>
}

function SaveButton() {
  return <div className="settings-submit-row"><span>Changes are stored locally in this browser.</span><button className="button button-primary"><Save size={14} /> Save changes</button></div>
}

function ToggleRow({ title, detail, checked, onChange }: { title: string; detail: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="settings-toggle-row"><span><strong>{title}</strong><small>{detail}</small></span><input type="checkbox" checked={checked} onChange={(event) => onChange(event.currentTarget.checked)} /><i aria-hidden="true" /></label>
}

function SettingsAction({ icon, title, detail, action, onClick, danger = false }: { icon: ReactNode; title: string; detail: string; action: string; onClick: () => void; danger?: boolean }) {
  return <div className={`settings-action-row${danger ? ' danger' : ''}`}><span className="settings-action-icon">{icon}</span><span className="settings-action-copy"><strong>{title}</strong><small>{detail}</small></span><button className={danger ? 'button button-danger' : 'button button-secondary'} onClick={onClick}>{action}</button></div>
}

type SettingsDialogKind = 'password' | 'sessions' | 'twoFactor' | 'export' | 'archive' | 'delete'

function SettingsDialog({ kind, onClose, onConfirm }: { kind: SettingsDialogKind; onClose: () => void; onConfirm: () => void }) {
  const destructive = kind === 'delete' || kind === 'archive'
  const title = kind === 'delete' ? 'Delete account?' : kind === 'archive' ? 'Archive business?' : dialogLabel(kind)
  const message = kind === 'delete' ? 'This mock action will not delete data. A real account deletion needs server-side identity checks and explicit confirmation.'
    : kind === 'archive' ? 'This mock action will not alter business access or records. Archive will be connected when backend account controls are available.'
      : `${dialogLabel(kind)} is an interface placeholder. No password, session, 2FA, or export operation will run.`
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal-shell compact-modal" role="dialog" aria-modal="true" aria-labelledby="settings-dialog-title"><div className="modal-heading"><span className={`modal-icon${destructive ? ' settings-danger-icon' : ''}`}>{destructive ? <ShieldAlert size={18} /> : <KeyRound size={18} />} </span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div><h2 id="settings-dialog-title">{title}</h2><p className="modal-description">{message}</p><div className="modal-actions"><button className="button button-secondary" onClick={onClose}>Close</button><button className={destructive ? 'button button-danger' : 'button button-primary'} onClick={onConfirm}>{destructive ? 'Confirm placeholder' : 'Understood'}</button></div></section></div>
}

function validEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function validPhone(value: string) {
  return /^[+\d\s().-]{7,24}$/.test(value) && value.replace(/\D/g, '').length >= 7
}

function formatSample(currency: CurrencyCode, amount: number) {
  return new Intl.NumberFormat('en-GH', { style: 'currency', currency, minimumFractionDigits: 2 }).format(amount)
}

function formatSampleDate(date: Date, format: DateFormat) {
  if (format === 'YYYY-MM-DD') return new Intl.DateTimeFormat('en-CA').format(date)
  const parts = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date).split('/')
  return format === 'MM/DD/YYYY' ? `${parts[1]}/${parts[0]}/${parts[2]}` : parts.join('/')
}

function dialogLabel(kind: string) {
  return ({ password: 'Password change', sessions: 'Active sessions', twoFactor: 'Two-factor authentication', export: 'Data export' } as Record<string, string>)[kind] ?? 'Settings action'
}
