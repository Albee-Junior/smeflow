import { useMemo, useState, type FormEvent } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Archive, CalendarDays, Check, ChevronDown, CircleDollarSign, Download, FileText, Pencil, Plus, Search, Wallet, X } from 'lucide-react'
import { formatCurrency } from '../../../utils/formatCurrency'
import { defaultExpenseCategories } from '../data/expenses'
import type { Expense, ExpenseFormValues, ExpensePayment } from '../types/expense'
import type { Supplier } from '../../suppliers/types/supplier'

interface ExpensesPageProps {
  expenses: Expense[]
  onExpensesChange: (expenses: Expense[] | ((current: Expense[]) => Expense[])) => void
  suppliers: Supplier[]
  onNotice: (message: string) => void
}

const methods = ['Cash', 'Mobile Money', 'Bank Transfer'] as const
const today = () => new Date().toISOString().slice(0, 10)

export function ExpensesPage({ expenses, onExpensesChange, suppliers, onNotice }: ExpensesPageProps) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All categories')
  const [status, setStatus] = useState('All statuses')
  const [sort, setSort] = useState('Newest first')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [categories, setCategories] = useState(defaultExpenseCategories)
  const [modal, setModal] = useState<'create' | 'edit' | 'details' | 'payment' | null>(null)
  const [selected, setSelected] = useState<Expense | null>(null)
  const [confirmArchive, setConfirmArchive] = useState<Expense | null>(null)

  const activeExpenses = expenses.filter((expense) => !expense.archived)
  const visible = useMemo(() => activeExpenses.filter((expense) => {
    const text = `${expense.title} ${expense.description} ${expense.referenceNumber}`.toLocaleLowerCase()
    const date = expense.expenseDate.slice(0, 10)
    return (!query || text.includes(query.toLocaleLowerCase()))
      && (category === 'All categories' || expense.category === category)
      && (status === 'All statuses' || expense.paymentStatus === status)
      && (!startDate || date >= startDate)
      && (!endDate || date <= endDate)
  }).sort((a, b) => sort === 'Oldest first' ? a.expenseDate.localeCompare(b.expenseDate) : sort === 'Amount: high to low' ? b.amount - a.amount : sort === 'Amount: low to high' ? a.amount - b.amount : b.expenseDate.localeCompare(a.expenseDate)), [activeExpenses, query, category, status, sort, startDate, endDate])

  const monthPrefix = today().slice(0, 7)
  const totals = activeExpenses.reduce((sum, expense) => {
    sum.total += expense.amount
    sum.paid += expense.payments.reduce((paid, payment) => paid + payment.amount, 0)
    if (expense.expenseDate.slice(0, 7) === monthPrefix) sum.month += expense.amount
    return sum
  }, { total: 0, month: 0, paid: 0 })
  const trend = useMemo(() => buildTrend(visible, startDate, endDate), [visible, startDate, endDate])
  const breakdown = useMemo(() => buildCategories(visible), [visible])
  const outstanding = Math.max(0, totals.total - totals.paid)

  function saveExpense(values: ExpenseFormValues) {
    const amount = cents(values.amount)
    const payments: ExpensePayment[] = values.paymentStatus === 'Paid' ? [{ id: crypto.randomUUID(), amount, method: values.paymentMethod, reference: values.referenceNumber, date: values.expenseDate }] : []
    if (selected && modal === 'edit') {
      const alreadyPaid = selected.payments.reduce((sum, payment) => sum + payment.amount, 0)
      if (amount < alreadyPaid) {
        onNotice('Amount cannot be lower than payments already recorded.')
        return false
      }
      if (values.paymentStatus === 'Unpaid' && alreadyPaid >= amount) {
        onNotice('This expense is fully paid. Keep its payment history or adjust the expense amount first.')
        return false
      }
      const additionalPayment = values.paymentStatus === 'Paid' && alreadyPaid < amount
        ? [{ id: crypto.randomUUID(), amount: cents(amount - alreadyPaid), method: values.paymentMethod, reference: values.referenceNumber, date: values.expenseDate }]
        : []
      onExpensesChange((current) => current.map((expense) => expense.id === selected.id ? {
        ...expense,
        ...values,
        amount,
        payments: [...expense.payments, ...additionalPayment],
        paymentStatus: getExpensePaymentStatus(amount, [...expense.payments, ...additionalPayment]),
      } : expense))
      onNotice('Expense updated.')
    } else {
      onExpensesChange((current) => [{ ...values, amount, id: crypto.randomUUID(), createdAt: new Date().toISOString(), archived: false, payments }, ...current])
      onNotice('Expense added.')
    }
    setModal(null)
    setSelected(null)
    return true
  }

  function recordPayment(expense: Expense, amount: number, method: ExpensePayment['method'], reference: string, date: string) {
    const balance = expense.amount - expense.payments.reduce((sum, payment) => sum + payment.amount, 0)
    if (!Number.isFinite(amount) || amount <= 0 || amount > balance || !date) {
      onNotice('Payment must be greater than zero and no more than the remaining balance.')
      return
    }
    const payment: ExpensePayment = { id: crypto.randomUUID(), amount: cents(amount), method, reference, date }
    onExpensesChange((current) => current.map((item) => {
      if (item.id !== expense.id) return item
      const payments = [...item.payments, payment]
      return { ...item, payments, paymentMethod: method, paymentStatus: getExpensePaymentStatus(item.amount, payments) }
    }))
    onNotice('Expense payment recorded.')
    setModal(null)
  }

  function addCategory(value: string) {
    const name = value.trim()
    if (!name) return true
    if (categories.some((item) => item.toLowerCase() === name.toLowerCase())) return true
    setCategories((current) => [...current, name])
    return true
  }

  function exportCsv() {
    const rows = [['Title', 'Category', 'Date', 'Amount', 'Paid', 'Outstanding', 'Status', 'Reference'], ...visible.map((expense) => {
      const paid = expense.payments.reduce((sum, payment) => sum + payment.amount, 0)
      return [expense.title, expense.category, expense.expenseDate.slice(0, 10), expense.amount.toFixed(2), paid.toFixed(2), Math.max(0, expense.amount - paid).toFixed(2), expense.paymentStatus, expense.referenceNumber]
    })]
    downloadCsv('smeflow-expenses.csv', rows)
  }

  return <section className="business-module-page">
    <div className="page-heading module-heading">
      <div><p className="eyebrow">BUSINESS MANAGEMENT</p><h1>Expenses</h1><p className="page-subtitle">Track business costs, payments and upcoming payables.</p></div>
      <button className="button button-primary" onClick={() => { setSelected(null); setModal('create') }}><Plus size={16} /> Add expense</button>
    </div>
    <div className="module-metric-grid">
      <ModuleMetric label="Total expenses" value={formatCurrency(totals.total)} icon={Wallet} detail={`${activeExpenses.length} active records`} />
      <ModuleMetric label="Expenses this month" value={formatCurrency(totals.month)} icon={CalendarDays} detail={today().slice(0, 7)} />
      <ModuleMetric label="Paid expenses" value={formatCurrency(totals.paid)} icon={Check} detail="Payments recorded" />
      <ModuleMetric label="Outstanding expenses" value={formatCurrency(outstanding)} icon={CircleDollarSign} detail="Remaining payable" />
    </div>
    <div className="module-chart-grid">
      <section className="panel module-chart-panel"><div className="panel-header"><div><h2>Expense trend</h2><p>Recorded expenses across the selected view</p></div></div>
        {trend.some((point) => point.amount > 0) ? <ResponsiveContainer width="100%" height={240}><BarChart data={trend} margin={{ top: 16, right: 12, left: 0, bottom: 0 }}><CartesianGrid stroke="#28364a" vertical={false} /><XAxis dataKey="day" tick={{ fill: '#8fa0b7', fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#8fa0b7', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(value: number) => `₵${value}`} /><Tooltip formatter={(value) => formatCurrency(Number(value ?? 0))} contentStyle={{ background: '#101827', border: '1px solid #334155', borderRadius: 8, color: '#e2e8f0' }} /><Bar dataKey="amount" fill="#60a5fa" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer> : <ModuleEmpty message="No expense records in this range." />}
      </section>
      <section className="panel module-chart-panel"><div className="panel-header"><div><h2>Category breakdown</h2><p>Current filtered expenses</p></div></div>
        {breakdown.length ? <div className="module-pie-wrap"><ResponsiveContainer width="52%" height={205}><PieChart><Pie data={breakdown} dataKey="amount" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={3}>{breakdown.map((entry, index) => <Cell key={entry.name} fill={chartColors[index % chartColors.length]} />)}</Pie><Tooltip formatter={(value) => formatCurrency(Number(value ?? 0))} contentStyle={{ background: '#101827', border: '1px solid #334155', borderRadius: 8, color: '#e2e8f0' }} /></PieChart></ResponsiveContainer><div className="module-legend">{breakdown.slice(0, 6).map((entry, index) => <div key={entry.name}><i style={{ background: chartColors[index % chartColors.length] }} /><span>{entry.name}</span><strong>{formatCurrency(entry.amount)}</strong></div>)}</div></div> : <ModuleEmpty message="Add expenses to see category totals." />}
      </section>
    </div>
    <section className="panel module-list-panel">
      <div className="module-list-heading"><div><h2>Expense records <span className="product-count">{visible.length}</span></h2><p>Search, filter and manage recorded expenses.</p></div><button className="button button-secondary" onClick={exportCsv}><Download size={15} /> Export CSV</button></div>
      <div className="module-toolbar">
        <label className="product-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.currentTarget.value)} placeholder="Search title or reference..." aria-label="Search expenses" />{query && <button aria-label="Clear search" onClick={() => setQuery('')}><X size={14} /></button>}</label>
        <div className="module-filter-row"><select className="filter-select" aria-label="Filter by category" value={category} onChange={(event) => setCategory(event.currentTarget.value)}><option>All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select><select className="filter-select" aria-label="Filter by payment status" value={status} onChange={(event) => setStatus(event.currentTarget.value)}><option>All statuses</option><option>Paid</option><option>Unpaid</option></select><select className="filter-select" aria-label="Sort expenses" value={sort} onChange={(event) => setSort(event.currentTarget.value)}><option>Newest first</option><option>Oldest first</option><option>Amount: high to low</option><option>Amount: low to high</option></select></div>
      </div>
      <div className="module-date-filter"><label>From <input type="date" value={startDate} onChange={(event) => setStartDate(event.currentTarget.value)} /></label><label>To <input type="date" value={endDate} onChange={(event) => setEndDate(event.currentTarget.value)} /></label></div>
      <div className="relationship-table-scroll"><table className="relationship-table module-table"><thead><tr><th>Expense</th><th>Category</th><th>Date</th><th>Amount</th><th>Outstanding</th><th>Payment status</th><th>Supplier</th><th>Actions</th></tr></thead>
        <tbody>{visible.map((expense) => {
          const paid = expense.payments.reduce((sum, payment) => sum + payment.amount, 0)
          const supplierName = suppliers.find((supplier) => supplier.id === expense.supplierId)?.name
          return <tr key={expense.id}><td><button className="table-primary-button" onClick={() => { setSelected(expense); setModal('details') }}>{expense.title}</button><small className="table-subtext">{expense.referenceNumber || expense.description || 'No reference'}</small></td><td>{expense.category}</td><td>{formatShortDate(expense.expenseDate)}</td><td className="relationship-financial">{formatCurrency(expense.amount)}</td><td className="relationship-financial">{formatCurrency(Math.max(0, expense.amount - paid))}</td><td><span className={`relationship-status-badge ${expense.paymentStatus === 'Paid' ? 'active' : 'archived'}`}>{expense.paymentStatus}</span></td><td>{supplierName ?? '—'}</td><td><div className="module-row-actions"><button className="row-action" title="View expense" aria-label={`View ${expense.title}`} onClick={() => { setSelected(expense); setModal('details') }}><FileText size={14} /></button><button className="row-action" title="Edit expense" aria-label={`Edit ${expense.title}`} onClick={() => { setSelected(expense); setModal('edit') }}><Pencil size={14} /></button>{paid < expense.amount && <button className="row-action" title="Record payment" aria-label={`Record payment for ${expense.title}`} onClick={() => { setSelected(expense); setModal('payment') }}><CircleDollarSign size={14} /></button>}<button className="row-action danger-action" title="Archive expense" aria-label={`Archive ${expense.title}`} onClick={() => setConfirmArchive(expense)}><Archive size={14} /></button></div></td></tr>
        })}</tbody></table>
        {!visible.length && <ModuleEmpty message="No expenses match these filters." />}
      </div>
    </section>
    {modal && selected === null && modal === 'create' && <ExpenseFormModal categories={categories} suppliers={suppliers} onCategoryAdd={addCategory} onClose={() => setModal(null)} onSave={saveExpense} />}
    {modal === 'edit' && selected && <ExpenseFormModal key={selected.id} expense={selected} categories={categories} suppliers={suppliers} onCategoryAdd={addCategory} onClose={() => setModal(null)} onSave={saveExpense} />}
    {modal === 'details' && selected && <ExpenseDetailsModal expense={selected} suppliers={suppliers} onClose={() => setModal(null)} />}
    {modal === 'payment' && selected && <ExpensePaymentModal expense={selected} onClose={() => setModal(null)} onSave={(amount, method, reference, date) => recordPayment(selected, amount, method, reference, date)} />}
    {confirmArchive && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmArchive(null) }}><section className="modal-shell compact-modal" role="dialog" aria-modal="true" aria-labelledby="archive-expense-title"><h2 id="archive-expense-title">Archive expense?</h2><p className="modal-description">“{confirmArchive.title}” will be excluded from active expense totals and reports. Its record will remain in the archive.</p><div className="modal-actions"><button className="button button-secondary" onClick={() => setConfirmArchive(null)}>Cancel</button><button className="button button-danger" onClick={() => { onExpensesChange((current) => current.map((item) => item.id === confirmArchive.id ? { ...item, archived: true } : item)); onNotice('Expense archived.'); setConfirmArchive(null) }}>Archive expense</button></div></section></div>}
  </section>
}

