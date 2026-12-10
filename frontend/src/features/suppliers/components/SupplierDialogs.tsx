import { useState, type FormEvent, type ReactNode } from 'react'
import { Archive, Truck, X } from 'lucide-react'
import type { Supplier, SupplierFormValues } from '../types/supplier'

export function SupplierFormModal({ supplier, onClose, onSave }: { supplier: Supplier | null; onClose: () => void; onSave: (values: SupplierFormValues) => boolean }) {
  const [errors, setErrors] = useState<Record<string, string>>({})

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const values: SupplierFormValues = {
      name: String(form.get('name') ?? '').trim(),
      contactPerson: String(form.get('contactPerson') ?? '').trim(),
      phone: String(form.get('phone') ?? '').trim(),
      email: String(form.get('email') ?? '').trim(),
      address: String(form.get('address') ?? '').trim(),
      ghanaPostGps: String(form.get('ghanaPostGps') ?? '').trim(),
      notesText: String(form.get('notes') ?? '').trim(),
    }
    const nextErrors: Record<string, string> = {}
    if (!values.name) nextErrors.name = 'Enter a supplier or business name.'
    if (!values.contactPerson) nextErrors.contactPerson = 'Enter the primary contact person.'
    if (!values.phone) nextErrors.phone = 'Enter a phone number.'
    else if (!/^[+\d\s().-]{7,24}$/.test(values.phone) || values.phone.replace(/\D/g, '').length < 7 || values.phone.replace(/\D/g, '').length > 15) nextErrors.phone = 'Enter a valid phone number, including country code if needed.'
    if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) nextErrors.email = 'Enter a valid email address.'
    setErrors(nextErrors)
    if (!Object.keys(nextErrors).length) onSave(values)
  }

  return <ModalFrame onClose={onClose} title={supplier ? 'Edit supplier' : 'Add supplier'}>
    <div className="modal-heading"><span className="modal-icon"><Truck size={19} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={19} /></button></div>
    <h2>{supplier ? 'Edit supplier' : 'Add a supplier'}</h2><p className="modal-description">{supplier ? 'Update the supplier’s contact details.' : 'Add a trusted supplier to your network.'}</p>
    <form className="relationship-form" onSubmit={submit} noValidate>
      <label className="relationship-full">Supplier or business name <span className="required-mark">*</span><input name="name" required maxLength={120} defaultValue={supplier?.name} placeholder="e.g. Northern Shea Collective" />{errors.name && <small className="field-error">{errors.name}</small>}</label>
      <label>Contact person <span className="required-mark">*</span><input name="contactPerson" required maxLength={100} defaultValue={supplier?.contactPerson} placeholder="e.g. Mariam Yakubu" />{errors.contactPerson && <small className="field-error">{errors.contactPerson}</small>}</label>
      <label>Phone number <span className="required-mark">*</span><input name="phone" type="tel" required maxLength={24} defaultValue={supplier?.phone} placeholder="e.g. +233 20 495 3310" />{errors.phone && <small className="field-error">{errors.phone}</small>}</label>
      <label>Email <span className="optional-label">Optional</span><input name="email" type="email" maxLength={160} defaultValue={supplier?.email} placeholder="orders@example.com" />{errors.email && <small className="field-error">{errors.email}</small>}</label>
      <label>Business address <span className="optional-label">Optional</span><input name="address" maxLength={200} defaultValue={supplier?.address} placeholder="City, region or street address" /></label>
      <label>GhanaPost GPS <span className="optional-label">Optional</span><input name="ghanaPostGps" maxLength={30} defaultValue={supplier?.ghanaPostGps} placeholder="e.g. NT-001-4450" /></label>
      <label className="relationship-full">Supplier notes <span className="optional-label">Optional</span><textarea name="notes" maxLength={1000} rows={2} placeholder={supplier ? 'Add a note to this supplier profile' : 'Add delivery or account details'} /></label>
      <div className="modal-actions relationship-full"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary">{supplier ? 'Save changes' : 'Add supplier'}</button></div>
    </form>
  </ModalFrame>
}

export function SupplierArchiveDialog({ supplier, onClose, onConfirm }: { supplier: Supplier; onClose: () => void; onConfirm: () => void }) {
  return <ModalFrame onClose={onClose} title="Archive supplier">
    <div className="modal-heading"><span className="modal-icon archive-modal-icon"><Archive size={19} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={19} /></button></div>
    <h2>Archive this supplier?</h2><p className="modal-description">“{supplier.name}” will be hidden from your active supplier list. Products and historical purchase records will be preserved.</p>
    <div className="modal-actions"><button className="button button-secondary" onClick={onClose}>Keep supplier</button><button className="button button-danger" onClick={onConfirm}>Archive supplier</button></div>
  </ModalFrame>
}

function ModalFrame({ children, onClose, title }: { children: ReactNode; onClose: () => void; title: string }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="action-modal relationship-modal" role="dialog" aria-modal="true" aria-label={title} onKeyDown={(event) => { if (event.key === 'Escape') onClose() }}>{children}</section>
  </div>
}
