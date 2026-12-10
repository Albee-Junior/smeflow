import { useMemo, useState, type FormEvent } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CalendarDays, Check, ChevronLeft, ChevronRight, CircleDollarSign, Download, FileText, Plus, Printer, Search, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatCurrency } from '../../../utils/formatCurrency'
import type { Customer } from '../../customers/types/customer'
import type { Product } from '../../../types/products'
import type { Invoice, InvoiceFormValues, InvoiceItem, InvoicePayment } from '../types/invoice'
import { getInvoiceStatus } from '../types/invoice'
import { SMEFlowMark } from '../../../components/SMEFlowMark'

interface InvoicesPageProps {
  invoices: Invoice[]
  onInvoicesChange: (invoices: Invoice[] | ((current: Invoice[]) => Invoice[])) => void
  customers: Customer[]
  products: Product[]
  onNotice: (message: string) => void
}

const methods = ['Cash', 'Mobile Money', 'Bank Transfer'] as const
const today = () => new Date().toISOString().slice(0, 10)

export function InvoicesPage({ invoices, onInvoicesChange, customers, products, onNotice }: InvoicesPageProps) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [sort, setSort] = useState('Newest first')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [modal, setModal] = useState<'create' | 'detail' | 'payment' | null>(null)
  const [selected, setSelected] = useState<Invoice | null>(null)
  const [invoiceToCancel, setInvoiceToCancel] = useState<Invoice | null>(null)
  const pageSize = 8
  const live = useMemo(() => invoices.map((invoice): Invoice => ({ ...invoice, status: getInvoiceStatus(invoice) })), [invoices])
  const visible = useMemo(() => live.filter((invoice) => {
    const text = `${invoice.number} ${invoice.customerName}`.toLocaleLowerCase()
    return (!query || text.includes(query.toLocaleLowerCase()))
      && (statusFilter === 'All statuses' || invoice.status === statusFilter)
      && (!from || invoice.issueDate >= from)
      && (!to || invoice.issueDate <= to)
  }).sort((a, b) => sort === 'Oldest first' ? a.issueDate.localeCompare(b.issueDate) : sort === 'Amount: high to low' ? b.total - a.total : sort === 'Amount: low to high' ? a.total - b.total : b.issueDate.localeCompare(a.issueDate)), [live, query, statusFilter, from, to, sort])
  const pages = Math.max(1, Math.ceil(visible.length / pageSize))
  const pageItems = visible.slice((page - 1) * pageSize, page * pageSize)
  const active = live.filter((invoice) => invoice.status !== 'Cancelled')
  const totals = {
    total: active.reduce((sum, invoice) => sum + invoice.total, 0),
    paid: active.filter((invoice) => invoice.status === 'Paid').reduce((sum, invoice) => sum + invoice.total, 0),
    outstanding: active.filter((invoice) => invoice.status !== 'Draft').reduce((sum, invoice) => sum + Math.max(0, invoice.total - invoice.amountPaid), 0),
    overdue: active.filter((invoice) => invoice.status === 'Overdue').reduce((sum, invoice) => sum + Math.max(0, invoice.total - invoice.amountPaid), 0),
  }
  const chart = useMemo(() => buildInvoiceTrend(visible), [visible])

  function createInvoice(values: InvoiceFormValues) {
    const customer = customers.find((item) => item.id === values.customerId)
    if (!customer) {
      onNotice('Select a customer that still exists.')
      return false
    }
    if (!values.items.length || values.items.some((item) => !item.description.trim() || !Number.isInteger(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.unitPrice) || item.unitPrice < 0)) {
      onNotice('Add valid invoice line items before saving.')
      return false
    }
    const subtotal = cents(values.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0))
    const discount = values.discountType === 'percentage' ? subtotal * values.discountValue / 100 : values.discountValue
    const discountAmount = cents(Math.min(subtotal, Math.max(0, discount)))
    const taxAmount = cents(Math.max(0, values.taxAmount))
    const total = cents(subtotal - discountAmount + taxAmount)
    if (!values.issueDate || !values.dueDate || values.dueDate < values.issueDate || values.discountValue < 0 || (values.discountType === 'percentage' && values.discountValue > 100) || (values.discountType === 'fixed' && values.discountValue > subtotal)) {
      onNotice('Review invoice dates, discount and totals.')
      return false
    }
    const nextNumber = makeInvoiceNumber(invoices)
    const invoice: Invoice = {
      ...values,
      id: crypto.randomUUID(),
      number: nextNumber,
      customerName: customer.name,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      subtotal,
      discountAmount,
      taxAmount,
      total,
      amountPaid: 0,
      payments: [],
      createdAt: new Date().toISOString(),
    }
    onInvoicesChange((current) => [invoice, ...current])
    onNotice(`${nextNumber} created.`)
    setModal(null)
    return true
  }

  function recordPayment(invoice: Invoice, amount: number, method: InvoicePayment['method'], reference: string, date: string) {
    const balance = cents(invoice.total - invoice.amountPaid)
    if (invoice.status === 'Draft' || invoice.status === 'Cancelled' || !Number.isFinite(amount) || amount <= 0 || amount > balance || !date) {
      onNotice('Payment must be greater than zero and no more than the remaining balance.')
      return false
    }
    const payment: InvoicePayment = { id: crypto.randomUUID(), amount: cents(amount), method, reference, date }
    onInvoicesChange((current) => current.map((item) => item.id === invoice.id ? { ...item, amountPaid: cents(item.amountPaid + payment.amount), payments: [...item.payments, payment] } : item))
    onNotice(`${formatCurrency(payment.amount)} payment recorded for ${invoice.number}.`)
    setModal(null)
    return true
  }

  function setInvoiceStatus(invoice: Invoice, status: Invoice['status']) {
    if (status === 'Cancelled' && invoice.amountPaid > 0) {
      onNotice('Invoices with recorded payments cannot be cancelled. Record a refund or adjust the payment first.')
      return
    }
    onInvoicesChange((current) => current.map((item) => item.id === invoice.id ? { ...item, status } : item))
    onNotice(`Invoice ${invoice.number} marked ${status.toLowerCase()}.`)
  }

  function confirmCancelInvoice() {
    if (!invoiceToCancel || invoiceToCancel.amountPaid > 0) return
    onInvoicesChange((current) => current.map((invoice) => invoice.id === invoiceToCancel.id ? { ...invoice, status: 'Cancelled' } : invoice))
    onNotice(`Invoice ${invoiceToCancel.number} cancelled.`)
    if (selected?.id === invoiceToCancel.id) setModal(null)
    setSelected(null)
    setInvoiceToCancel(null)
  }

  function exportCsv() {
    const rows = [['Invoice', 'Customer', 'Issue date', 'Due date', 'Total', 'Paid', 'Outstanding', 'Status'], ...visible.map((invoice) => [invoice.number, invoice.customerName, invoice.issueDate, invoice.dueDate, invoice.total.toFixed(2), invoice.amountPaid.toFixed(2), Math.max(0, invoice.total - invoice.amountPaid).toFixed(2), invoice.status])]
    downloadCsv('smeflow-invoices.csv', rows)
  }

  return <section className="business-module-page">
    <div className="page-heading module-heading"><div><p className="eyebrow">BUSINESS MANAGEMENT</p><h1>Invoices</h1><p className="page-subtitle">Create professional invoices and track customer collections.</p></div><button className="button button-primary" onClick={() => setModal('create')}><Plus size={16} /> Create invoice</button></div>
    <div className="module-metric-grid">
      <ModuleMetric label="Total invoices" value={String(active.length)} detail={formatCurrency(totals.total)} icon={FileText} />
      <ModuleMetric label="Paid invoices" value={String(active.filter((invoice) => invoice.status === 'Paid').length)} detail={formatCurrency(totals.paid)} icon={Check} />
      <ModuleMetric label="Outstanding invoices" value={String(active.filter((invoice) => invoice.total > invoice.amountPaid).length)} detail={formatCurrency(totals.outstanding)} icon={CircleDollarSign} />
      <ModuleMetric label="Overdue invoices" value={String(active.filter((invoice) => invoice.status === 'Overdue').length)} detail={formatCurrency(totals.overdue)} icon={CalendarDays} />
    </div>
    <section className="panel module-chart-panel invoice-chart-panel"><div className="panel-header"><div><h2>Invoice activity</h2><p>Issued invoice value and collections over time</p></div><span className="module-chart-total">{formatCurrency(totals.total)}</span></div>
      {chart.some((point) => point.issued || point.collected) ? <ResponsiveContainer width="100%" height={230}><AreaChart data={chart} margin={{ top: 16, right: 12, left: 0, bottom: 0 }}><defs><linearGradient id="invoiceIssuedFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#60a5fa" stopOpacity={0.28} /><stop offset="100%" stopColor="#60a5fa" stopOpacity={0} /></linearGradient><linearGradient id="invoiceCollectedFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#34d399" stopOpacity={0.2} /><stop offset="100%" stopColor="#34d399" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#28364a" vertical={false} /><XAxis dataKey="day" tick={{ fill: '#8fa0b7', fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#8fa0b7', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(value: number) => `₵${value}`} /><Tooltip formatter={(value) => formatCurrency(Number(value ?? 0))} contentStyle={{ background: '#101827', border: '1px solid #334155', borderRadius: 8, color: '#e2e8f0' }} /><Area type="monotone" dataKey="issued" name="Invoice total" stroke="#60a5fa" fill="url(#invoiceIssuedFill)" strokeWidth={2} /><Area type="monotone" dataKey="collected" name="Collections" stroke="#34d399" fill="url(#invoiceCollectedFill)" strokeWidth={2} /></AreaChart></ResponsiveContainer> : <ModuleEmpty message="No invoice activity to chart yet." />}
    </section>
    <section className="panel module-list-panel">
      <div className="module-list-heading"><div><h2>Invoice directory <span className="product-count">{visible.length}</span></h2><p>Invoices and balances are linked to customer records.</p></div><button className="button button-secondary" onClick={exportCsv}><Download size={15} /> Export CSV</button></div>
      <div className="module-toolbar"><label className="product-search"><Search size={16} /><input value={query} onChange={(event) => { setQuery(event.currentTarget.value); setPage(1) }} placeholder="Search invoice or customer..." aria-label="Search invoices" /></label><div className="module-filter-row"><select className="filter-select" aria-label="Filter invoices by status" value={statusFilter} onChange={(event) => { setStatusFilter(event.currentTarget.value); setPage(1) }}><option>All statuses</option>{['Draft', 'Sent', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled'].map((status) => <option key={status}>{status}</option>)}</select><select className="filter-select" aria-label="Sort invoices" value={sort} onChange={(event) => setSort(event.currentTarget.value)}><option>Newest first</option><option>Oldest first</option><option>Amount: high to low</option><option>Amount: low to high</option></select></div></div>
      <div className="module-date-filter"><label>Issued from <input type="date" value={from} onChange={(event) => { setFrom(event.currentTarget.value); setPage(1) }} /></label><label>To <input type="date" value={to} onChange={(event) => { setTo(event.currentTarget.value); setPage(1) }} /></label></div>
      <div className="relationship-table-scroll"><table className="relationship-table module-table invoice-table"><thead><tr><th>Invoice number</th><th>Customer</th><th>Issue date</th><th>Due date</th><th>Total</th><th>Paid</th><th>Outstanding</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {pageItems.map((invoice) => <tr key={invoice.id}><td><button className="table-primary-button" onClick={() => { setSelected(invoice); setModal('detail') }}>{invoice.number}</button>{invoice.referenceNumber && <small className="table-subtext">{invoice.referenceNumber}</small>}</td><td><Link className="relationship-primary-link" to={`/customers/${invoice.customerId}`}>{invoice.customerName}</Link></td><td>{formatShortDate(invoice.issueDate)}</td><td>{formatShortDate(invoice.dueDate)}</td><td className="relationship-financial">{formatCurrency(invoice.total)}</td><td>{formatCurrency(invoice.amountPaid)}</td><td className={invoice.total > invoice.amountPaid ? 'relationship-balance-due' : 'relationship-financial'}>{formatCurrency(Math.max(0, invoice.total - invoice.amountPaid))}</td><td><span className={`relationship-status-badge ${invoice.status === 'Paid' ? 'active' : invoice.status === 'Overdue' ? 'danger' : invoice.status === 'Cancelled' ? 'archived' : 'partial'}`}>{invoice.status}</span></td><td><div className="module-row-actions"><button className="row-action" aria-label={`View ${invoice.number}`} onClick={() => { setSelected(invoice); setModal('detail') }}><FileText size={14} /></button>{!['Cancelled', 'Draft'].includes(invoice.status) && invoice.total > invoice.amountPaid && <button className="row-action" aria-label={`Record payment for ${invoice.number}`} onClick={() => { setSelected(invoice); setModal('payment') }}><CircleDollarSign size={14} /></button>}{invoice.amountPaid === 0 && !['Cancelled', 'Paid'].includes(invoice.status) && <button className="row-action danger-action" aria-label={`Cancel ${invoice.number}`} onClick={() => setInvoiceToCancel(invoice)}><X size={14} /></button>}</div></td></tr>)}
      </tbody></table>{!visible.length && <ModuleEmpty message="No invoices match these filters." />}</div>
      {visible.length > pageSize && <div className="module-pagination"><span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, visible.length)} of {visible.length}</span><button aria-label="Previous page" disabled={page === 1} onClick={() => setPage((current) => current - 1)}><ChevronLeft size={16} /></button><strong>{page} / {pages}</strong><button aria-label="Next page" disabled={page === pages} onClick={() => setPage((current) => current + 1)}><ChevronRight size={16} /></button></div>}
    </section>
    {modal === 'create' && <InvoiceEditorModal customers={customers.filter((customer) => customer.status === 'Active')} products={products.filter((product) => !product.archived)} onClose={() => setModal(null)} onSave={createInvoice} />}
    {modal === 'detail' && selected && <InvoiceDetailModal invoice={{ ...selected, status: getInvoiceStatus(selected) }} onClose={() => setModal(null)} onPay={() => setModal('payment')} onStatus={(status) => status === 'Cancelled' ? setInvoiceToCancel(selected) : setInvoiceStatus(selected, status)} />}
    {modal === 'payment' && selected && <InvoicePaymentModal invoice={selected} onClose={() => setModal(null)} onSave={(amount, method, reference, date) => recordPayment(selected, amount, method, reference, date)} />}
    {invoiceToCancel && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setInvoiceToCancel(null) }}><section className="modal-shell compact-modal" role="dialog" aria-modal="true" aria-labelledby="cancel-invoice-title"><h2 id="cancel-invoice-title">Cancel invoice?</h2><p className="modal-description">{invoiceToCancel.number} will be marked cancelled and excluded from active receivables and reports. This action preserves the invoice history.</p><div className="modal-actions"><button className="button button-secondary" onClick={() => setInvoiceToCancel(null)}>Keep invoice</button><button className="button button-danger" onClick={confirmCancelInvoice}>Cancel invoice</button></div></section></div>}
  </section>
}