const chartColors = ['#60a5fa', '#34d399', '#fbbf24', '#a78bfa', '#fb7185', '#22d3ee']

function ModuleMetric({ label, value, icon: Icon, detail }: { label: string; value: string; icon: typeof Wallet; detail: string }) {
  return <article className="metric-card module-metric-card"><span className="module-metric-icon"><Icon size={17} /></span><small>{label}</small><strong>{value}</strong><span>{detail}</span></article>
}

function ModuleEmpty({ message }: { message: string }) {
  return <div className="module-empty"><span><Wallet size={18} /></span><strong>{message}</strong></div>
}

function ExpenseFormModal({ expense, categories, suppliers, onCategoryAdd, onClose, onSave }: { expense?: Expense; categories: string[]; suppliers: Supplier[]; onCategoryAdd: (category: string) => boolean; onClose: () => void; onSave: (values: ExpenseFormValues) => boolean }) {
  const [error, setError] = useState('')
  const [customCategory, setCustomCategory] = useState(false)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const title = String(data.get('title') ?? '').trim()
    const amount = Number(data.get('amount'))
    const category = String(data.get('category') ?? '').trim()
    const expenseDate = String(data.get('expenseDate') ?? '')
    const paymentMethod = String(data.get('paymentMethod') ?? '')
    const paymentStatus = String(data.get('paymentStatus') ?? '')
    if (!title || !category || !expenseDate || !methods.includes(paymentMethod as typeof methods[number]) || !['Paid', 'Partially paid', 'Unpaid'].includes(paymentStatus)) {
      setError('Complete all required fields.')
      return
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter an amount greater than zero.')
      return
    }
    if (customCategory && !onCategoryAdd(category)) return
    const saved = onSave({
      title,
      amount: cents(amount),
      category,
      description: String(data.get('description') ?? '').trim(),
      expenseDate,
      paymentMethod: paymentMethod as Expense['paymentMethod'],
      paymentStatus: paymentStatus as Expense['paymentStatus'],
      supplierId: String(data.get('supplierId') ?? '') || null,
      referenceNumber: String(data.get('referenceNumber') ?? '').trim(),
      attachmentName: String(data.get('attachmentName') ?? '').trim(),
    })
    if (!saved) setError('Please review the expense details.')
  }
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal-shell module-modal" role="dialog" aria-modal="true" aria-labelledby="expense-form-title"><div className="modal-heading"><span className="modal-icon"><Wallet size={18} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div><h2 id="expense-form-title">{expense ? 'Edit expense' : 'Add expense'}</h2><p className="modal-description">Keep expense amounts and payment records accurate.</p>
    <form className="relationship-form" onSubmit={submit}>
      <label>Expense title <span className="required-mark">*</span><input name="title" defaultValue={expense?.title} maxLength={100} required placeholder="e.g. Workshop rent" /></label>
      <label>Amount (GH₵) <span className="required-mark">*</span><input name="amount" type="number" min="0.01" step="0.01" defaultValue={expense?.amount} required /></label>
      <label>Category <span className="required-mark">*</span>{customCategory ? <div className="module-inline-input"><input name="category" autoFocus maxLength={60} placeholder="Custom category" required /><button type="button" className="row-action" aria-label="Use existing category" onClick={() => setCustomCategory(false)}><ChevronDown size={14} /></button></div> : <div className="module-inline-input"><select name="category" defaultValue={expense?.category ?? 'Other'}>{categories.map((item) => <option key={item}>{item}</option>)}</select><button type="button" className="row-action" onClick={() => setCustomCategory(true)}>New</button></div>}</label>
      <label>Expense date <span className="required-mark">*</span><input name="expenseDate" type="date" defaultValue={expense?.expenseDate.slice(0, 10) ?? today()} required /></label>
      <label>Payment method <span className="required-mark">*</span><select name="paymentMethod" defaultValue={expense?.paymentMethod ?? 'Cash'}>{methods.map((method) => <option key={method}>{method}</option>)}</select></label>
      <label>Payment status <span className="required-mark">*</span><select name="paymentStatus" defaultValue={expense?.paymentStatus ?? 'Unpaid'}>{expense?.paymentStatus === 'Partially paid' && <option>Partially paid</option>}<option>Paid</option><option>Unpaid</option></select></label>
      <label>Supplier <span className="optional-label">Optional</span><select name="supplierId" defaultValue={expense?.supplierId ?? ''}><option value="">No supplier</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
      <label>Reference number <span className="optional-label">Optional</span><input name="referenceNumber" defaultValue={expense?.referenceNumber} maxLength={80} /></label>
      <label className="relationship-full">Description <span className="optional-label">Optional</span><textarea name="description" rows={2} maxLength={500} defaultValue={expense?.description} /></label>
      <label className="relationship-full">Receipt attachment <span className="optional-label">Placeholder</span><input name="attachmentName" defaultValue={expense?.attachmentName} placeholder="Attachment name (no file upload yet)" /></label>
      {error && <p className="field-error relationship-full" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary" type="submit">{expense ? 'Save changes' : 'Add expense'}</button></div>
    </form></section></div>
}

