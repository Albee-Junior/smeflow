import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Building2, CalendarDays, CircleDollarSign, Mail, MapPin, Package, Phone, ReceiptText, Truck, UserRound, Wallet } from 'lucide-react'
import { formatCurrency } from '../../../utils/formatCurrency'
import { SupplierArchiveDialog, SupplierFormModal } from '../components/SupplierDialogs'
import { RelationshipMetric, RelationshipStatusBadge } from '../../relationships/components/RelationshipShared'
import { formatDate } from '../../relationships/utils'
import type { RelationshipStatus } from '../../customers/types/customer'
import type { Product } from '../../../types/products'
import type { Supplier, SupplierFormValues, SupplierPurchase, SupplierTab } from '../types/supplier'

interface SupplierProfilePageProps {
  suppliers: Supplier[]
  onSuppliersChange: (suppliers: Supplier[] | ((current: Supplier[]) => Supplier[])) => void
  products: Product[]
  purchases: SupplierPurchase[]
  onNotice: (message: string) => void
}

const tabs: SupplierTab[] = ['Overview', 'Products Supplied', 'Purchase History', 'Payments', 'Notes']

export function SupplierProfilePage({ suppliers, onSuppliersChange, products, purchases, onNotice }: SupplierProfilePageProps) {
  const { supplierId } = useParams()
  const supplier = suppliers.find((item) => item.id === supplierId)
  const [activeTab, setActiveTab] = useState<SupplierTab>('Overview')
  const [editing, setEditing] = useState(false)
  const [archiving, setArchiving] = useState(false)
  const [noteDraft, setNoteDraft] = useState('')
  const [noteError, setNoteError] = useState('')
  const [purchaseDetails, setPurchaseDetails] = useState<SupplierPurchase | null>(null)

  if (!supplier) return <section className="relationships-page"><Link to="/suppliers" className="pos-back-link"><ArrowLeft size={15} />Back to suppliers</Link><div className="relationship-empty"><strong>Supplier not found</strong><p>This supplier may have been removed from the current mock data.</p></div></section>

  const profileSupplier = supplier
  const supplierPurchases = purchases.filter((purchase) => purchase.supplierId === supplier.id).sort((a, b) => b.date.localeCompare(a.date))
  const suppliedProducts = products.filter((product) => product.supplierId === supplier.id)
  const totalPurchases = supplierPurchases.reduce((total, purchase) => total + purchase.total, 0)
  const totalPaid = supplierPurchases.reduce((total, purchase) => total + purchase.amountPaid, 0)
  const outstanding = supplierPurchases.reduce((total, purchase) => total + Math.max(0, purchase.total - purchase.amountPaid), 0)

  function saveSupplier(values: SupplierFormValues) {
    const duplicate = suppliers.find((item) => item.id !== profileSupplier.id && (item.phone.replace(/\D/g, '') === values.phone.replace(/\D/g, '') || (values.email && item.email.toLowerCase() === values.email.toLowerCase())))
    if (duplicate) {
      onNotice('Another supplier already uses this phone number or email.')
      return false
    }
    const { notesText, ...details } = values
    onSuppliersChange((current) => current.map((item) => item.id === profileSupplier.id ? {
      ...item, ...details,
      notes: notesText ? [...item.notes, { id: crypto.randomUUID(), body: notesText, createdAt: new Date().toISOString() }] : item.notes,
    } : item))
    onNotice(`${values.name} updated. Purchase history remains unchanged.`)
    setEditing(false)
    return true
  }

  function setStatus(status: RelationshipStatus) {
    onSuppliersChange((current) => current.map((item) => item.id === profileSupplier.id ? { ...item, status } : item))
    onNotice(status === 'Archived' ? `${profileSupplier.name} archived. Purchase records are preserved.` : `${profileSupplier.name} restored.`)
    setArchiving(false)
  }

  function addNote() {
    if (!noteDraft.trim()) {
      setNoteError('Write a note before adding it.')
      return
    }
    const note = { id: crypto.randomUUID(), body: noteDraft.trim(), createdAt: new Date().toISOString() }
    onSuppliersChange((current) => current.map((item) => item.id === profileSupplier.id ? { ...item, notes: [note, ...item.notes] } : item))
    setNoteDraft('')
    setNoteError('')
    onNotice('Supplier note added.')
  }

  return <section className="relationships-page supplier-profile-page">
    <Link to="/suppliers" className="pos-back-link"><ArrowLeft size={15} />Back to suppliers</Link>
    <div className="profile-header">
      <div className="profile-identity"><span className="relationship-avatar profile-avatar supplier"><Truck size={20} /></span><div><p className="eyebrow">SUPPLIER PROFILE</p><h1>{supplier.name}</h1><div className="profile-meta"><span className="supplier-contact-person"><UserRound size={12} />{supplier.contactPerson}</span><RelationshipStatusBadge status={supplier.status} /></div></div></div>
      <div className="profile-actions"><button className="button button-secondary" onClick={() => setEditing(true)}>Edit supplier</button>{supplier.status === 'Active' ? <button className="button button-danger" onClick={() => setArchiving(true)}>Archive</button> : <button className="button button-secondary" onClick={() => setStatus('Active')}>Restore supplier</button>}</div>
    </div>
    <section className="relationship-summary-grid profile-summary-grid">
      <RelationshipMetric label="Total purchases" value={formatCurrency(totalPurchases)} detail="Recorded supplier purchases" icon={CircleDollarSign} tone="blue" />
      <RelationshipMetric label="Payments made" value={formatCurrency(totalPaid)} detail="Supplier payments" icon={Wallet} tone="green" />
      <RelationshipMetric label="Outstanding balance" value={formatCurrency(outstanding)} detail="Accounts payable" icon={CircleDollarSign} tone="amber" />
      <RelationshipMetric label="Purchase records" value={String(supplierPurchases.length)} detail="Recorded orders" icon={ReceiptText} tone="violet" />
    </section>
    <section className="panel customer-profile-content">
      <div className="relationship-tabs supplier-profile-tabs" role="tablist" aria-label="Supplier profile sections">{tabs.map((tab) => <button key={tab} role="tab" aria-selected={activeTab === tab} className={activeTab === tab ? 'active' : ''} onClick={() => setActiveTab(tab)}>{tab}{tab === 'Products Supplied' && <span>{suppliedProducts.length}</span>}{tab === 'Purchase History' && <span>{supplierPurchases.length}</span>}{tab === 'Notes' && <span>{supplier.notes.length}</span>}</button>)}</div>
      {activeTab === 'Overview' && <div className="customer-overview-grid">
        <section className="profile-info-card"><div className="profile-section-heading"><h2>Contact information</h2><button className="text-link" onClick={() => setEditing(true)}>Edit details</button></div><InfoRow icon={UserRound} label="Contact person" value={supplier.contactPerson} /><InfoRow icon={Phone} label="Phone number" value={supplier.phone} /><InfoRow icon={Mail} label="Email address" value={supplier.email || 'Not provided'} /><InfoRow icon={MapPin} label="Business address" value={supplier.address || 'Not provided'} /><InfoRow icon={MapPin} label="GhanaPost GPS" value={supplier.ghanaPostGps || 'Not provided'} /></section>
        <section className="profile-info-card"><div className="profile-section-heading"><h2>Supplier details</h2></div><InfoRow icon={Building2} label="Supplier status" value={supplier.status} /><InfoRow icon={CalendarDays} label="Supplier since" value={formatDate(supplier.registeredAt)} /><InfoRow icon={Package} label="Linked products" value={String(suppliedProducts.length)} /><InfoRow icon={ReceiptText} label="Latest purchase" value={supplierPurchases[0] ? supplierPurchases[0].reference : 'No purchases yet'} /></section>
        <section className="profile-info-card profile-wide-card"><div className="profile-section-heading"><h2>Recent purchases</h2><button className="text-link" onClick={() => setActiveTab('Purchase History')}>View all <ArrowRight size={14} /></button></div>{supplierPurchases.slice(0, 3).map((purchase) => <PurchaseRow key={purchase.id} purchase={purchase} onOpen={setPurchaseDetails} />)}{!supplierPurchases.length && <div className="relationship-empty compact"><p>No purchasing records have been added yet.</p></div>}</section>
        <section className="profile-info-card profile-wide-card"><div className="profile-section-heading"><h2>Products from this supplier</h2><button className="text-link" onClick={() => setActiveTab('Products Supplied')}>View products <ArrowRight size={14} /></button></div>{suppliedProducts.slice(0, 4).map((product) => <div className="supplier-product-row" key={product.id}><span className="profile-activity-icon sale"><Package size={14} /></span><div><strong>{product.name}</strong><small>{product.sku} · {product.category}</small></div><span className="supplier-product-stock">{product.availableStock} in stock</span></div>)}{!suppliedProducts.length && <div className="relationship-empty compact"><p>No products are linked to this supplier yet.</p></div>}</section>
      </div>}
      {activeTab === 'Products Supplied' && <div className="profile-table-wrap"><table className="relationship-table"><thead><tr><th>Product</th><th>SKU</th><th>Category</th><th>Current stock</th><th>Last supplied</th></tr></thead><tbody>{suppliedProducts.map((product) => {
        const latestPurchase = supplierPurchases.find((purchase) => purchase.items.some((item) => item.productId === product.id))
        return <tr key={product.id}><td className="relationship-name-link">{product.name}</td><td>{product.sku}</td><td><span className="category-chip">{product.category}</span></td><td>{product.availableStock} {product.unit}{product.availableStock === 1 ? '' : 's'}</td><td>{latestPurchase ? formatDate(latestPurchase.date) : '—'}</td></tr>
      })}</tbody></table>{!suppliedProducts.length && <div className="relationship-empty compact"><p>Products can be linked to this supplier from product details.</p></div>}</div>}
      {activeTab === 'Purchase History' && <div className="profile-table-wrap"><table className="relationship-table"><thead><tr><th>Purchase reference</th><th>Purchase date</th><th>Items purchased</th><th>Total</th><th>Amount paid</th><th>Outstanding</th><th>Payment status</th><th>Details</th></tr></thead><tbody>{supplierPurchases.map((purchase) => <tr key={purchase.id}><td className="receipt-number">{purchase.reference}</td><td>{formatDate(purchase.date)}</td><td>{purchase.items.reduce((total, item) => total + item.quantity, 0)} items</td><td className="relationship-financial">{formatCurrency(purchase.total)}</td><td>{formatCurrency(purchase.amountPaid)}</td><td className={purchase.total > purchase.amountPaid ? 'relationship-balance-due' : ''}>{formatCurrency(Math.max(0, purchase.total - purchase.amountPaid))}</td><td><span className={`status-pill ${purchase.amountPaid >= purchase.total ? 'completed' : purchase.amountPaid > 0 ? 'pending' : 'refunded'}`}>{purchase.amountPaid >= purchase.total ? 'Paid' : purchase.amountPaid > 0 ? 'Partially paid' : 'Unpaid'}</span></td><td><button className="row-action" aria-label={`View ${purchase.reference}`} onClick={() => setPurchaseDetails(purchase)}><ArrowRight size={14} /></button></td></tr>)}</tbody></table>{!supplierPurchases.length && <div className="relationship-empty compact"><p>No purchase records found.</p></div>}</div>}
      {activeTab === 'Payments' && <div className="profile-table-wrap"><table className="relationship-table"><thead><tr><th>Payment reference</th><th>Related purchase</th><th>Payment method</th><th>Amount</th><th>Payment date</th><th>Status</th></tr></thead><tbody>{supplierPurchases.map((purchase) => <tr key={purchase.id}><td className="receipt-number">{purchase.paymentReference}</td><td>{purchase.reference}</td><td>{purchase.paymentMethod}</td><td className="relationship-financial">{formatCurrency(purchase.amountPaid)}</td><td>{formatDate(purchase.date)}</td><td><span className={`relationship-status ${purchase.amountPaid >= purchase.total ? 'active' : 'partial'}`}><span />{purchase.amountPaid >= purchase.total ? 'Paid' : 'Partially paid'}</span></td></tr>)}</tbody></table>{!supplierPurchases.length && <div className="relationship-empty compact"><p>No supplier payments have been recorded.</p></div>}</div>}
      {activeTab === 'Notes' && <div className="customer-notes-panel"><div className="note-entry"><label htmlFor="supplier-note">Add a note</label><textarea id="supplier-note" rows={3} maxLength={1000} value={noteDraft} onChange={(event) => { setNoteDraft(event.currentTarget.value); setNoteError('') }} placeholder="Add delivery or account details for your team..." />{noteError && <small className="field-error">{noteError}</small>}<div><button className="button button-primary" onClick={addNote}>Add note</button></div></div><div className="note-history"><h2>Note history <span className="product-count">{supplier.notes.length}</span></h2>{supplier.notes.length ? supplier.notes.map((note) => <article className="note-history-item" key={note.id}><p>{note.body}</p><small>{new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(note.createdAt))}</small></article>) : <div className="relationship-empty compact"><p>No notes yet.</p></div>}</div></div>}
    </section>
    {editing && <SupplierFormModal supplier={supplier} onClose={() => setEditing(false)} onSave={saveSupplier} />}
    {archiving && <SupplierArchiveDialog supplier={supplier} onClose={() => setArchiving(false)} onConfirm={() => setStatus('Archived')} />}
    {purchaseDetails && <PurchaseDetails purchase={purchaseDetails} onClose={() => setPurchaseDetails(null)} />}
  </section>
}