function InvoiceEditorModal({ customers, products, onClose, onSave }: { customers: Customer[]; products: Product[]; onClose: () => void; onSave: (values: InvoiceFormValues) => boolean }) {
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '')
  const [items, setItems] = useState<InvoiceItem[]>([{ id: crypto.randomUUID(), productId: null, description: '', quantity: 1, unitPrice: 0 }])
  const [discountType, setDiscountType] = useState<InvoiceFormValues['discountType']>(null)
  const [error, setError] = useState('')
  const customer = customers.find((item) => item.id === customerId)
  const subtotal = cents(items.reduce((sum, item) => sum + item.quantity * cents(item.unitPrice), 0))
  const formId = 'invoice-editor-form'
  function updateItem(id: string, update: Partial<InvoiceItem>) {
    setItems((current) => current.map((item) => item.id === id ? { ...item, ...update } : item))
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const discountValue = Number(form.get('discountValue') || 0)
    const taxAmount = Number(form.get('taxAmount') || 0)
    const issueDate = String(form.get('issueDate') ?? '')
    const dueDate = String(form.get('dueDate') ?? '')
    if (!customerId || !items.length || items.some((item) => !item.description.trim() || !Number.isInteger(item.quantity) || item.quantity < 1 || !Number.isFinite(item.unitPrice) || item.unitPrice < 0)) {
      setError('Select a customer and enter a description, positive quantity and valid unit price for each line.')
      return
    }
    if (!issueDate || !dueDate || dueDate < issueDate || !Number.isFinite(discountValue) || discountValue < 0 || !Number.isFinite(taxAmount) || taxAmount < 0 || (discountType === 'percentage' && discountValue > 100) || (discountType === 'fixed' && discountValue > subtotal)) {
      setError('Check invoice dates, discount and optional tax amount.')
      return
    }
    const ok = onSave({
      customerId,
      issueDate,
      dueDate,
      paymentTerms: String(form.get('paymentTerms') ?? 'Due on receipt'),
      referenceNumber: String(form.get('referenceNumber') ?? '').trim(),
      items: items.map((item) => ({ ...item, quantity: Math.trunc(item.quantity), unitPrice: cents(item.unitPrice) })),
      discountType,
      discountValue,
      taxAmount,
      taxLabel: String(form.get('taxLabel') ?? '').trim(),
      amountPaid: 0,
      status: String(form.get('status') ?? 'Sent') as 'Draft' | 'Sent',
      notes: String(form.get('notes') ?? '').trim(),
      paymentInstructions: String(form.get('paymentInstructions') ?? '').trim(),
      terms: String(form.get('terms') ?? '').trim(),
    })
    if (!ok) setError('Could not save this invoice. Review customer and line item details.')
  }
  return <div className="modal-backdrop invoice-editor-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal-shell invoice-editor-shell" role="dialog" aria-modal="true" aria-labelledby="invoice-editor-title"><div className="modal-heading"><span className="modal-icon"><FileText size={18} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div><h2 id="invoice-editor-title">Create invoice</h2><p className="modal-description">Invoice numbers are generated automatically. Prices are saved as a historical snapshot.</p>
    <form id={formId} className="relationship-form invoice-editor-form" onSubmit={submit}>
      <label>Customer <span className="required-mark">*</span><select value={customerId} onChange={(event) => setCustomerId(event.currentTarget.value)} required><option value="">Select customer</option>{customers.map((item) => <option key={item.id} value={item.id}>{item.name}{item.businessName ? ` · ${item.businessName}` : ''}</option>)}</select></label>
      <div className="invoice-customer-contact">{customer ? <><strong>{customer.name}</strong><span>{customer.email || 'No email'} · {customer.phone}</span></> : <span>Select a customer to see contact details.</span>}</div>
      <label>Issue date <span className="required-mark">*</span><input name="issueDate" type="date" defaultValue={today()} required /></label>
      <label>Due date <span className="required-mark">*</span><input name="dueDate" type="date" defaultValue={dayOffset(14)} required /></label>
      <label>Payment terms<select name="paymentTerms" defaultValue="14 days"><option>Due on receipt</option><option>7 days</option><option>14 days</option><option>30 days</option><option>Custom</option></select></label>
      <label>Reference number <span className="optional-label">Optional</span><input name="referenceNumber" maxLength={80} /></label>
      <div className="relationship-full invoice-items-editor"><div className="invoice-section-head"><h3>Line items</h3><button type="button" className="button button-secondary button-small" onClick={() => setItems((current) => [...current, { id: crypto.randomUUID(), productId: null, description: '', quantity: 1, unitPrice: 0 }])}><Plus size={14} /> Add item</button></div>
        {items.map((item) => <div className="invoice-line-editor" key={item.id}><select aria-label="Select product" value={item.productId ?? ''} onChange={(event) => { const product = products.find((candidate) => candidate.id === event.currentTarget.value); updateItem(item.id, product ? { productId: product.id, description: product.name, unitPrice: product.sellingPrice } : { productId: null }) }}><option value="">Custom item…</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {formatCurrency(product.sellingPrice)}</option>)}</select><input aria-label="Item description" value={item.description} onChange={(event) => updateItem(item.id, { description: event.currentTarget.value })} placeholder="Description" maxLength={120} /><input aria-label="Quantity" type="number" min="1" step="1" value={item.quantity} onChange={(event) => updateItem(item.id, { quantity: Number(event.currentTarget.value) })} /><input aria-label="Unit price" type="number" min="0" step="0.01" value={item.unitPrice} onChange={(event) => updateItem(item.id, { unitPrice: Number(event.currentTarget.value) })} /><strong>{formatCurrency(cents(item.quantity * cents(item.unitPrice) || 0))}</strong><button type="button" className="row-action danger-action" aria-label="Remove line item" disabled={items.length === 1} onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}><X size={14} /></button></div>)}
        <div className="invoice-subtotal-row"><span>Subtotal</span><strong>{formatCurrency(subtotal)}</strong></div>
      </div>
      <label>Discount type<select value={discountType ?? ''} onChange={(event) => setDiscountType((event.currentTarget.value || null) as InvoiceFormValues['discountType'])}><option value="">No discount</option><option value="fixed">Fixed amount</option><option value="percentage">Percentage</option></select></label>
      <label>Discount value<input name="discountValue" type="number" min="0" max={discountType === 'percentage' ? 100 : undefined} step="0.01" defaultValue={0} /></label>
      <label>Optional tax amount (GH₵)<input name="taxAmount" type="number" min="0" step="0.01" defaultValue={0} /></label>
      <label>Tax label <span className="optional-label">Optional, no rate assumed</span><input name="taxLabel" maxLength={40} placeholder="e.g. Tax (configured)" /></label>
      <label>Invoice status<select name="status"><option>Sent</option><option>Draft</option></select></label>
      <label>Customer-facing notes <span className="optional-label">Optional</span><input name="notes" maxLength={500} /></label>
      <label className="relationship-full">Payment instructions <span className="optional-label">Optional</span><textarea name="paymentInstructions" rows={2} maxLength={500} /></label>
      <label className="relationship-full">Terms and conditions <span className="optional-label">Optional</span><textarea name="terms" rows={2} maxLength={1000} /></label>
      {error && <p className="field-error relationship-full">{error}</p>}
    </form>
    <div className="invoice-editor-footer"><span>Tax is optional and is never calculated automatically.</span><div className="modal-actions"><button className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary" type="submit" form={formId}>Save invoice</button></div></div>
    </section></div>
}