function ExpenseDetailsModal({ expense, suppliers, onClose }: { expense: Expense; suppliers: Supplier[]; onClose: () => void }) {
  const paid = expense.payments.reduce((sum, payment) => sum + payment.amount, 0)
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal-shell module-modal" role="dialog" aria-modal="true" aria-labelledby="expense-detail-title"><div className="modal-heading"><span className="modal-icon"><FileText size={18} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div><h2 id="expense-detail-title">{expense.title}</h2><p className="modal-description">{expense.category} · {formatShortDate(expense.expenseDate)}</p><div className="module-detail-grid"><ModuleDetail label="Amount" value={formatCurrency(expense.amount)} /><ModuleDetail label="Paid" value={formatCurrency(paid)} /><ModuleDetail label="Balance" value={formatCurrency(Math.max(0, expense.amount - paid))} /><ModuleDetail label="Supplier" value={suppliers.find((supplier) => supplier.id === expense.supplierId)?.name ?? 'None'} /><ModuleDetail label="Reference" value={expense.referenceNumber || '—'} /><ModuleDetail label="Attachment" value={expense.attachmentName || 'None'} /></div><p className="module-detail-description">{expense.description || 'No description provided.'}</p><h3 className="module-subheading">Payment history</h3>{expense.payments.length ? <div className="module-history-list">{expense.payments.map((payment) => <div key={payment.id}><span>{formatShortDate(payment.date)} · {payment.method}<small>{payment.reference || 'No reference'}</small></span><strong>{formatCurrency(payment.amount)}</strong></div>)}</div> : <ModuleEmpty message="No payments recorded." />}</section></div>
}

