import { lazy, Suspense, useState } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarDays, ChevronDown, Download, Ellipsis, Plus, Sparkles } from 'lucide-react'
import { metrics, recentSales, lowStock, businessActivity, quickActions } from '../../../data/dashboard'
import type { QuickAction } from '../../../types'
import { formatCurrency } from '../../../utils/formatCurrency'

const RevenueChart = lazy(() => import('../../../components/RevenueChart').then((module) => ({ default: module.RevenueChart })))

interface DashboardPageProps {
  onAction: (action: QuickAction) => void
  onNotice: (message: string) => void
}

export function DashboardPage({ onAction, onNotice }: DashboardPageProps) {
  const [range, setRange] = useState('This month')
  const [rangeOpen, setRangeOpen] = useState(false)
  const today = new Intl.DateTimeFormat('en-GH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date())

  return (
    <div className="dashboard-page">
      <div className="page-heading dashboard-heading">
        <div>
          <div className="welcome-label"><Sparkles size={14} /> YOUR BUSINESS AT A GLANCE</div>
          <h1>Good morning, Akosua <span className="wave">✦</span></h1>
          <p className="page-subtitle">{today} <span className="date-dot">·</span> Here’s what’s happening with your business today.</p>
        </div>
        <div className="heading-actions">
          <div className="range-wrap">
            <button className="button button-secondary range-button" onClick={() => setRangeOpen((open) => !open)} aria-expanded={rangeOpen}>
              <CalendarDays size={16} />{range}<ChevronDown size={15} />
            </button>
            {rangeOpen && <div className="range-menu">{['This week', 'This month', 'Last month', 'This year'].map((option) => <button key={option} onClick={() => { setRange(option); setRangeOpen(false) }}>{option}</button>)}</div>}
          </div>
          <button className="button button-primary" onClick={() => onAction('sale')}><Plus size={17} /> Record sale</button>
        </div>
      </div>

      <section className="metric-grid" aria-label="Business performance">
        {metrics.map((metric) => {
          const Icon = metric.icon
          const positive = metric.change > 0
          return <article className="metric-card" key={metric.label}>
            <div className="metric-top"><span className={`metric-icon ${metric.tone}`}><Icon size={18} /></span><button aria-label={`More options for ${metric.label}`} className="quiet-icon"><Ellipsis size={19} /></button></div>
            <p className="metric-label">{metric.label}</p>
            <div className="metric-value">{formatCurrency(metric.amount)}</div>
            <div className="metric-foot"><span className={`metric-change ${positive ? 'up' : 'down'}`}>{positive ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}{Math.abs(metric.change)}%</span><span>{metric.comparison}</span></div>
          </article>
        })}
      </section>

      <section className="content-grid primary-content">
        <div className="panel revenue-panel">
          <div className="panel-header">
            <div><h2>Revenue overview</h2><p>Track how your business is performing</p></div>
            <button className="button button-quiet export-button" onClick={() => onNotice('Your report is being prepared for download.')}><Download size={15} /> Export</button>
          </div>
          <div className="chart-summary"><strong>GH₵ 24,850.00</strong><span className="chart-increase"><ArrowUpRight size={14} /> 12.8%</span><span className="chart-summary-note">compared to last month</span></div>
          <Suspense fallback={<div className="revenue-chart chart-loading" aria-label="Loading revenue chart"><span /></div>}>
            <RevenueChart />
          </Suspense>
          <div className="chart-legend"><span><i className="legend-dot revenue-dot" />Revenue</span><span><i className="legend-dot expense-dot" />Expenses</span></div>
        </div>

        <div className="panel activity-panel">
          <div className="panel-header"><div><h2>Recent activity</h2><p>Latest updates from your business</p></div><button className="quiet-icon" aria-label="More activity options"><Ellipsis size={20} /></button></div>
          <div className="activity-list">
            {businessActivity.map((item) => {
              const Icon = item.icon
              return <div className="activity-item" key={item.title}>
                <span className={`activity-icon ${item.tone}`}><Icon size={16} /></span>
                <div className="activity-copy"><strong>{item.title}</strong><p>{item.description}</p><small>{item.time}</small></div>
              </div>
            })}
          </div>
          <button className="text-link activity-link" onClick={() => onNotice('You’re viewing all recent business activity.')}>View all activity <ArrowRight size={15} /></button>
        </div>
      </section>

      <section className="content-grid secondary-content">
        <div className="panel sales-panel">
          <div className="panel-header">
            <div><h2>Recent sales</h2><p>A quick look at your latest transactions</p></div>
            <button className="text-link" onClick={() => onNotice('Opening all sales…')}>View all <ArrowRight size={15} /></button>
          </div>
          <div className="table-scroll"><table className="sales-table">
            <thead><tr><th>Customer</th><th>Product</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>{recentSales.map((sale) => <tr key={sale.id}>
              <td><div className="customer-cell"><span className={`customer-avatar ${sale.color}`}>{sale.initials}</span><div><strong>{sale.customer}</strong><small>{sale.id}</small></div></div></td>
              <td>{sale.product}</td><td className="date-cell">{sale.date}</td><td className="amount-cell">{formatCurrency(sale.amount)}</td>
              <td><span className={`status-pill ${sale.status.toLowerCase()}`}>{sale.status}</span></td>
            </tr>)}</tbody>
          </table></div>
        </div>

        <div className="panel stock-panel">
          <div className="panel-header"><div><h2>Low stock</h2><p>Products to restock soon</p></div><span className="stock-count">{lowStock.length} items</span></div>
          <div className="stock-list">{lowStock.map((product) => <div className="stock-item" key={product.name}>
            <span className={`stock-product-icon ${product.color}`}>{product.name.slice(0, 1)}</span>
            <div className="stock-product-info"><strong>{product.name}</strong><small>{product.category}</small></div>
            <div className="stock-level"><strong>{product.remaining} left</strong><div className="stock-track"><span style={{ width: `${(product.remaining / product.capacity) * 100}%` }} /></div></div>
          </div>)}</div>
          <button className="text-link stock-link" onClick={() => onNotice('Opening inventory…')}>Manage inventory <ArrowRight size={15} /></button>
        </div>
      </section>

      <section className="quick-actions-panel">
        <div className="quick-actions-intro"><span className="quick-action-sparkle"><Sparkles size={17} /></span><div><strong>Quick actions</strong><small>Make something happen</small></div></div>
        <div className="quick-action-buttons">{quickActions.map(({ label, action, icon: Icon }) => <button key={action} onClick={() => onAction(action)}><Icon size={16} />{label}<ArrowRight size={14} className="quick-action-arrow" /></button>)}</div>
      </section>
    </div>
  )
}
