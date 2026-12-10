import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Building2, CalendarDays, CircleDollarSign, Mail, MapPin, Phone, ReceiptText, UserRound, Wallet } from 'lucide-react'
import { CustomerArchiveDialog, CustomerFormModal } from '../components/CustomerDialogs'
import { formatCurrency } from '../../../utils/formatCurrency'
import { ReceiptModal } from '../../../components/sales/SalesDialogs'
import { RelationshipMetric, RelationshipStatusBadge } from '../../relationships/components/RelationshipShared'
import { formatDate, getInitials } from '../../relationships/utils'
import type { Customer, CustomerFormValues, CustomerTab } from '../types/customer'
import type { Sale } from '../../../types/sales'
import type { Invoice } from '../../invoices/types/invoice'
import { getInvoiceStatus } from '../../invoices/types/invoice'

interface CustomerProfilePageProps {
  customers: Customer[]
  onCustomersChange: (customers: Customer[] | ((current: Customer[]) => Customer[])) => void
  sales: Sale[]
  invoices: Invoice[]
  onNotice: (message: string) => void
}

const tabs: CustomerTab[] = ['Overview', 'Sales History', 'Invoices', 'Payments', 'Notes']

export function CustomerProfilePage({ customers, onCustomersChange, sales, invoices, onNotice }: CustomerProfilePageProps) {
  const { customerId } = useParams()
  const navigate = useNavigate()
  const customer = customers.find((item) => item.id === customerId)
  const [activeTab, setActiveTab] = useState<CustomerTab>('Overview')
  const [editing, setEditing] = useState(false)
  const [archiving, setArchiving] = useState(false)
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null)
  const [noteDraft, setNoteDraft] = useState('')
  const [noteError, setNoteError] = useState('')
  const customerSales = useMemo(() => sales.filter((sale) => sale.customerId === customer?.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [sales, customer?.id])
  const customerInvoices = useMemo(() => invoices.filter((invoice) => invoice.customerId === customer?.id && invoice.status !== 'Cancelled' && invoice.status !== 'Draft').sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [invoices, customer?.id])

  if (!customer) return <section className="relationships-page"><Link to="/customers" className="pos-back-link"><ArrowLeft size={15} />Back to customers</Link><div className="relationship-empty"><strong>Customer not found</strong><p>This customer may have been removed from the current mock data.</p></div></section>

  const profileCustomer = customer
  const outstanding = customerSales.reduce((total, sale) => total + sale.outstandingBalance, 0)
    + customerInvoices.reduce((total, invoice) => total + Math.max(0, invoice.total - invoice.amountPaid), 0)
  const purchases = customerSales.reduce((total, sale) => total + sale.total, 0)
    + customerInvoices.reduce((total, invoice) => total + invoice.total, 0)
  const paid = customerSales.reduce((total, sale) => total + sale.amountPaid, 0)
    + customerInvoices.reduce((total, invoice) => total + invoice.amountPaid, 0)
  const initials = getInitials(customer.name)

  function saveCustomer(values: CustomerFormValues) {
    const duplicate = customers.find((item) => item.id !== profileCustomer.id && (item.phone.replace(/\D/g, '') === values.phone.replace(/\D/g, '') || (values.email && item.email.toLowerCase() === values.email.toLowerCase())))
    if (duplicate) {
      onNotice('Another customer already uses this phone number or email.')
      return false
    }
    const { notesText, ...details } = values
    onCustomersChange((current) => current.map((item) => item.id === profileCustomer.id ? {
      ...item, ...details,
      notes: notesText ? [...item.notes, { id: crypto.randomUUID(), body: notesText, createdAt: new Date().toISOString() }] : item.notes,
    } : item))
    onNotice(`${values.name} updated. Historical transactions remain unchanged.`)
    setEditing(false)
    return true
  }

  function setStatus(status: Customer['status']) {
    onCustomersChange((current) => current.map((item) => item.id === profileCustomer.id ? { ...item, status } : item))
    onNotice(status === 'Archived' ? `${profileCustomer.name} archived. Sales history remains available.` : `${profileCustomer.name} restored.`)
    setArchiving(false)
  }

  function addNote() {
    if (!noteDraft.trim()) {
      setNoteError('Write a note before adding it.')
      return
    }
    const note = { id: crypto.randomUUID(), body: noteDraft.trim(), createdAt: new Date().toISOString() }
    onCustomersChange((current) => current.map((item) => item.id === profileCustomer.id ? { ...item, notes: [note, ...item.notes] } : item))
    setNoteDraft('')
    setNoteError('')
    onNotice('Customer note added.')
  }

  return <section className="relationships-page customer-profile-page">
    <Link to="/customers" className="pos-back-link"><ArrowLeft size={15} />Back to customers</Link>
    <div className="profile-header">
      <div className="profile-identity"><span className={`relationship-avatar profile-avatar ${customer.type.toLowerCase()}`}>{initials}</span><div><p className="eyebrow">CUSTOMER PROFILE</p><h1>{customer.name}</h1><div className="profile-meta"><span className={`relationship-type ${customer.type.toLowerCase()}`}>{customer.type === 'Business' ? <Building2 size={12} /> : <UserRound size={12} />}{customer.type}</span><RelationshipStatusBadge status={customer.status} />{customer.businessName && <span className="profile-business-name">{customer.businessName}</span>}</div></div></div>
      <div className="profile-actions"><button className="button button-secondary" onClick={() => setEditing(true)}>Edit customer</button>{customer.status === 'Active' ? <button className="button button-danger" onClick={() => setArchiving(true)}>Archive</button> : <button className="button button-secondary" onClick={() => setStatus('Active')}>Restore customer</button>}</div>
    </div>
    <div className="relationship-summary-grid profile-summary-grid">
      <RelationshipMetric label="Total purchases" value={formatCurrency(purchases)} detail="Recorded sales and invoices" icon={CircleDollarSign} tone="blue" />
      <RelationshipMetric label="Total amount paid" value={formatCurrency(paid)} detail={`${customerSales.length + customerInvoices.length} recorded transactions`} icon={Wallet} tone="green" />
      <RelationshipMetric label="Outstanding balance" value={formatCurrency(outstanding)} detail="Across open sales and invoices" icon={CircleDollarSign} tone="amber" />
      <RelationshipMetric label="Transactions" value={String(customerSales.length + customerInvoices.length)} detail="Sales and invoices" icon={ReceiptText} tone="violet" />
    </div>
    <section className="panel customer-profile-content">
      <div className="relationship-tabs" role="tablist" aria-label="Customer profile sections">{tabs.map((tab) => <button key={tab} role="tab" aria-selected={activeTab === tab} className={activeTab === tab ? 'active' : ''} onClick={() => setActiveTab(tab)}>{tab}{tab === 'Sales History' && <span>{customerSales.length}</span>}{tab === 'Notes' && <span>{customer.notes.length}</span>}</button>)}</div>
      {activeTab === 'Overview' && <div className="customer-overview-grid">
        <section className="profile-info-card"><div className="profile-section-heading"><h2>Contact information</h2><button className="text-link" onClick={() => setEditing(true)}>Edit details</button></div><InfoRow icon={Phone} label="Phone number" value={customer.phone} /><InfoRow icon={Mail} label="Email address" value={customer.email || 'Not provided'} /><InfoRow icon={MapPin} label="Address" value={customer.address || 'Not provided'} /><InfoRow icon={MapPin} label="GhanaPost GPS" value={customer.ghanaPostGps || 'Not provided'} /></section>
        <section className="profile-info-card"><div className="profile-section-heading"><h2>Customer details</h2></div><InfoRow icon={customer.type === 'Business' ? Building2 : UserRound} label="Customer type" value={customer.type} /><InfoRow icon={customer.type === 'Business' ? Building2 : UserRound} label="Business name" value={customer.businessName || 'Not applicable'} /><InfoRow icon={CalendarDays} label="Customer since" value={formatDate(customer.registeredAt)} /><InfoRow icon={ReceiptText} label="Last purchase" value={customerSales[0] ? formatDate(customerSales[0].createdAt) : 'No purchases yet'} /></section>
        <section className="profile-info-card profile-wide-card"><div className="profile-section-heading"><h2>Recent transactions</h2><button className="text-link" onClick={() => setActiveTab('Sales History')}>View all <ArrowRight size={14} /></button></div>{customerSales.length ? <div className="profile-recent-list">{customerSales.slice(0, 4).map((sale) => <SaleHistoryRow key={sale.id} sale={sale} onReceipt={setReceiptSale} />)}</div> : <div className="relationship-empty compact"><p>No sales have been recorded for this customer yet.</p></div>}</section>
        <section className="profile-info-card profile-wide-card"><div className="profile-section-heading"><h2>Recent activity</h2></div><div className="profile-activity-row"><span className="profile-activity-icon"><UserRound size={14} /></span><div><strong>Customer profile created</strong><small>{formatDate(customer.registeredAt)}</small></div></div>{customerSales[0] && <div className="profile-activity-row"><span className="profile-activity-icon sale"><ReceiptText size={14} /></span><div><strong>Sale {customerSales[0].receiptNumber}</strong><small>{formatDate(customerSales[0].createdAt)} · {formatCurrency(customerSales[0].total)}</small></div></div>}</section>
      </div>}
      {activeTab === 'Sales History' && <div className="profile-table-wrap"><table className="relationship-table"><thead><tr><th>Receipt number</th><th>Sale date</th><th>Sale total</th><th>Amount paid</th><th>Outstanding</th><th>Payment status</th><th>Receipt</th></tr></thead><tbody>{customerSales.map((sale) => <tr key={sale.id}><td><strong className="receipt-number">{sale.receiptNumber}</strong></td><td>{formatDate(sale.createdAt)}</td><td className="relationship-financial">{formatCurrency(sale.total)}</td><td>{formatCurrency(sale.amountPaid)}</td><td className={sale.outstandingBalance > 0 ? 'relationship-balance-due' : ''}>{formatCurrency(sale.outstandingBalance)}</td><td><span className={`status-pill ${sale.paymentStatus === 'Paid' ? 'completed' : sale.paymentStatus === 'Unpaid' ? 'refunded' : 'pending'}`}>{sale.refundStatus ?? sale.paymentStatus}</span></td><td><button className="row-action" aria-label={`View receipt ${sale.receiptNumber}`} onClick={() => setReceiptSale(sale)}><ReceiptText size={14} /></button></td></tr>)}</tbody></table>{!customerSales.length && <div className="relationship-empty compact"><p>No sales found for this customer.</p></div>}</div>}
      {activeTab === 'Invoices' && <div className="profile-table-wrap"><table className="relationship-table"><thead><tr><th>Invoice</th><th>Issue date</th><th>Due date</th><th>Total</th><th>Paid</th><th>Outstanding</th><th>Status</th></tr></thead><tbody>{customerInvoices.map((invoice) => { const invoiceStatus = getInvoiceStatus(invoice); return <tr key={invoice.id}><td><strong className="receipt-number">{invoice.number}</strong></td><td>{formatDate(invoice.issueDate)}</td><td>{formatDate(invoice.dueDate)}</td><td className="relationship-financial">{formatCurrency(invoice.total)}</td><td>{formatCurrency(invoice.amountPaid)}</td><td className={invoice.total > invoice.amountPaid ? 'relationship-balance-due' : ''}>{formatCurrency(Math.max(0, invoice.total - invoice.amountPaid))}</td><td><span className={`relationship-status-badge ${invoiceStatus === 'Paid' ? 'active' : invoiceStatus === 'Overdue' ? 'danger' : 'partial'}`}>{invoiceStatus}</span></td></tr> })}</tbody></table>{!customerInvoices.length && <div className="relationship-empty compact"><p>No invoices found for this customer.</p></div>}</div>}
      {activeTab === 'Payments' && <div className="profile-table-wrap"><table className="relationship-table"><thead><tr><th>Payment reference</th><th>Related sale</th><th>Payment method</th><th>Amount</th><th>Date</th><th>Status</th></tr></thead><tbody>{customerSales.flatMap((sale) => [
        ...(sale.amountPaid > 0 ? [{ key: `${sale.id}-paid`, label: `PAY-${sale.receiptNumber.slice(-5)}`, sale, amount: sale.amountPaid, status: sale.paymentStatus === 'Paid' ? 'Received' : 'Partially received' }] : []),
        ...(sale.outstandingBalance > 0 ? [{ key: `${sale.id}-due`, label: `DUE-${sale.receiptNumber.slice(-5)}`, sale, amount: sale.outstandingBalance, status: 'Outstanding' }] : []),
      ]).map((payment) => <tr key={payment.key}><td className="receipt-number">{payment.label}</td><td>{payment.sale.receiptNumber}</td><td>{payment.sale.paymentMethod}</td><td className="relationship-financial">{formatCurrency(payment.amount)}</td><td>{formatDate(payment.sale.createdAt)}</td><td><span className={`relationship-status ${payment.status === 'Received' ? 'active' : payment.status === 'Outstanding' ? 'archived' : 'partial'}`}><span />{payment.status}</span></td></tr>)}{customerInvoices.flatMap((invoice) => invoice.payments.map((payment) => <tr key={payment.id}><td className="receipt-number">{payment.reference || `PAY-${invoice.number.slice(-5)}`}</td><td>{invoice.number}</td><td>{payment.method}</td><td className="relationship-financial">{formatCurrency(payment.amount)}</td><td>{formatDate(payment.date)}</td><td><span className="relationship-status active"><span />Received</span></td></tr>))}</tbody></table>{!customerSales.length && !customerInvoices.some((invoice) => invoice.payments.length) && <div className="relationship-empty compact"><p>No payment records found.</p></div>}</div>}
      {activeTab === 'Notes' && <div className="customer-notes-panel"><div className="note-entry"><label htmlFor="customer-note">Add a note</label><textarea id="customer-note" rows={3} maxLength={1000} value={noteDraft} onChange={(event) => { setNoteDraft(event.currentTarget.value); setNoteError('') }} placeholder="Add a reminder or useful context for your team..." />{noteError && <small className="field-error">{noteError}</small>}<div><button className="button button-primary" onClick={addNote}>Add note</button></div></div><div className="note-history"><h2>Note history <span className="product-count">{customer.notes.length}</span></h2>{customer.notes.length ? customer.notes.map((note) => <article className="note-history-item" key={note.id}><p>{note.body}</p><small>{new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(note.createdAt))}</small></article>) : <div className="relationship-empty compact"><p>No notes yet. Add one to keep useful customer context in one place.</p></div>}</div></div>}
    </section>
    {editing && <CustomerFormModal customer={customer} onClose={() => setEditing(false)} onSave={saveCustomer} />}
    {archiving && <CustomerArchiveDialog customer={customer} onClose={() => setArchiving(false)} onConfirm={() => setStatus('Archived')} />}
    {receiptSale && <ReceiptModal sale={receiptSale} onClose={() => setReceiptSale(null)} />}
    <button className="profile-shortcut" onClick={() => navigate('/sales/new')}><ReceiptText size={15} />Record a sale</button>
  </section>
}

function InfoRow({ icon: Icon, label, value }: { icon: typeof Phone; label: string; value: string }) {
  return <div className="profile-info-row"><span className="profile-info-icon"><Icon size={14} /></span><div><small>{label}</small><strong>{value}</strong></div></div>
}

function SaleHistoryRow({ sale, onReceipt }: { sale: Sale; onReceipt: (sale: Sale) => void }) {
  return <div className="profile-sale-row"><span className="profile-activity-icon sale"><ReceiptText size={14} /></span><div className="profile-sale-copy"><strong>{sale.receiptNumber}</strong><small>{formatDate(sale.createdAt)} · {sale.items.map((item) => item.productName).join(', ')}</small></div><div className="profile-sale-total"><strong>{formatCurrency(sale.total)}</strong><small>{sale.paymentStatus}</small></div><button className="row-action" aria-label={`View receipt ${sale.receiptNumber}`} onClick={() => onReceipt(sale)}><ArrowRight size={14} /></button></div>
}
