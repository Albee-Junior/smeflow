import { lazy, Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, CalendarDays, ChevronDown, CircleDollarSign, CreditCard, Ellipsis, ReceiptText, RotateCcw, Search, ShoppingBag, Sparkles, Wallet } from 'lucide-react'
import { ReceiptModal, RefundModal } from '../../../components/sales/SalesDialogs'
import { formatCurrency } from '../../../utils/formatCurrency'
import type { PaymentMethod, PaymentStatus, RefundResult, Sale } from '../../../types/sales'

const SalesChart = lazy(() => import('../../../components/sales/SalesChart').then((module) => ({ default: module.SalesChart })))
type SalesDateRange = 'This week' | 'This month' | 'Last month' | 'This year' | 'All time'

interface SalesPageProps {
  sales: Sale[]
  onRefund: (result: RefundResult) => boolean
  onNotice: (message: string) => void
}

const dateRanges: SalesDateRange[] = ['This week', 'This month', 'Last month', 'This year', 'All time']
const paymentStatuses: Array<'All statuses' | PaymentStatus> = ['All statuses', 'Paid', 'Partially paid', 'Unpaid']
const paymentMethods: Array<'All methods' | PaymentMethod> = ['All methods', 'Cash', 'Mobile Money', 'Bank Transfer']

