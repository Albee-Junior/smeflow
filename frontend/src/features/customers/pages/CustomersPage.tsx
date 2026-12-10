import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownUp, ArrowRight, Archive, ArchiveRestore, Building2, ChevronLeft, ChevronRight, CircleDollarSign, Mail, Pencil, Phone, Plus, Search, UserRound, Users, Wallet } from 'lucide-react'
import { CustomerArchiveDialog, CustomerFormModal } from '../components/CustomerDialogs'
import { formatCurrency } from '../../../utils/formatCurrency'
import { RelationshipEmpty, RelationshipMetric, RelationshipStatusBadge } from '../../relationships/components/RelationshipShared'
import { formatDate, getInitials } from '../../relationships/utils'
import type { Customer, CustomerFormValues, CustomerType } from '../types/customer'
import type { Sale } from '../../../types/sales'
import type { Invoice } from '../../invoices/types/invoice'

interface CustomersPageProps {
  customers: Customer[]
  onCustomersChange: (customers: Customer[] | ((current: Customer[]) => Customer[])) => void
  sales: Sale[]
  invoices: Invoice[]
  onNotice: (message: string) => void
}

type CustomerStatusFilter = 'All statuses' | Customer['status']
type CustomerSort = 'name' | 'purchases' | 'balance'
type CustomerDateFilter = 'Any time' | 'This month' | 'Last 30 days' | 'This year'
const pageSize = 8

