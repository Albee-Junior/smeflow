import { useState, type FormEvent, type ReactNode } from 'react'
import { Archive, UserRound, X } from 'lucide-react'
import type { Customer, CustomerFormValues } from '../types/customer'

interface CustomerFormModalProps {
  customer: Customer | null
  onClose: () => void
  onSave: (values: CustomerFormValues) => boolean
}

export function CustomerFormModal({ customer, onClose, onSave }: CustomerFormModalProps) {
  const [errors, setErrors] = useState<Record<string, string>>({})

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const values: CustomerFormValues = {
      name: String(form.get('name') ?? '').trim(),
      type: String(form.get('type') ?? 'Individual') as CustomerFormValues['type'],
      phone: String(form.get('phone') ?? '').trim(),
      email: String(form.get('email') ?? '').trim(),
      address: String(form.get('address') ?? '').trim(),
      ghanaPostGps: String(form.get('ghanaPostGps') ?? '').trim(),
      businessName: String(form.get('businessName') ?? '').trim(),
      notesText: String(form.get('notes') ?? '').trim(),
    }
    const nextErrors: Record<string, string> = {}
    if (!values.name) nextErrors.name = 'Enter a customer name.'
    if (values.type !== 'Individual' && values.type !== 'Business') nextErrors.type = 'Choose a customer type.'
    if (!values.phone) nextErrors.phone = 'Enter a phone number.'
    else if (!/^[+\d\s().-]{7,24}$/.test(values.phone) || values.phone.replace(/\D/g, '').length < 7 || values.phone.replace(/\D/g, '').length > 15) nextErrors.phone = 'Enter a valid phone number, including country code if needed.'
    if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) nextErrors.email = 'Enter a valid email address.'
    if (values.type === 'Business' && !values.businessName) values.businessName = values.name
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length === 0) onSave(values)
  }

  return <ModalFrame onClose={onClose} title={customer ? 'Edit customer' : 'Add customer'}>
    <div className="modal-heading"><span className="modal-icon"><UserRound size={19} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={19} /></button></div>
    <h2>{customer ? 'Edit customer' : 'Add a customer'}</h2><p className="modal-description">{customer ? 'Update customer contact and business details.' : 'Add someone new to your customer directory.'}</p>
    <form className="relationship-form" onSubmit={submit} noValidate>
      <label className="relationship-full">Customer name <span className="required-mark">*</span><input name="name" required maxLength={100} defaultValue={customer?.name} placeholder="e.g. Ama Serwaa" />{errors.name && <small className="field-error">{errors.name}</small>}</label>
      <label>Customer type <span className="required-mark">*</span><select name="type" defaultValue={customer?.type ?? 'Individual'}><option>Individual</option><option>Business</option></select>{errors.type && <small className="field-error">{errors.type}</small>}</label>
      <label>Phone number <span className="required-mark">*</span><input name="phone" type="tel" required maxLength={24} defaultValue={customer?.phone} placeholder="e.g. +233 24 555 0182" />{errors.phone && <small className="field-error">{errors.phone}</small>}</label>
      <label>Email <span className="optional-label">Optional</span><input name="email" type="email" maxLength={160} defaultValue={customer?.email} placeholder="name@example.com" />{errors.email && <small className="field-error">{errors.email}</small>}</label>
      <label>Business name <span className="optional-label">Optional</span><input name="businessName" maxLength={120} defaultValue={customer?.businessName} placeholder="Business or shop name" /></label>
      <label className="relationship-full">Address <span className="optional-label">Optional</span><input name="address" maxLength={200} defaultValue={customer?.address} placeholder="City, region or street address" /></label>
      <label className="relationship-full">GhanaPost GPS <span className="optional-label">Optional</span><input name="ghanaPostGps" maxLength={30} defaultValue={customer?.ghanaPostGps} placeholder="e.g. GA-123-4567" /></label>
      <label className="relationship-full">Customer notes <span className="optional-label">Optional</span><textarea name="notes" maxLength={1000} rows={2} placeholder={customer ? 'Add a note to this customer profile' : 'Add helpful context about this customer'} /></label>
      <div className="modal-actions relationship-full"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary">{customer ? 'Save changes' : 'Add customer'}</button></div>
    </form>
  </ModalFrame>
}

export function CustomerArchiveDialog({ customer, onClose, onConfirm }: { customer: Customer; onClose: () => void; onConfirm: () => void }) {
  return <ModalFrame onClose={onClose} title="Archive customer">
    <div className="modal-heading"><span className="modal-icon archive-modal-icon"><Archive size={19} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={19} /></button></div>
    <h2>Archive this customer?</h2><p className="modal-description">“{customer.name}” will be hidden from your active directory. Existing sales and payment history will remain available.</p>
    <div className="modal-actions"><button className="button button-secondary" onClick={onClose}>Keep customer</button><button className="button button-danger" onClick={onConfirm}>Archive customer</button></div>
  </ModalFrame>
}

function ModalFrame({ children, onClose, title }: { children: ReactNode; onClose: () => void; title: string }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="action-modal relationship-modal" role="dialog" aria-modal="true" aria-label={title} onKeyDown={(event) => { if (event.key === 'Escape') onClose() }}>{children}</section>
  </div>
}