function ExpensePaymentModal({ expense, onClose, onSave }: { expense: Expense; onClose: () => void; onSave: (amount: number, method: Expense['paymentMethod'], reference: string, date: string) => void }) {
  const [error, setError] = useState('')
  const paid = expense.payments.reduce((sum, payment) => sum + payment.amount, 0)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const amount = Number(data.get('amount'))
    if (!Number.isFinite(amount) || amount <= 0 || amount > expense.amount - paid) {
      setError('Enter a positive payment no greater than the outstanding amount.')
      return
    }
    onSave(amount, String(data.get('method')) as Expense['paymentMethod'], String(data.get('reference') ?? '').trim(), String(data.get('date') ?? ''))
  }
  return <div className="modal-backdrop"><section className="modal-shell module-modal" role="dialog" aria-modal="true" aria-labelledby="expense-payment-title"><div className="modal-heading"><span className="modal-icon"><CircleDollarSign size={18} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div><h2 id="expense-payment-title">Record expense payment</h2><p className="modal-description">Remaining balance: {formatCurrency(Math.max(0, expense.amount - paid))}</p><form className="relationship-form" onSubmit={submit}><label>Amount (GH₵) <span className="required-mark">*</span><input name="amount" type="number" min="0.01" max={Math.max(0, expense.amount - paid)} step="0.01" required /></label><label>Payment method <select name="method">{methods.map((method) => <option key={method}>{method}</option>)}</select></label><label>Payment date <input name="date" type="date" defaultValue={today()} required /></label><label>Reference <span className="optional-label">Optional</span><input name="reference" maxLength={80} /></label>{error && <p className="field-error relationship-full">{error}</p>}<div className="modal-actions"><button className="button button-secondary" type="button" onClick={onClose}>Cancel</button><button className="button button-primary">Record payment</button></div></form></section></div>
}