export function CustomersPage({ customers, onCustomersChange, sales, invoices, onNotice }: CustomersPageProps) {
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'All types' | CustomerType>('All types')
  const [statusFilter, setStatusFilter] = useState<CustomerStatusFilter>('Active')
  const [dateFilter, setDateFilter] = useState<CustomerDateFilter>('Any time')
  const [sortBy, setSortBy] = useState<CustomerSort>('name')
  const [sortAscending, setSortAscending] = useState(true)
  const [page, setPage] = useState(1)
  const [customerToEdit, setCustomerToEdit] = useState<Customer | null>(null)
  const [addingCustomer, setAddingCustomer] = useState(false)
  const [customerToArchive, setCustomerToArchive] = useState<Customer | null>(null)

  const salesFor = (customer: Customer) => sales.filter((sale) => sale.customerId === customer.id)
  const balanceFor = (customer: Customer) => salesFor(customer).reduce((total, sale) => total + Math.max(0, sale.outstandingBalance), 0)
    + invoices.filter((invoice) => invoice.customerId === customer.id && invoice.status !== 'Cancelled' && invoice.status !== 'Draft').reduce((total, invoice) => total + Math.max(0, invoice.total - invoice.amountPaid), 0)
  const purchaseFor = (customer: Customer) => salesFor(customer).reduce((total, sale) => total + sale.total, 0)
    + invoices.filter((invoice) => invoice.customerId === customer.id && invoice.status !== 'Cancelled' && invoice.status !== 'Draft').reduce((total, invoice) => total + invoice.total, 0)
  const currentMonthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  const newThisMonth = customers.filter((customer) => customer.status === 'Active' && new Date(customer.registeredAt) >= currentMonthStart).length
  const withBalance = customers.filter((customer) => customer.status === 'Active' && balanceFor(customer) > 0).length
  const receivables = customers.filter((customer) => customer.status === 'Active').reduce((total, customer) => total + balanceFor(customer), 0)

  const visibleCustomers = customers.filter((customer) => {
    const query = search.trim().toLocaleLowerCase()
    const searchable = [customer.name, customer.phone, customer.email, customer.businessName].join(' ').toLocaleLowerCase()
    if (query && !searchable.includes(query)) return false
    if (typeFilter !== 'All types' && customer.type !== typeFilter) return false
    if (statusFilter !== 'All statuses' && customer.status !== statusFilter) return false
    return matchesDateFilter(customer.registeredAt, dateFilter)
  }).sort((left, right) => {
    const result = sortBy === 'name' ? left.name.localeCompare(right.name)
      : sortBy === 'purchases' ? purchaseFor(left) - purchaseFor(right)
        : balanceFor(left) - balanceFor(right)
    return sortAscending ? result : -result
  })

  const totalPages = Math.max(1, Math.ceil(visibleCustomers.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageCustomers = visibleCustomers.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  function saveCustomer(values: CustomerFormValues) {
    const duplicate = customers.find((customer) => customer.id !== customerToEdit?.id && (
      customer.phone.replace(/\D/g, '') === values.phone.replace(/\D/g, '')
      || (values.email && customer.email.toLocaleLowerCase() === values.email.toLocaleLowerCase())
    ))
    if (duplicate) {
      onNotice(`A customer with ${duplicate.phone.replace(/\D/g, '') === values.phone.replace(/\D/g, '') ? 'this phone number' : 'this email'} already exists.`)
      return false
    }
    if (customerToEdit) {
      const { notesText, ...details } = values
      onCustomersChange((current) => current.map((customer) => customer.id === customerToEdit.id ? {
        ...customer,
        ...details,
        notes: notesText ? [...customer.notes, { id: crypto.randomUUID(), body: notesText, createdAt: new Date().toISOString() }] : customer.notes,
      } : customer))
      onNotice(`${values.name} updated successfully.`)
      setCustomerToEdit(null)
    } else {
      const { notesText, ...details } = values
      const newCustomer: Customer = {
        ...details, id: crypto.randomUUID(), notes: notesText ? [{ id: crypto.randomUUID(), body: notesText, createdAt: new Date().toISOString() }] : [], registeredAt: new Date().toISOString(), status: 'Active',
      }
      onCustomersChange((current) => [newCustomer, ...current])
      onNotice(`${values.name} added to your customers.`)
      setAddingCustomer(false)
      setSearch('')
      setTypeFilter('All types')
      setStatusFilter('Active')
      setDateFilter('Any time')
      setPage(1)
    }
    return true
  }

  function archiveCustomer() {
    if (!customerToArchive) return
    onCustomersChange((current) => current.map((customer) => customer.id === customerToArchive.id ? { ...customer, status: 'Archived' } : customer))
    onNotice(`${customerToArchive.name} archived. Historical sales are preserved.`)
    setCustomerToArchive(null)
  }

  function restoreCustomer(customer: Customer) {
    onCustomersChange((current) => current.map((item) => item.id === customer.id ? { ...item, status: 'Active' } : item))
    onNotice(`${customer.name} restored.`)
  }

  function changeSort(next: CustomerSort) {
    if (sortBy === next) setSortAscending((current) => !current)
    else { setSortBy(next); setSortAscending(next === 'name') }
    setPage(1)
  }

  return <section className="relationships-page">
    <div className="page-heading relationship-heading">
      <div><p className="eyebrow">RELATIONSHIPS</p><h1>Customers</h1><p className="page-subtitle">Manage customer information and relationships.</p></div>
      <button className="button button-primary" onClick={() => setAddingCustomer(true)}><Plus size={16} /> Add customer</button>
    </div>

    <section className="relationship-summary-grid">
      <RelationshipMetric label="Total customers" value={String(customers.length)} detail={`${customers.filter((customer) => customer.status === 'Active').length} active relationships`} icon={Users} tone="blue" />
      <RelationshipMetric label="New customers this month" value={String(newThisMonth)} detail="Joined this month" icon={UserRound} tone="green" />
      <RelationshipMetric label="Customers with balances" value={String(withBalance)} detail="Outstanding receivables" icon={Wallet} tone="amber" />
      <RelationshipMetric label="Total outstanding" value={formatCurrency(receivables)} detail="Across active customers" icon={CircleDollarSign} tone="violet" />
    </section>

    <section className="panel relationship-directory">
      <div className="relationship-directory-heading"><div><h2>Customer directory <span className="product-count">{visibleCustomers.length}</span></h2><p>Customer details, purchase history and outstanding balances.</p></div></div>
      <div className="relationship-toolbar">
        <label className="product-search"><Search size={16} /><input value={search} onChange={(event) => { setSearch(event.currentTarget.value); setPage(1) }} placeholder="Search name, phone or email..." aria-label="Search customers" />{search && <button aria-label="Clear customer search" onClick={() => { setSearch(''); setPage(1) }}>×</button>}</label>
        <div className="product-filters">
          <label className="filter-select"><select aria-label="Filter customer type" value={typeFilter} onChange={(event) => { setTypeFilter(event.currentTarget.value as typeof typeFilter); setPage(1) }}><option>All types</option><option>Individual</option><option>Business</option></select></label>
          <label className="filter-select"><select aria-label="Filter customer status" value={statusFilter} onChange={(event) => { setStatusFilter(event.currentTarget.value as CustomerStatusFilter); setPage(1) }}><option>All statuses</option><option>Active</option><option>Archived</option></select></label>
          <label className="filter-select relationship-date-filter"><select aria-label="Filter customer registration date" value={dateFilter} onChange={(event) => { setDateFilter(event.currentTarget.value as CustomerDateFilter); setPage(1) }}><option>Any time</option><option>This month</option><option>Last 30 days</option><option>This year</option></select></label>
        </div>
      </div>
      <div className="relationship-table-scroll"><table className="relationship-table customer-table">
        <thead><tr>
          <th><SortButton label="Customer" active={sortBy === 'name'} ascending={sortAscending} onClick={() => changeSort('name')} /></th><th>Type</th><th>Contact</th><th><SortButton label="Purchases" active={sortBy === 'purchases'} ascending={sortAscending} onClick={() => changeSort('purchases')} /></th><th><SortButton label="Balance" active={sortBy === 'balance'} ascending={sortAscending} onClick={() => changeSort('balance')} /></th><th>Last purchase</th><th>Status</th><th><span className="sr-only">Actions</span></th>
        </tr></thead>
        <tbody>{pageCustomers.map((customer) => {
          const purchases = salesFor(customer)
          const latest = [...purchases].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
          const balance = balanceFor(customer)
          return <tr key={customer.id}>
            <td><div className="relationship-name-cell"><span className={`relationship-avatar ${customer.type.toLowerCase()}`}>{getInitials(customer.name)}</span><div><Link to={`/customers/${customer.id}`} className="relationship-name-link">{customer.name}</Link><small>{customer.type === 'Business' ? customer.businessName || 'Business customer' : 'Individual customer'}</small></div></div></td>
            <td><span className={`relationship-type ${customer.type.toLowerCase()}`}>{customer.type === 'Business' ? <Building2 size={12} /> : <UserRound size={12} />}{customer.type}</span></td>
            <td><div className="relationship-contact"><span><Phone size={12} />{customer.phone}</span><small>{customer.email ? <><Mail size={11} />{customer.email}</> : 'No email provided'}</small></div></td>
            <td className="relationship-financial">{formatCurrency(purchaseFor(customer))}<small>{purchases.length} {purchases.length === 1 ? 'sale' : 'sales'}</small></td>
            <td className={balance > 0 ? 'relationship-balance-due' : 'relationship-financial'}>{formatCurrency(balance)}</td>
            <td className="relationship-muted">{latest ? formatDate(latest.createdAt) : '—'}</td>
            <td><RelationshipStatusBadge status={customer.status} /></td>
            <td><div className="relationship-row-actions"><Link className="row-action" aria-label={`View ${customer.name}`} title="View customer" to={`/customers/${customer.id}`}><ArrowRight size={14} /></Link><button className="row-action" aria-label={`Edit ${customer.name}`} title="Edit customer" onClick={() => setCustomerToEdit(customer)}><Pencil size={14} /></button>{customer.status === 'Active' ? <button className="row-action archive-action" aria-label={`Archive ${customer.name}`} title="Archive customer" onClick={() => setCustomerToArchive(customer)}><Archive size={14} /></button> : <button className="row-action restore-action" aria-label={`Restore ${customer.name}`} title="Restore customer" onClick={() => restoreCustomer(customer)}><ArchiveRestore size={14} /></button>}</div></td>
          </tr>
        })}</tbody>
      </table></div>
      {pageCustomers.length === 0 && <RelationshipEmpty title={customers.length ? 'No customers match your filters' : 'No customers yet'} description={customers.length ? 'Try adjusting your search or filters.' : 'Add your first customer to start building stronger relationships.'} onAdd={() => setAddingCustomer(true)} />}
      {visibleCustomers.length > 0 && <div className="relationship-pagination"><span>Showing <strong>{(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, visibleCustomers.length)}</strong> of <strong>{visibleCustomers.length}</strong> customers</span><div><button aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={15} /></button><span>Page {currentPage} of {totalPages}</span><button aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight size={15} /></button></div></div>}
    </section>
    {addingCustomer && <CustomerFormModal customer={null} onClose={() => setAddingCustomer(false)} onSave={saveCustomer} />}
    {customerToEdit && <CustomerFormModal customer={customerToEdit} onClose={() => setCustomerToEdit(null)} onSave={saveCustomer} />}
    {customerToArchive && <CustomerArchiveDialog customer={customerToArchive} onClose={() => setCustomerToArchive(null)} onConfirm={archiveCustomer} />}
  </section>
}

function SortButton({ label, active, ascending, onClick }: { label: string; active: boolean; ascending: boolean; onClick: () => void }) {
  return <button className={`relationship-sort${active ? ' active' : ''}`} onClick={onClick}>{label}<ArrowDownUp size={12} className={active && !ascending ? 'sort-descending' : ''} /></button>
}

function matchesDateFilter(value: string, filter: CustomerDateFilter) {
  if (filter === 'Any time') return true
  const date = new Date(value)
  const now = new Date()
  if (filter === 'This month') return date >= new Date(now.getFullYear(), now.getMonth(), 1)
  if (filter === 'Last 30 days') return date >= new Date(now.getTime() - 30 * 86_400_000)
  return date >= new Date(now.getFullYear(), 0, 1)
}