function InvoicePaymentModal({ invoice, onClose, onSave }: { invoice: Invoice; onClose: () => void; onSave: (amount: number, method: InvoicePayment['method'], reference: string, date: string) => boolean }) {
  const [error, setError] = useState('')
  const due = cents(invoice.total - invoice.amountPaid)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const amount = Number(form.get('amount'))
    if (!Number.isFinite(amount) || amount <= 0 || amount > due) {
      setError(`Enter a payment between GH₵ 0.01 and ${formatCurrency(due)}.`)
      return
    }
    if (!onSave(amount, String(form.get('method')) as InvoicePayment['method'], String(form.get('reference') ?? '').trim(), String(form.get('date') ?? ''))) setError('Could not record this payment.')
  }
  return <div className="modal-backdrop"><section className="modal-shell module-modal" role="dialog" aria-modal="true" aria-labelledby="invoice-payment-title"><div className="modal-heading"><span className="modal-icon"><CircleDollarSign size={18} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div><h2 id="invoice-payment-title">Record invoice payment</h2><p className="modal-description">{invoice.number} · Balance {formatCurrency(due)}</p><form className="relationship-form" onSubmit={submit}><label>Amount (GH₵) <span className="required-mark">*</span><input name="amount" type="number" min="0.01" max={due} step="0.01" required /></label><label>Payment method<select name="method">{methods.map((method) => <option key={method}>{method}</option>)}</select></label><label>Payment date<input name="date" type="date" defaultValue={today()} required /></label><label>Payment reference<input name="reference" maxLength={80} /></label>{error && <p className="field-error relationship-full">{error}</p>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary">Record payment</button></div></form></section></div>
}