function ModuleDetail({ label, value }: { label: string; value: string }) {
  return <div className="module-detail-cell"><small>{label}</small><strong>{value}</strong></div>
}

function buildTrend(expenses: Expense[], start: string, end: string) {
  const days = new Map<string, number>()
  const monthly = start && end && monthDistance(start, end) >= 2
  for (const expense of expenses) {
    const key = expense.expenseDate.slice(0, monthly ? 7 : 10)
    days.set(key, (days.get(key) ?? 0) + expense.amount)
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).slice(-12).map(([key, amount]) => ({ day: new Intl.DateTimeFormat('en-GH', monthly ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' }).format(new Date(`${key}${monthly ? '-15' : ''}T12:00:00`)), amount }))
}

function buildCategories(expenses: Expense[]) {
  const amounts = new Map<string, number>()
  for (const expense of expenses) amounts.set(expense.category, (amounts.get(expense.category) ?? 0) + expense.amount)
  return [...amounts].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount)
}

function cents(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function monthDistance(start: string, end: string) {
  const [startYear, startMonth] = start.split('-').map(Number)
  const [endYear, endMonth] = end.split('-').map(Number)
  return (endYear - startYear) * 12 + endMonth - startMonth
}

function getExpensePaymentStatus(amount: number, payments: ExpensePayment[]): Expense['paymentStatus'] {
  const paid = payments.reduce((sum, payment) => sum + payment.amount, 0)
  if (paid >= amount) return 'Paid'
  return paid > 0 ? 'Partially paid' : 'Unpaid'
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