function InfoRow({ icon: Icon, label, value }: { icon: typeof Phone; label: string; value: string }) {
  return <div className="profile-info-row"><span className="profile-info-icon"><Icon size={14} /></span><div><small>{label}</small><strong>{value}</strong></div></div>
}

function PurchaseRow({ purchase, onOpen }: { purchase: SupplierPurchase; onOpen: (purchase: SupplierPurchase) => void }) {
  return <button className="profile-sale-row purchase-overview-row" onClick={() => onOpen(purchase)}><span className="profile-activity-icon sale"><ReceiptText size={14} /></span><div className="profile-sale-copy"><strong>{purchase.reference}</strong><small>{formatDate(purchase.date)} · {purchase.items.map((item) => item.productName).join(', ')}</small></div><div className="profile-sale-total"><strong>{formatCurrency(purchase.total)}</strong><small>{purchase.amountPaid >= purchase.total ? 'Paid' : 'Balance due'}</small></div><ArrowRight size={14} /></button>
}

function PurchaseDetails({ purchase, onClose }: { purchase: SupplierPurchase; onClose: () => void }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="action-modal relationship-modal purchase-detail-modal" role="dialog" aria-modal="true" aria-labelledby="purchase-detail-title"><div className="modal-heading"><span className="modal-icon"><ReceiptText size={19} /></span><button className="icon-button" aria-label="Close purchase details" onClick={onClose}>×</button></div><h2 id="purchase-detail-title">{purchase.reference}</h2><p className="modal-description">{formatDate(purchase.date)} · {purchase.paymentMethod}</p><div className="purchase-detail-items">{purchase.items.map((item) => <div key={item.productId}><span>{item.quantity} × {item.productName}<small>{item.sku} · {formatCurrency(item.unitCost)} each</small></span><strong>{formatCurrency(item.quantity * item.unitCost)}</strong></div>)}</div><div className="pos-total-line"><span>Purchase total</span><strong>{formatCurrency(purchase.total)}</strong></div><div className="pos-total-line"><span>Amount paid</span><strong>{formatCurrency(purchase.amountPaid)}</strong></div><div className="pos-total-line"><span>Outstanding balance</span><strong>{formatCurrency(Math.max(0, purchase.total - purchase.amountPaid))}</strong></div><div className="modal-actions"><button className="button button-secondary" onClick={onClose}>Close</button></div></section></div>
}