export function SalesPage({ sales, onRefund, onNotice }: SalesPageProps) {
  const [range, setRange] = useState<SalesDateRange>('This month')
  const [dateMenuOpen, setDateMenuOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [paymentStatus, setPaymentStatus] = useState<(typeof paymentStatuses)[number]>('All statuses')
  const [paymentMethod, setPaymentMethod] = useState<(typeof paymentMethods)[number]>('All methods')
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null)
  const [refundSale, setRefundSale] = useState<Sale | null>(null)

  const filteredByDate = useMemo(() => sales.filter((sale) => isInDateRange(sale.createdAt, range)), [sales, range])
  const visibleSales = useMemo(() => filteredByDate.filter((sale) => {
    const query = search.trim().toLocaleLowerCase()
    if (query && !sale.receiptNumber.toLocaleLowerCase().includes(query) && !sale.customerName.toLocaleLowerCase().includes(query)) return false
    if (paymentStatus !== 'All statuses' && sale.paymentStatus !== paymentStatus) return false
    return paymentMethod === 'All methods' || sale.paymentMethod === paymentMethod
  }), [filteredByDate, search, paymentStatus, paymentMethod])

  const totals = useMemo(() => {
    const grossSales = filteredByDate.reduce((total, sale) => total + sale.total, 0)
    const transactions = filteredByDate.length
    const outstanding = filteredByDate.reduce((total, sale) => total + sale.outstandingBalance, 0)
    return {
      grossSales,
      transactions,
      averageOrder: transactions ? grossSales / transactions : 0,
      outstanding,
      collected: filteredByDate.reduce((total, sale) => total + sale.amountPaid, 0),
    }
  }, [filteredByDate])

  const chartData = useMemo(() => buildSalesChart(filteredByDate), [filteredByDate])
  const hasFilters = search.trim() !== '' || paymentStatus !== 'All statuses' || paymentMethod !== 'All methods'

  return <section className="sales-page">
    <div className="page-heading sales-heading">
      <div><p className="eyebrow">BUSINESS MANAGEMENT</p><h1>Sales</h1><p className="page-subtitle">Track transactions, payments and your daily revenue.</p></div>
      <div className="sales-heading-actions">
        <div className="range-wrap">
          <button className="button button-secondary range-button" onClick={() => setDateMenuOpen((open) => !open)} aria-expanded={dateMenuOpen}><CalendarDays size={16} />{range}<ChevronDown size={15} /></button>
          {dateMenuOpen && <div className="range-menu">{dateRanges.map((item) => <button key={item} onClick={() => { setRange(item); setDateMenuOpen(false) }}>{item}</button>)}</div>}
        </div>
        <Link className="button button-primary" to="/sales/new"><ShoppingBag size={16} /> New sale</Link>
      </div>
    </div>

    <section className="sales-metric-grid" aria-label="Sales summary">
      <SalesMetric label="Total sales" amount={totals.grossSales} icon={ArrowUpRight} tone="blue" detail={`${formatCurrency(totals.collected)} collected`} />
      <SalesMetric label="Total transactions" amount={totals.transactions} icon={ReceiptText} tone="violet" detail={`${range.toLowerCase()}`} count />
      <SalesMetric label="Average order value" amount={totals.averageOrder} icon={CircleDollarSign} tone="green" detail="Per transaction" />
      <SalesMetric label="Outstanding payments" amount={totals.outstanding} icon={CreditCard} tone="amber" detail="Awaiting payment" />
    </section>

    <section className="panel sales-overview-chart">
      <div className="panel-header"><div><h2>Sales overview</h2><p>Revenue trends for {range.toLowerCase()}</p></div><span className="sales-chart-total"><Wallet size={15} />{formatCurrency(totals.grossSales)}</span></div>
      <Suspense fallback={<div className="revenue-chart chart-loading" aria-label="Loading sales chart"><span /></div>}><SalesChart data={chartData} /></Suspense>
      <div className="chart-legend"><span><i className="legend-dot revenue-dot" />Sales revenue</span></div>
    </section>

    <section className="panel sales-list-panel">
      <div className="sales-panel-title">
        <div><h2>Recent sales <span className="product-count">{visibleSales.length}</span></h2><p>Search receipts, review payment status or print a customer receipt.</p></div>
      </div>
      <div className="sales-toolbar">
        <label className="product-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder="Search receipt or customer..." aria-label="Search sales by receipt or customer" />{search && <button aria-label="Clear sales search" onClick={() => setSearch('')}><span aria-hidden="true">×</span></button>}</label>
        <div className="product-filters">
          <label className="filter-select"><select aria-label="Filter by payment status" value={paymentStatus} onChange={(event) => setPaymentStatus(event.currentTarget.value as (typeof paymentStatuses)[number])}>{paymentStatuses.map((status) => <option key={status}>{status}</option>)}</select></label>
          <label className="filter-select"><select aria-label="Filter by payment method" value={paymentMethod} onChange={(event) => setPaymentMethod(event.currentTarget.value as (typeof paymentMethods)[number])}>{paymentMethods.map((method) => <option key={method}>{method}</option>)}</select></label>
        </div>
      </div>
      <div className="sales-record-scroll"><table className="sales-record-table">
        <thead><tr><th>Receipt</th><th>Customer</th><th>Items</th><th>Date</th><th>Total</th><th>Paid</th><th>Balance</th><th>Payment</th><th>Sale status</th><th>Payment status</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{visibleSales.map((sale) => <tr key={sale.id}>
          <td><strong className="receipt-number">{sale.receiptNumber}</strong></td>
          <td><div className="sales-customer"><strong>{sale.customerName}</strong>{sale.customerPhone && <small>{sale.customerPhone}</small>}</div></td>
          <td><span className="sales-items-summary">{sale.items.length === 1 ? sale.items[0].productName : `${sale.items.length} products`}<small>{sale.items.reduce((quantity, item) => quantity + item.quantity, 0)} items</small></span></td>
          <td className="sales-date">{new Intl.DateTimeFormat('en-GH', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(sale.createdAt))}</td>
          <td className="sales-amount">{formatCurrency(sale.total)}</td><td>{formatCurrency(sale.amountPaid)}</td><td className={sale.outstandingBalance ? 'sales-balance-due' : 'sales-balance-paid'}>{formatCurrency(sale.outstandingBalance)}</td>
          <td><span className="sales-payment-method">{sale.paymentMethod}</span></td>
          <td><span className="sale-completed-status">{sale.saleStatus}</span></td>
          <td><span className={`status-pill ${sale.paymentStatus === 'Paid' ? 'completed' : sale.paymentStatus === 'Unpaid' ? 'refunded' : 'pending'}`}>{sale.refundStatus ?? sale.paymentStatus}</span></td>
          <td><div className="sales-row-actions"><button className="row-action" aria-label={`View receipt ${sale.receiptNumber}`} title="View receipt" onClick={() => setSelectedSale(sale)}><ReceiptText size={15} /></button>{sale.amountPaid > sale.refundedAmount && sale.items.some((item) => item.refundedQuantity < item.quantity) && <button className="row-action refund-row-action" aria-label={`Refund ${sale.receiptNumber}`} title="Refund sale" onClick={() => setRefundSale(sale)}><RotateCcw size={15} /></button>}<button className="row-action" aria-label={`More details ${sale.receiptNumber}`} title="Sale details" onClick={() => onNotice(`${sale.receiptNumber} · ${sale.items.map((item) => `${item.quantity} × ${item.productName}`).join(', ')}`)}><Ellipsis size={17} /></button></div></td>
        </tr>)}</tbody>
      </table>
      </div>
      {visibleSales.length === 0 && <div className="sales-empty-state"><span className="empty-icon"><Search size={20} /></span><strong>{sales.length === 0 ? 'No sales yet' : 'No sales match these filters'}</strong><p>{sales.length === 0 ? 'Completed sales will appear here.' : 'Try a different search, date range or payment filter.'}</p>{hasFilters && <button className="text-link" onClick={() => { setSearch(''); setPaymentStatus('All statuses'); setPaymentMethod('All methods') }}>Clear filters <ArrowRight size={14} /></button>}</div>}
      {visibleSales.length > 0 && <div className="product-table-footer">Showing <strong>{visibleSales.length}</strong> of <strong>{filteredByDate.length}</strong> transactions</div>}
    </section>

    <div className="sales-footnote"><Sparkles size={14} /><span>Sales totals include all recorded transactions in the selected date range. Refunds are tracked separately.</span></div>
    {selectedSale && <ReceiptModal sale={selectedSale} onClose={() => setSelectedSale(null)} />}
    {refundSale && <RefundModal sale={refundSale} onClose={() => setRefundSale(null)} onComplete={onRefund} />}
  </section>
}

