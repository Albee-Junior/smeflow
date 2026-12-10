import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Archive, ArchiveRestore, ArrowDownUp, ArrowRight, Building2, ChevronLeft, ChevronRight, CircleDollarSign, Mail, Phone, Plus, Search, Truck, UserRound, Wallet } from 'lucide-react'
import { formatCurrency } from '../../../utils/formatCurrency'
import { SupplierArchiveDialog, SupplierFormModal } from '../components/SupplierDialogs'
import { RelationshipMetric, RelationshipStatusBadge } from '../../relationships/components/RelationshipShared'
import type { RelationshipStatus } from '../../customers/types/customer'
import type { Supplier, SupplierFormValues, SupplierPurchase } from '../types/supplier'

interface SuppliersPageProps {
  suppliers: Supplier[]
  onSuppliersChange: (suppliers: Supplier[] | ((current: Supplier[]) => Supplier[])) => void
  purchases: SupplierPurchase[]
  onNotice: (message: string) => void
}

const pageSize = 8
type SupplierSort = 'name' | 'purchase'

export function SuppliersPage({ suppliers, onSuppliersChange, purchases, onNotice }: SuppliersPageProps) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'All statuses' | RelationshipStatus>('Active')
  const [sortBy, setSortBy] = useState<SupplierSort>('name')
  const [ascending, setAscending] = useState(true)
  const [page, setPage] = useState(1)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Supplier | null>(null)
  const [archiving, setArchiving] = useState<Supplier | null>(null)

  const purchasesFor = (supplier: Supplier) => purchases.filter((purchase) => purchase.supplierId === supplier.id)
  const purchaseTotal = (supplier: Supplier) => purchasesFor(supplier).reduce((total, purchase) => total + purchase.total, 0)
  const outstandingFor = (supplier: Supplier) => purchasesFor(supplier).reduce((total, purchase) => total + Math.max(0, purchase.total - purchase.amountPaid), 0)
  const activeSuppliers = suppliers.filter((supplier) => supplier.status === 'Active')
  const totalPurchases = suppliers.reduce((total, supplier) => total + purchaseTotal(supplier), 0)
  const totalPayable = suppliers.reduce((total, supplier) => total + outstandingFor(supplier), 0)

  const visible = suppliers.filter((supplier) => {
    const query = search.trim().toLocaleLowerCase()
    if (query && ![supplier.name, supplier.contactPerson, supplier.phone, supplier.email].join(' ').toLocaleLowerCase().includes(query)) return false
    return statusFilter === 'All statuses' || supplier.status === statusFilter
  }).sort((left, right) => {
    const result = sortBy === 'name' ? left.name.localeCompare(right.name) : purchaseTotal(left) - purchaseTotal(right)
    return ascending ? result : -result
  })

  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageItems = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  function saveSupplier(values: SupplierFormValues) {
    const duplicate = suppliers.find((supplier) => supplier.id !== editing?.id && (
      supplier.phone.replace(/\D/g, '') === values.phone.replace(/\D/g, '')
      || (values.email && supplier.email.toLocaleLowerCase() === values.email.toLocaleLowerCase())
    ))
    if (duplicate) {
      onNotice('A supplier with this phone number or email already exists.')
      return false
    }
    if (editing) {
      const { notesText, ...details } = values
      onSuppliersChange((current) => current.map((supplier) => supplier.id === editing.id ? {
        ...supplier, ...details,
        notes: notesText ? [...supplier.notes, { id: crypto.randomUUID(), body: notesText, createdAt: new Date().toISOString() }] : supplier.notes,
      } : supplier))
      onNotice(`${values.name} updated successfully.`)
      setEditing(null)
    } else {
      const { notesText, ...details } = values
      const supplier: Supplier = {
        ...details, id: crypto.randomUUID(),
        notes: notesText ? [{ id: crypto.randomUUID(), body: notesText, createdAt: new Date().toISOString() }] : [],
        registeredAt: new Date().toISOString(), status: 'Active',
      }
      onSuppliersChange((current) => [supplier, ...current])
      onNotice(`${values.name} added to your suppliers.`)
      setAdding(false)
      setSearch('')
      setStatusFilter('Active')
      setPage(1)
    }
    return true
  }

  function archiveSupplier() {
    if (!archiving) return
    onSuppliersChange((current) => current.map((supplier) => supplier.id === archiving.id ? { ...supplier, status: 'Archived' } : supplier))
    onNotice(`${archiving.name} archived. Purchase records are preserved.`)
    setArchiving(null)
  }

  function restoreSupplier(supplier: Supplier) {
    onSuppliersChange((current) => current.map((item) => item.id === supplier.id ? { ...item, status: 'Active' } : item))
    onNotice(`${supplier.name} restored.`)
  }

  return <section className="relationships-page">
    <div className="page-heading relationship-heading">
      <div><p className="eyebrow">RELATIONSHIPS</p><h1>Suppliers</h1><p className="page-subtitle">Manage supplier contacts, linked products and purchasing records.</p></div>
      <button className="button button-primary" onClick={() => setAdding(true)}><Plus size={16} /> Add supplier</button>
    </div>
    <section className="relationship-summary-grid">
      <RelationshipMetric label="Total suppliers" value={String(suppliers.length)} detail="Supplier records" icon={Truck} tone="blue" />
      <RelationshipMetric label="Active suppliers" value={String(activeSuppliers.length)} detail="Available to your business" icon={Building2} tone="green" />
      <RelationshipMetric label="Total purchases" value={formatCurrency(totalPurchases)} detail="Recorded supplier purchases" icon={CircleDollarSign} tone="violet" />
      <RelationshipMetric label="Outstanding payments" value={formatCurrency(totalPayable)} detail="Payables to active suppliers" icon={Wallet} tone="amber" />
    </section>
    <section className="panel relationship-directory">
      <div className="relationship-directory-heading"><div><h2>Supplier directory <span className="product-count">{visible.length}</span></h2><p>Supplier contacts, supplied products and account balances.</p></div></div>
      <div className="relationship-toolbar">
        <label className="product-search"><Search size={16} /><input value={search} onChange={(event) => { setSearch(event.currentTarget.value); setPage(1) }} placeholder="Search supplier or contact..." aria-label="Search suppliers" />{search && <button aria-label="Clear supplier search" onClick={() => { setSearch(''); setPage(1) }}>×</button>}</label>
        <div className="product-filters"><label className="filter-select"><select aria-label="Filter supplier status" value={statusFilter} onChange={(event) => { setStatusFilter(event.currentTarget.value as typeof statusFilter); setPage(1) }}><option>All statuses</option><option>Active</option><option>Archived</option></select></label></div>
      </div>
      <div className="relationship-table-scroll"><table className="relationship-table supplier-table">
        <thead><tr><th><SortButton label="Supplier" active={sortBy === 'name'} ascending={ascending} onClick={() => toggleSort('name', sortBy, setSortBy, ascending, setAscending)} /></th><th>Contact person</th><th>Contact details</th><th>Products supplied</th><th><SortButton label="Purchase value" active={sortBy === 'purchase'} ascending={ascending} onClick={() => toggleSort('purchase', sortBy, setSortBy, ascending, setAscending)} /></th><th>Outstanding</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{pageItems.map((supplier) => {
          const records = purchasesFor(supplier)
          const products = [...new Set(records.flatMap((purchase) => purchase.items.map((item) => item.productName)))]
          return <tr key={supplier.id}>
            <td><div className="relationship-name-cell"><span className="relationship-avatar supplier"><Truck size={16} /></span><div><Link className="relationship-name-link" to={`/suppliers/${supplier.id}`}>{supplier.name}</Link><small>Supplier since {new Intl.DateTimeFormat('en-GH', { month: 'short', year: 'numeric' }).format(new Date(supplier.registeredAt))}</small></div></div></td>
            <td><span className="supplier-contact-person"><UserRound size={12} />{supplier.contactPerson}</span></td>
            <td><div className="relationship-contact"><span><Phone size={12} />{supplier.phone}</span><small>{supplier.email ? <><Mail size={11} />{supplier.email}</> : 'No email provided'}</small></div></td>
            <td><span className="supplier-product-summary">{products.slice(0, 2).join(', ') || 'No linked products'}{products.length > 2 && <small>+{products.length - 2} more</small>}</span></td>
            <td className="relationship-financial">{formatCurrency(purchaseTotal(supplier))}<small>{records.length} purchase {records.length === 1 ? 'record' : 'records'}</small></td>
            <td className={outstandingFor(supplier) > 0 ? 'relationship-balance-due' : 'relationship-financial'}>{formatCurrency(outstandingFor(supplier))}</td>
            <td><RelationshipStatusBadge status={supplier.status} /></td>
            <td><div className="relationship-row-actions"><Link className="row-action" aria-label={`View ${supplier.name}`} to={`/suppliers/${supplier.id}`}><ArrowRight size={14} /></Link><button className="row-action" aria-label={`Edit ${supplier.name}`} onClick={() => setEditing(supplier)}><span className="row-edit-glyph">✎</span></button>{supplier.status === 'Active' ? <button className="row-action archive-action" aria-label={`Archive ${supplier.name}`} onClick={() => setArchiving(supplier)}><Archive size={14} /></button> : <button className="row-action restore-action" aria-label={`Restore ${supplier.name}`} onClick={() => restoreSupplier(supplier)}><ArchiveRestore size={14} /></button>}</div></td>
          </tr>
        })}</tbody>
      </table></div>
      {pageItems.length === 0 && <div className="relationship-empty"><span className="empty-icon"><Search size={19} /></span><strong>{suppliers.length ? 'No suppliers match your filters' : 'No suppliers yet'}</strong><p>{suppliers.length ? 'Try adjusting your search or filters.' : 'Add a supplier to keep purchasing relationships organized.'}</p>{!suppliers.length && <button className="button button-primary" onClick={() => setAdding(true)}><Plus size={15} />Add supplier</button>}</div>}
      {visible.length > 0 && <div className="relationship-pagination"><span>Showing <strong>{(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, visible.length)}</strong> of <strong>{visible.length}</strong> suppliers</span><div><button aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={15} /></button><span>Page {currentPage} of {totalPages}</span><button aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight size={15} /></button></div></div>}
    </section>
    {adding && <SupplierFormModal supplier={null} onClose={() => setAdding(false)} onSave={saveSupplier} />}
    {editing && <SupplierFormModal supplier={editing} onClose={() => setEditing(null)} onSave={saveSupplier} />}
    {archiving && <SupplierArchiveDialog supplier={archiving} onClose={() => setArchiving(null)} onConfirm={archiveSupplier} />}
  </section>
}

function SortButton({ label, active, ascending, onClick }: { label: string; active: boolean; ascending: boolean; onClick: () => void }) {
  return <button className={`relationship-sort${active ? ' active' : ''}`} onClick={onClick}>{label}<ArrowDownUp size={12} className={active && !ascending ? 'sort-descending' : ''} /></button>
}

function toggleSort(next: SupplierSort, sortBy: SupplierSort, setSortBy: (value: SupplierSort) => void, ascending: boolean, setAscending: (value: boolean) => void) {
  if (sortBy === next) setAscending(!ascending)
  else { setSortBy(next); setAscending(next === 'name') }
}
