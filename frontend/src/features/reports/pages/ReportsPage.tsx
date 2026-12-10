import { useMemo, useState } from 'react'
import { Area, AreaChart, Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Download, Printer, TrendingUp, Wallet, ShoppingBag, CircleDollarSign, Package, FileText, CalendarRange, ArrowDownToLine } from 'lucide-react'
import { formatCurrency } from '../../../utils/formatCurrency'
import type { Expense } from '../../expenses/types/expense'
import type { Invoice } from '../../invoices/types/invoice'
import { getInvoiceStatus } from '../../invoices/types/invoice'
import type { Product } from '../../../types/products'
import type { Sale, StockMovement } from '../../../types/sales'
import type { Customer } from '../../customers/types/customer'

interface ReportsPageProps {
  sales: Sale[]
  expenses: Expense[]
  invoices: Invoice[]
  products: Product[]
  stockMovements: StockMovement[]
  customers: Customer[]
}

type Preset = 'Today' | 'This week' | 'This month' | 'This quarter' | 'This year' | 'Custom'
const presets: Preset[] = ['Today', 'This week', 'This month', 'This quarter', 'This year', 'Custom']
const colors = ['#60a5fa', '#34d399', '#fbbf24', '#a78bfa', '#fb7185', '#22d3ee']

export function ReportsPage({ sales, expenses, invoices, products, stockMovements, customers }: ReportsPageProps) {
  const [preset, setPreset] = useState<Preset>('This month')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const range = useMemo(() => resolveRange(preset, customFrom, customTo), [preset, customFrom, customTo])
  const inRangeSales = useMemo(() => sales.filter((sale) => sale.saleStatus === 'Completed' && within(sale.createdAt, range)), [sales, range])
  const inRangeExpenses = useMemo(() => expenses.filter((expense) => !expense.archived && within(expense.expenseDate, range)), [expenses, range])
  const inRangeInvoices = useMemo(() => invoices.filter((invoice) => !['Cancelled', 'Draft'].includes(invoice.status) && within(invoice.issueDate, range)), [invoices, range])
  const productsActive = useMemo(() => products.filter((product) => !product.archived), [products])
  const salesRevenue = cents(inRangeSales.reduce((sum, sale) => sum + Math.max(0, sale.total - sale.refundedAmount), 0))
  const expenseTotal = cents(inRangeExpenses.reduce((sum, expense) => sum + expense.amount, 0))
  const receivables = cents(inRangeSales.reduce((sum, sale) => sum + Math.max(0, sale.outstandingBalance), 0)
    + inRangeInvoices.filter((invoice) => invoice.status !== 'Draft').reduce((sum, invoice) => sum + Math.max(0, invoice.total - invoice.amountPaid), 0))
  const cogsResult = calculateCogs(inRangeSales)
  const grossProfit = cogsResult === null ? null : cents(salesRevenue - cogsResult)
  const netResult = grossProfit === null ? null : cents(grossProfit - expenseTotal)
  const trend = useMemo(() => buildTrend(inRangeSales, inRangeExpenses, range), [inRangeSales, inRangeExpenses, range])
  const salesByMethod = useMemo(() => buildSalesByMethod(inRangeSales), [inRangeSales])
  const productSales = useMemo(() => buildSalesByProduct(inRangeSales), [inRangeSales])
  const customerSales = useMemo(() => buildSalesByCustomer(inRangeSales), [inRangeSales])
  const expenseCategories = useMemo(() => buildExpenseCategories(inRangeExpenses), [inRangeExpenses])
  const lowStock = productsActive.filter((product) => product.availableStock > 0 && product.availableStock <= product.lowStockThreshold)
  const outOfStock = productsActive.filter((product) => product.availableStock === 0)
  const inventoryUnits = productsActive.reduce((sum, product) => sum + product.availableStock, 0)
  const inventoryValue = cents(productsActive.reduce((sum, product) => sum + product.costPrice * product.availableStock, 0))
  const invoiceStats = useMemo(() => {
    const reportInvoices = invoices.filter((invoice) => !['Cancelled', 'Draft'].includes(invoice.status) && within(invoice.issueDate, range)).map((invoice) => ({ ...invoice, status: getInvoiceStatus(invoice) }))
    const recordedPayments = invoices.filter((invoice) => invoice.status !== 'Cancelled').flatMap((invoice) => invoice.payments).filter((payment) => within(payment.date, range))
    return {
      issued: reportInvoices.length,
      paid: reportInvoices.filter((invoice) => invoice.status === 'Paid').length,
      partial: reportInvoices.filter((invoice) => invoice.status === 'Partially Paid').length,
      overdue: reportInvoices.filter((invoice) => invoice.status === 'Overdue').length,
      balance: cents(reportInvoices.filter((invoice) => invoice.status !== 'Draft').reduce((sum, invoice) => sum + Math.max(0, invoice.total - invoice.amountPaid), 0)),
      collected: cents(recordedPayments.reduce((sum, payment) => sum + payment.amount, 0)),
      payments: recordedPayments,
    }
  }, [invoices, range])
  const movements = stockMovements.filter((movement) => within(movement.date, range)).slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8)
  const activity = buildActivity(inRangeSales, inRangeExpenses, inRangeInvoices, customers, range)
  const expensePaid = cents(inRangeExpenses.reduce((sum, expense) => sum + expense.payments.reduce((paid, payment) => paid + payment.amount, 0), 0))
  const largestExpenses = inRangeExpenses.slice().sort((a, b) => b.amount - a.amount).slice(0, 5)
  const collectionTrend = useMemo(() => buildCollectionTrend(invoiceStats.payments, range), [invoiceStats.payments, range])

  function exportSales() {
    exportCsv('smeflow-sales-report.csv', [['Report', 'Sales report'], ['Period', range.label], [], ['Receipt', 'Customer', 'Date', 'Revenue', 'Collected', 'Refunded', 'Payment method'], ...inRangeSales.map((sale) => [sale.receiptNumber, sale.customerName, sale.createdAt.slice(0, 10), Math.max(0, sale.total - sale.refundedAmount).toFixed(2), Math.max(0, sale.amountPaid - sale.refundedAmount).toFixed(2), sale.refundedAmount.toFixed(2), sale.paymentMethod])])
  }
  function exportExpenses() {
    exportCsv('smeflow-expense-report.csv', [['Report', 'Expense report'], ['Period', range.label], [], ['Expense', 'Category', 'Date', 'Amount', 'Status'], ...inRangeExpenses.map((expense) => [expense.title, expense.category, expense.expenseDate.slice(0, 10), expense.amount.toFixed(2), expense.paymentStatus])])
  }
  function exportInventory() {
    exportCsv('smeflow-inventory-report.csv', [['Report', 'Inventory report'], ['Snapshot date', dateKey(new Date())], [], ['Product', 'SKU', 'Category', 'Units', 'Unit cost', 'Valuation', 'Status'], ...productsActive.map((product) => [product.name, product.sku, product.category, String(product.availableStock), product.costPrice.toFixed(2), (product.costPrice * product.availableStock).toFixed(2), product.availableStock === 0 ? 'Out of stock' : product.availableStock <= product.lowStockThreshold ? 'Low stock' : 'In stock'])])
  }
  function exportInvoices() {
    const reportInvoices = invoices.filter((invoice) => !['Cancelled', 'Draft'].includes(invoice.status) && within(invoice.issueDate, range))
    exportCsv('smeflow-invoice-collection-report.csv', [['Report', 'Invoice and collection report'], ['Period', range.label], [], ['Invoice', 'Customer', 'Issue date', 'Due date', 'Total', 'Amount paid', 'Outstanding', 'Status'], ...reportInvoices.map((invoice) => [invoice.number, invoice.customerName, invoice.issueDate, invoice.dueDate, invoice.total.toFixed(2), invoice.amountPaid.toFixed(2), Math.max(0, invoice.total - invoice.amountPaid).toFixed(2), getInvoiceStatus(invoice)])])
  }

  return <section className="business-module-page report-page">
    <div className="page-heading module-heading"><div><p className="eyebrow">BUSINESS INTELLIGENCE</p><h1>Reports &amp; Analytics</h1><p className="page-subtitle">A clear view of business performance from your recorded transactions.</p></div><div className="report-heading-actions"><button className="button button-secondary" onClick={() => window.print()}><Printer size={15} /> Print report</button></div></div>
    <section className="report-filter-bar"><div><CalendarRange size={16} /><strong>Reporting period</strong><span>{range.label}</span></div><div className="report-filter-controls"><select aria-label="Report date range" value={preset} onChange={(event) => setPreset(event.currentTarget.value as Preset)}>{presets.map((item) => <option key={item}>{item}</option>)}</select>{preset === 'Custom' && <><input aria-label="Report start date" type="date" value={customFrom} onChange={(event) => setCustomFrom(event.currentTarget.value)} /><input aria-label="Report end date" type="date" value={customTo} onChange={(event) => setCustomTo(event.currentTarget.value)} /></>}</div></section>
    <div className="module-metric-grid report-metric-grid">
      <ReportMetric label="Total revenue" value={formatCurrency(salesRevenue)} detail={`${inRangeSales.length} completed sales · net of refunds`} icon={TrendingUp} />
      <ReportMetric label="Total expenses" value={formatCurrency(expenseTotal)} detail={`${inRangeExpenses.length} active records`} icon={Wallet} />
      <ReportMetric label="Estimated gross profit" value={grossProfit === null ? '—' : formatCurrency(grossProfit)} detail={grossProfit === null ? 'Historical product cost not available' : 'Revenue less cost of goods sold'} icon={CircleDollarSign} />
      <ReportMetric label="Outstanding receivables" value={formatCurrency(receivables)} detail="Open sales and invoices" icon={FileText} />
    </div>
    <section className="panel report-chart-panel"><div className="panel-header"><div><h2>Revenue versus expenses</h2><p>Recorded activity · {range.label}</p></div><button className="row-action report-export-button" title="Export sales CSV" onClick={exportSales}><Download size={15} /></button></div>
      {trend.some((point) => point.revenue || point.expenses) ? <ResponsiveContainer width="100%" height={280}><ComposedChart data={trend} margin={{ top: 16, right: 12, left: 0, bottom: 0 }}><CartesianGrid stroke="#28364a" vertical={false} /><XAxis dataKey="day" tick={{ fill: '#8fa0b7', fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#8fa0b7', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(value: number) => `₵${value}`} /><Tooltip formatter={(value) => formatCurrency(Number(value ?? 0))} contentStyle={{ background: '#101827', border: '1px solid #334155', borderRadius: 8, color: '#e2e8f0' }} /><Legend /><Bar dataKey="revenue" name="Revenue (net of refunds)" fill="#60a5fa" radius={[4, 4, 0, 0]} /><Line dataKey="expenses" name="Expenses" stroke="#fbbf24" strokeWidth={2} dot={{ r: 3 }} /></ComposedChart></ResponsiveContainer> : <ReportEmpty message="No revenue or expense data for this period." />}
    </section>
    <div className="report-grid-two">
      <section className="panel report-panel"><div className="panel-header"><div><h2>Sales trend</h2><p>Completed sales revenue</p></div><button className="row-action" aria-label="Export sales data" onClick={exportSales}><Download size={14} /></button></div>{inRangeSales.length ? <ResponsiveContainer width="100%" height={220}><AreaChart data={trend}><defs><linearGradient id="salesReportFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#3b82f6" stopOpacity={0.3} /><stop offset="100%" stopColor="#3b82f6" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#28364a" vertical={false} /><XAxis dataKey="day" tick={{ fill: '#8fa0b7', fontSize: 9 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#8fa0b7', fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(value: number) => `₵${value}`} /><Tooltip formatter={(value) => formatCurrency(Number(value ?? 0))} contentStyle={{ background: '#101827', border: '1px solid #334155', borderRadius: 8 }} /><Area dataKey="revenue" name="Revenue" stroke="#60a5fa" fill="url(#salesReportFill)" strokeWidth={2} /></AreaChart></ResponsiveContainer> : <ReportEmpty message="No sales in this period." />}</section>
      <section className="panel report-panel"><div className="panel-header"><div><h2>Expense categories</h2><p>Active expenses recorded in period</p></div><button className="row-action" aria-label="Export expense data" onClick={exportExpenses}><Download size={14} /></button></div>{expenseCategories.length ? <div className="module-pie-wrap report-pie-wrap"><ResponsiveContainer width="48%" height={200}><PieChart><Pie data={expenseCategories} dataKey="amount" nameKey="name" innerRadius={45} outerRadius={72} paddingAngle={3}>{expenseCategories.map((entry, index) => <Cell key={entry.name} fill={colors[index % colors.length]} />)}</Pie><Tooltip formatter={(value) => formatCurrency(Number(value ?? 0))} contentStyle={{ background: '#101827', border: '1px solid #334155', borderRadius: 8 }} /></PieChart></ResponsiveContainer><div className="module-legend">{expenseCategories.slice(0, 5).map((entry, index) => <div key={entry.name}><i style={{ background: colors[index % colors.length] }} /><span>{entry.name}</span><strong>{formatCurrency(entry.amount)}</strong></div>)}</div></div> : <ReportEmpty message="No expense category data." />}</section>
    </div>
    <div className="report-grid-two">
      <section className="panel report-panel"><div className="panel-header"><div><h2>Sales report</h2><p>Completed sales · net of refunded amounts</p></div></div><div className="report-sales-summary"><div><span>Transactions</span><strong>{inRangeSales.length}</strong></div><div><span>Average order value</span><strong>{formatCurrency(inRangeSales.length ? salesRevenue / inRangeSales.length : 0)}</strong></div></div>{salesByMethod.length ? <div className="report-ranking-list">{salesByMethod.map((item) => <div key={item.name}><span>{item.name}<small>{item.count} transaction{item.count === 1 ? '' : 's'}</small></span><strong>{formatCurrency(item.amount)}</strong></div>)}</div> : <ReportEmpty message="No payment method data." />}</section>
      <section className="panel report-panel"><div className="panel-header"><div><h2>Profit estimate</h2><p>Not audited accounting profit</p></div></div><div className="report-profit-list"><div><span>Sales revenue (after refunds)</span><strong>{formatCurrency(salesRevenue)}</strong></div><div><span>Cost of goods sold</span><strong>{cogsResult === null ? 'Unavailable' : `−${formatCurrency(cogsResult)}`}</strong></div><div className="report-profit-highlight"><span>Estimated gross profit</span><strong>{grossProfit === null ? 'Unavailable' : formatCurrency(grossProfit)}</strong></div><div><span>Operating expenses</span><strong>−{formatCurrency(expenseTotal)}</strong></div><div className="report-profit-highlight net"><span>Estimated net operating result</span><strong>{netResult === null ? 'Unavailable' : formatCurrency(netResult)}</strong></div></div>{cogsResult === null && <p className="report-footnote">Profit estimate is withheld because one or more sale items do not have a historical cost snapshot.</p>}</section>
    </div>
    <div className="report-grid-two">
      <section className="panel report-panel"><div className="panel-header"><div><h2>Expense report</h2><p>Active expense records in the reporting period</p></div><button className="row-action" aria-label="Export expense data" onClick={exportExpenses}><Download size={14} /></button></div><div className="report-sales-summary"><div><span>Recorded expenses</span><strong>{formatCurrency(expenseTotal)}</strong></div><div><span>Paid so far</span><strong>{formatCurrency(expensePaid)}</strong></div><div><span>Unpaid balance</span><strong>{formatCurrency(Math.max(0, expenseTotal - expensePaid))}</strong></div></div><div className="report-ranking-list">{largestExpenses.map((expense) => <div key={expense.id}><span>{expense.title}<small>{expense.category} · {formatDate(expense.expenseDate)}</small></span><strong>{formatCurrency(expense.amount)}</strong></div>)}{!largestExpenses.length && <ReportEmpty message="No expenses in this period." />}</div></section>
      <section className="panel report-panel"><div className="panel-header"><div><h2>Invoice collection trend</h2><p>Payments received during this period (not sales revenue)</p></div></div>{collectionTrend.length ? <ResponsiveContainer width="100%" height={215}><AreaChart data={collectionTrend}><defs><linearGradient id="invoiceCollectionFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#34d399" stopOpacity={0.28} /><stop offset="100%" stopColor="#34d399" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#28364a" vertical={false} /><XAxis dataKey="day" tick={{ fill: '#8fa0b7', fontSize: 9 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#8fa0b7', fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(value: number) => `₵${value}`} /><Tooltip formatter={(value) => formatCurrency(Number(value ?? 0))} contentStyle={{ background: '#101827', border: '1px solid #334155', borderRadius: 8 }} /><Area dataKey="amount" name="Invoice collections" stroke="#34d399" fill="url(#invoiceCollectionFill)" strokeWidth={2} /></AreaChart></ResponsiveContainer> : <ReportEmpty message="No invoice payments in this period." />}</section>
    </div>
    <div className="report-grid-two">
      <section className="panel report-panel"><div className="panel-header"><div><h2>Top-selling products</h2><p>Net quantities sold after refunds</p></div></div>{productSales.length ? <div className="report-ranking-list">{productSales.slice(0, 6).map((item) => <div key={item.name}><span>{item.name}<small>{item.quantity} unit{item.quantity === 1 ? '' : 's'} sold</small></span><strong>{formatCurrency(item.amount)}</strong></div>)}</div> : <ReportEmpty message="No product sales in this period." />}</section>
      <section className="panel report-panel"><div className="panel-header"><div><h2>Sales by customer</h2><p>Completed transactions · net of refunds</p></div></div>{customerSales.length ? <div className="report-ranking-list">{customerSales.slice(0, 6).map((item) => <div key={item.name}><span>{item.name}<small>{item.count} transaction{item.count === 1 ? '' : 's'}</small></span><strong>{formatCurrency(item.amount)}</strong></div>)}</div> : <ReportEmpty message="No customer sales in this period." />}</section>
    </div>
    <div className="report-grid-two report-inventory-grid">
      <section className="panel report-panel"><div className="panel-header"><div><h2>Inventory snapshot</h2><p>Active catalog · current stock levels</p></div><button className="row-action" aria-label="Export inventory CSV" onClick={exportInventory}><Download size={14} /></button></div><div className="report-inventory-stats"><div><Package size={16} /><span>Active products</span><strong>{productsActive.length}</strong></div><div><ShoppingBag size={16} /><span>Available units</span><strong>{inventoryUnits.toLocaleString('en-GH')}</strong></div><div><CircleDollarSign size={16} /><span>Inventory valuation</span><strong>{formatCurrency(inventoryValue)}</strong></div><div className="warning"><ArrowDownToLine size={16} /><span>Low / out of stock</span><strong>{lowStock.length} / {outOfStock.length}</strong></div></div><div className="report-stock-list">{[...lowStock, ...outOfStock].slice(0, 6).map((product) => <div key={product.id}><span>{product.name}<small>{product.sku}</small></span><strong className={product.availableStock === 0 ? 'is-danger' : 'is-warning'}>{product.availableStock} units</strong></div>)}{lowStock.length + outOfStock.length === 0 && <ReportEmpty message="No low-stock or out-of-stock products." />}</div></section>
      <section className="panel report-panel"><div className="panel-header"><div><h2>Invoice collections</h2><p>Invoices issued within selected period</p></div><button className="row-action" aria-label="Export invoice report" onClick={exportInvoices}><Download size={14} /></button></div><div className="report-invoice-stats"><div><span>Invoices issued</span><strong>{invoiceStats.issued}</strong></div><div><span>Paid</span><strong>{invoiceStats.paid}</strong></div><div><span>Partially paid</span><strong>{invoiceStats.partial}</strong></div><div><span>Overdue</span><strong>{invoiceStats.overdue}</strong></div><div><span>Outstanding receivables</span><strong>{formatCurrency(invoiceStats.balance)}</strong></div><div><span>Payments collected in period</span><strong>{formatCurrency(invoiceStats.collected)}</strong></div></div></section>
    </div>
    <div className="report-grid-two">
      <section className="panel report-panel"><div className="panel-header"><div><h2>Recent stock movements</h2><p>Movement records in selected period</p></div></div>{movements.length ? <div className="report-activity-list">{movements.map((item) => <div key={item.id}><span className={`movement-sign ${item.type}`}>{item.type === 'add' ? '+' : '−'}</span><span>{item.productName}<small>{item.reason} · {formatDate(item.date)}</small></span><strong>{item.type === 'add' ? '+' : '−'}{item.quantity}</strong></div>)}</div> : <ReportEmpty message="No stock movement history for this period." />}</section>
      <section className="panel report-panel"><div className="panel-header"><div><h2>Recent business activity</h2><p>Revenue, expenses and invoice activity</p></div></div>{activity.length ? <div className="report-activity-list">{activity.slice(0, 8).map((item) => <div key={item.id}><span className={`report-activity-icon ${item.type}`}>{item.icon === 'sale' ? <ShoppingBag size={14} /> : item.icon === 'expense' ? <Wallet size={14} /> : <FileText size={14} />}</span><span>{item.title}<small>{formatDate(item.date)} · {item.detail}</small></span><strong>{item.amount ? formatCurrency(item.amount) : '—'}</strong></div>)}</div> : <ReportEmpty message="No business activity in this period." />}</section>
    </div>
    <p className="report-disclaimer">Reports are based on mock records entered in SMEFlow. Profit is an estimate, not audited accounting information or tax advice.</p>
  </section>
}

function ReportMetric({ label, value, detail, icon: Icon }: { label: string; value: string; detail: string; icon: typeof TrendingUp }) {
  return <article className="metric-card module-metric-card"><span className="module-metric-icon"><Icon size={17} /></span><small>{label}</small><strong>{value}</strong><span>{detail}</span></article>
}

function ReportEmpty({ message }: { message: string }) {
  return <div className="module-empty"><span><FileText size={17} /></span><strong>{message}</strong></div>
}

function resolveRange(preset: Preset, customFrom: string, customTo: string) {
  const today = new Date()
  const end = dateKey(today)
  const startDate = new Date(today)
  if (preset === 'Today') return { start: end, end, label: formatDate(end) }
  if (preset === 'This week') {
    const mondayOffset = (today.getDay() + 6) % 7
    startDate.setDate(today.getDate() - mondayOffset)
  } else if (preset === 'This month') startDate.setDate(1)
  else if (preset === 'This quarter') {
    startDate.setMonth(Math.floor(today.getMonth() / 3) * 3, 1)
  } else if (preset === 'This year') startDate.setMonth(0, 1)
  else {
    const start = customFrom || '0000-01-01'
    const endDate = customTo || end
    return { start, end: endDate, label: `${customFrom ? formatDate(customFrom) : 'Start'} – ${customTo ? formatDate(customTo) : 'Today'}` }
  }
  const start = dateKey(startDate)
  return { start, end, label: `${formatDate(start)} – ${formatDate(end)}` }
}

function within(value: string, range: { start: string; end: string }) {
  const day = value.slice(0, 10)
  return day >= range.start && day <= range.end
}

function dateKey(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

function monthDistance(start: string, end: string) {
  const [startYear, startMonth] = start.split('-').map(Number)
  const [endYear, endMonth] = end.split('-').map(Number)
  return (endYear - startYear) * 12 + endMonth - startMonth
}

function buildTrend(sales: Sale[], expenses: Expense[], range: { start: string; end: string }) {
  const grouped = new Map<string, { revenue: number; expenses: number }>()
  const monthly = monthDistance(range.start, range.end) >= 2
  for (const sale of sales) {
    const key = sale.createdAt.slice(0, monthly ? 7 : 10)
    const point = grouped.get(key) ?? { revenue: 0, expenses: 0 }
    point.revenue += Math.max(0, sale.total - sale.refundedAmount)
    grouped.set(key, point)
  }
  for (const expense of expenses) {
    const key = expense.expenseDate.slice(0, monthly ? 7 : 10)
    const point = grouped.get(key) ?? { revenue: 0, expenses: 0 }
    point.expenses += expense.amount
    grouped.set(key, point)
  }
  return [...grouped].sort(([a], [b]) => a.localeCompare(b)).slice(-14).map(([key, point]) => ({ day: new Intl.DateTimeFormat('en-GH', monthly ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' }).format(new Date(`${key}${monthly ? '-15' : ''}T12:00:00`)), ...point }))
}

function buildSalesByMethod(sales: Sale[]) {
  const map = new Map<string, { amount: number; count: number }>()
  for (const sale of sales) {
    const point = map.get(sale.paymentMethod) ?? { amount: 0, count: 0 }
    point.amount += Math.max(0, sale.total - sale.refundedAmount)
    point.count += 1
    map.set(sale.paymentMethod, point)
  }
  return [...map].map(([name, value]) => ({ name, ...value })).sort((a, b) => b.amount - a.amount)
}

function buildSalesByProduct(sales: Sale[]) {
  const map = new Map<string, { quantity: number; amount: number }>()
  for (const sale of sales) for (const item of sale.items) {
    const keptQuantity = Math.max(0, item.quantity - item.refundedQuantity)
    const point = map.get(item.productName) ?? { quantity: 0, amount: 0 }
    point.quantity += keptQuantity
    point.amount += keptQuantity * item.unitPrice
    map.set(item.productName, point)
  }
  return [...map].map(([name, value]) => ({ name, ...value })).sort((a, b) => b.quantity - a.quantity)
}

function buildSalesByCustomer(sales: Sale[]) {
  const map = new Map<string, { amount: number; count: number }>()
  for (const sale of sales) {
    const point = map.get(sale.customerName) ?? { amount: 0, count: 0 }
    point.amount += Math.max(0, sale.total - sale.refundedAmount)
    point.count += 1
    map.set(sale.customerName, point)
  }
  return [...map].map(([name, value]) => ({ name, ...value })).sort((a, b) => b.amount - a.amount)
}

function buildExpenseCategories(expenses: Expense[]) {
  const map = new Map<string, number>()
  for (const expense of expenses) map.set(expense.category, (map.get(expense.category) ?? 0) + expense.amount)
  return [...map].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount)
}

function calculateCogs(sales: Sale[]) {
  if (!sales.length) return null
  if (sales.some((sale) => sale.items.some((item) => typeof item.unitCost !== 'number' || !Number.isFinite(item.unitCost)))) return null
  return sales.reduce((sum, sale) => sum + sale.items.reduce((lineSum, item) => {
    const restocked = sale.refunds.flatMap((refund) => refund.items).filter((refund) => refund.productId === item.productId && refund.restock).reduce((quantity, refund) => quantity + refund.quantity, 0)
    return lineSum + Math.max(0, item.quantity - restocked) * (item.unitCost ?? 0)
  }, 0), 0)
}

function buildCollectionTrend(payments: Array<{ date: string; amount: number }>, range: { start: string; end: string }) {
  const totals = new Map<string, number>()
  const monthly = monthDistance(range.start, range.end) >= 2
  for (const payment of payments) {
    const date = payment.date.slice(0, monthly ? 7 : 10)
    totals.set(date, (totals.get(date) ?? 0) + payment.amount)
  }
  return [...totals].sort(([a], [b]) => a.localeCompare(b)).slice(-10).map(([key, amount]) => ({ day: new Intl.DateTimeFormat('en-GH', monthly ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' }).format(new Date(`${key}${monthly ? '-15' : ''}T12:00:00`)), amount }))
}

function buildActivity(sales: Sale[], expenses: Expense[], invoices: Invoice[], customers: Customer[], range: { start: string; end: string }) {
  const rows = [
    ...sales.map((sale) => ({ id: `sale-${sale.id}`, title: `Sale · ${sale.customerName}`, date: sale.createdAt, amount: Math.max(0, sale.total - sale.refundedAmount), detail: sale.receiptNumber, type: 'sale' as const, icon: 'sale' })),
    ...expenses.map((expense) => ({ id: `expense-${expense.id}`, title: `Expense · ${expense.title}`, date: expense.expenseDate, amount: expense.amount, detail: expense.category, type: 'expense' as const, icon: 'expense' })),
    ...invoices.map((invoice) => ({ id: `invoice-${invoice.id}`, title: `Invoice · ${invoice.customerName}`, date: invoice.createdAt, amount: invoice.total, detail: invoice.number, type: 'invoice' as const, icon: 'invoice' })),
    ...customers.filter((customer) => within(customer.registeredAt, range)).map((customer) => ({ id: `customer-${customer.id}`, title: `Customer added · ${customer.name}`, date: customer.registeredAt, amount: 0, detail: customer.businessName || customer.type, type: 'customer' as const, icon: 'invoice' })),
  ]
  return rows.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8)
}

function cents(amount: number) {
  return Math.round((amount + Number.EPSILON) * 100) / 100
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium' }).format(new Date(`${value.slice(0, 10)}T12:00:00`))
}

function exportCsv(name: string, rows: string[][]) {
  const content = rows.map((row) => row.map((field) => `"${field.replaceAll('"', '""')}"`).join(',')).join('\r\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  link.download = name
  link.click()
  URL.revokeObjectURL(link.href)
}