function SalesMetric({ label, amount, icon: Icon, tone, detail, count = false }: { label: string; amount: number; icon: typeof ArrowUpRight; tone: string; detail: string; count?: boolean }) {
  return <article className="metric-card sales-summary-card">
    <span className={`metric-icon ${tone}`}><Icon size={18} /></span>
    <p className="metric-label">{label}</p>
    <div className="metric-value">{count ? amount.toLocaleString('en-GH') : formatCurrency(amount)}</div>
    <div className="sales-metric-detail">{detail}</div>
  </article>
}

function isInDateRange(dateValue: string, range: SalesDateRange) {
  if (range === 'All time') return true
  const date = new Date(dateValue)
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (range === 'This week') {
    const day = (start.getDay() + 6) % 7
    start.setDate(start.getDate() - day)
    return date >= start
  }
  if (range === 'This month') return date >= new Date(now.getFullYear(), now.getMonth(), 1)
  if (range === 'Last month') return date >= new Date(now.getFullYear(), now.getMonth() - 1, 1) && date < new Date(now.getFullYear(), now.getMonth(), 1)
  return date >= new Date(now.getFullYear(), 0, 1)
}

function buildSalesChart(sales: Sale[]) {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date()
    date.setDate(date.getDate() - (6 - index))
    const key = date.toDateString()
    const total = sales.filter((sale) => new Date(sale.createdAt).toDateString() === key).reduce((sum, sale) => sum + sale.total, 0)
    return { day: new Intl.DateTimeFormat('en-GH', { weekday: 'short' }).format(date), sales: total }
  })
}