function InvoiceDetailModal({ invoice, onClose, onPay, onStatus }: { invoice: Invoice; onClose: () => void; onPay: () => void; onStatus: (status: Invoice['status']) => void }) {
  const outstanding = Math.max(0, invoice.total - invoice.amountPaid)
  return <div className="modal-backdrop invoice-detail-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal-shell invoice-document-shell" role="dialog" aria-modal="true" aria-labelledby="invoice-doc-title">
    <div className="invoice-document-actions"><span>Invoice preview · {invoice.status}</span><div><button className="button button-secondary" onClick={() => window.print()}><Printer size={15} /> Print / Save PDF</button><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div></div>
    <article className="invoice-document">
      <header className="invoice-doc-header"><div><SMEFlowMark className="invoice-brand-mark" /><div><strong>SMEFlow</strong><small>Akosua’s Crafts</small></div></div><div className="invoice-doc-business"><strong>Akosua’s Crafts</strong><span>14 Oxford Street, Osu, Accra, Ghana</span><span>+233 24 555 0182 · hello@akosuas-crafts.example</span><span>TIN: C0012345678</span></div></header>
      <div className="invoice-doc-title-row"><div><p>INVOICE</p><h2 id="invoice-doc-title">{invoice.number}</h2></div><span className={`relationship-status-badge ${invoice.status === 'Paid' ? 'active' : invoice.status === 'Overdue' ? 'danger' : 'partial'}`}>{invoice.status}</span></div>
      <div className="invoice-doc-info"><div><small>BILL TO</small><strong>{invoice.customerName}</strong>{invoice.customerEmail && <span>{invoice.customerEmail}</span>}<span>{invoice.customerPhone}</span></div><div><small>INVOICE DETAILS</small><span>Issue date · {formatShortDate(invoice.issueDate)}</span><span>Due date · {formatShortDate(invoice.dueDate)}</span><span>Terms · {invoice.paymentTerms}</span>{invoice.referenceNumber && <span>Reference · {invoice.referenceNumber}</span>}</div></div>
      <table className="invoice-doc-table"><thead><tr><th>Description</th><th>Qty</th><th>Unit price</th><th>Line total</th></tr></thead><tbody>{invoice.items.map((item) => <tr key={item.id}><td>{item.description}</td><td>{item.quantity}</td><td>{formatCurrency(item.unitPrice)}</td><td>{formatCurrency(item.quantity * item.unitPrice)}</td></tr>)}</tbody></table>
      <div className="invoice-doc-total"><div><span>Subtotal</span><strong>{formatCurrency(invoice.subtotal)}</strong></div>{invoice.discountAmount > 0 && <div><span>Discount</span><strong>−{formatCurrency(invoice.discountAmount)}</strong></div>}{invoice.taxAmount > 0 && <div><span>{invoice.taxLabel || 'Tax'}</span><strong>{formatCurrency(invoice.taxAmount)}</strong></div>}<div className="invoice-doc-grand"><span>Total</span><strong>{formatCurrency(invoice.total)}</strong></div><div><span>Amount paid</span><strong>{formatCurrency(invoice.amountPaid)}</strong></div><div className="invoice-doc-balance"><span>Balance due</span><strong>{formatCurrency(outstanding)}</strong></div></div>
      {invoice.paymentInstructions && <section className="invoice-doc-note"><strong>Payment instructions</strong><p>{invoice.paymentInstructions}</p></section>}{invoice.notes && <section className="invoice-doc-note"><strong>Note</strong><p>{invoice.notes}</p></section>}{invoice.terms && <section className="invoice-doc-note"><strong>Terms and conditions</strong><p>{invoice.terms}</p></section>}
      <footer className="invoice-doc-footer">Thank you for your business.</footer>
    </article>
    <div className="invoice-modal-bottom">{invoice.payments.length > 0 && <span>{invoice.payments.length} payment{invoice.payments.length === 1 ? '' : 's'} recorded</span>}<div>{!['Cancelled', 'Draft'].includes(invoice.status) && invoice.amountPaid < invoice.total && <button className="button button-primary" onClick={onPay}><CircleDollarSign size={15} /> Record payment</button>}{invoice.status === 'Draft' && <button className="button button-secondary" onClick={() => onStatus('Sent')}>Mark as sent</button>}{invoice.amountPaid === 0 && !['Cancelled', 'Paid'].includes(invoice.status) && <button className="button button-danger" onClick={() => onStatus('Cancelled')}>Cancel invoice</button>}</div></div>
    {invoice.payments.length > 0 && <div className="invoice-payment-history"><strong>Payment history</strong>{invoice.payments.map((payment) => <div key={payment.id}><span>{formatShortDate(payment.date)} · {payment.method}<small>{payment.reference || 'No reference'}</small></span><b>{formatCurrency(payment.amount)}</b></div>)}</div>}
  </section></div>
}

function ModuleMetric({ label, value, detail, icon: Icon }: { label: string; value: string; detail: string; icon: typeof FileText }) {
  return <article className="metric-card module-metric-card"><span className="module-metric-icon"><Icon size={17} /></span><small>{label}</small><strong>{value}</strong><span>{detail}</span></article>
}

function ModuleEmpty({ message }: { message: string }) {
  return <div className="module-empty"><span><FileText size={18} /></span><strong>{message}</strong></div>
}

function buildInvoiceTrend(invoices: Invoice[]) {
  const points = new Map<string, { issued: number; collected: number }>()
  for (const invoice of invoices.filter((item) => item.status !== 'Cancelled')) {
    const key = invoice.issueDate.slice(0, 7)
    const point = points.get(key) ?? { issued: 0, collected: 0 }
    point.issued += invoice.total
    point.collected += invoice.payments.reduce((sum, payment) => sum + payment.amount, 0)
    points.set(key, point)
  }
  return [...points].sort(([a], [b]) => a.localeCompare(b)).slice(-8).map(([key, point]) => ({ day: new Intl.DateTimeFormat('en-GH', { month: 'short', year: '2-digit' }).format(new Date(`${key}-15T12:00:00`)), ...point }))
}

function makeInvoiceNumber(invoices: Invoice[]) {
  const year = new Date().getFullYear()
  const max = invoices.reduce((current, invoice) => {
    const match = invoice.number.match(new RegExp(`SME-INV-${year}-(\\d+)$`))
    return match ? Math.max(current, Number(match[1])) : current
  }, 0)
  return `SME-INV-${year}-${String(max + 1).padStart(3, '0')}`
}

function dayOffset(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function cents(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium' }).format(new Date(`${value.slice(0, 10)}T12:00:00`))
}

function downloadCsv(name: string, rows: string[][]) {
  const content = rows.map((row) => row.map((field) => `"${field.replaceAll('"', '""')}"`).join(',')).join('\r\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  link.download = name
  link.click()
  URL.revokeObjectURL(link.href)
}
