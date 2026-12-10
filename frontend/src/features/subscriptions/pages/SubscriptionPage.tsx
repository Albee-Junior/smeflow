import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { BadgeCheck, CalendarDays, Check, CircleDollarSign, CreditCard, Crown, Download, FileText, Info, ShieldCheck, Sparkles, X } from 'lucide-react'
import { formatCurrency } from '../../../utils/formatCurrency'
import type { BillingRecord, BillingFrequency, PlanId, SubscriptionState, UsageSnapshot } from '../types/subscription'
import { canAccessReport, getUsageLimitReached, planConfigurations, planPrice, yearlyDiscountPercent } from '../data/plans'

interface SubscriptionPageProps {
  subscription: SubscriptionState
  onSubscriptionChange: (subscription: SubscriptionState | ((current: SubscriptionState) => SubscriptionState)) => void
  billingHistory: BillingRecord[]
  onBillingHistoryChange: (records: BillingRecord[] | ((current: BillingRecord[]) => BillingRecord[])) => void
  usage: UsageSnapshot
  onNotice: (message: string) => void
}

export function SubscriptionPage({ subscription, onSubscriptionChange, billingHistory, onBillingHistoryChange, usage, onNotice }: SubscriptionPageProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const subscriptionView = location.pathname === '/subscription'
  const [frequency, setFrequency] = useState<BillingFrequency>(subscription.billingFrequency)
  const [selectedPlan, setSelectedPlan] = useState<PlanId | null>(null)
  const [confirmAction, setConfirmAction] = useState<'change' | 'cancel' | null>(null)
  const [selectedBill, setSelectedBill] = useState<BillingRecord | null>(null)
  const currentPlan = planConfigurations.find((plan) => plan.id === subscription.planId) ?? planConfigurations[0]
  const limitsReached = getUsageLimitReached(subscription.planId, usage)
  const currentBillablePrice = planPrice(currentPlan, subscription.billingFrequency === 'yearly')

  const featureGate = useMemo(() => {
    const report = 'Profit'
    return { report, allowed: canAccessReport(subscription.planId, report) }
  }, [subscription.planId])

  function choosePlan(planId: PlanId) {
    if (planId === subscription.planId) {
      onNotice(`You are already on the ${currentPlan.name} plan.`)
      return
    }
    setSelectedPlan(planId)
    setConfirmAction('change')
  }

  function confirmPlanChange() {
    if (confirmAction === 'cancel') {
      onSubscriptionChange((current) => ({ ...current, status: 'Cancelled', cancelledAt: new Date().toISOString() }))
      onNotice('Subscription marked cancelled in mock data. No payment or renewal was processed.')
      setConfirmAction(null)
      return
    }
    if (!selectedPlan) return
    const plan = planConfigurations.find((item) => item.id === selectedPlan)
    if (!plan) {
      onNotice('Selected plan is no longer available.')
      setConfirmAction(null)
      return
    }
    const today = new Date()
    const nextBilling = new Date(today)
    nextBilling.setMonth(nextBilling.getMonth() + (frequency === 'yearly' ? 12 : 1))
    const newSubscription: SubscriptionState = {
      planId: selectedPlan,
      status: 'Active',
      billingFrequency: frequency,
      nextBillingDate: nextBilling.toISOString().slice(0, 10),
      startedAt: subscription.startedAt || today.toISOString(),
      cancelledAt: null,
    }
    onSubscriptionChange(newSubscription)
    if (planPrice(plan, frequency === 'yearly') > 0) {
      const billing: BillingRecord = { id: crypto.randomUUID(), invoiceNumber: `SME-BILL-${today.getFullYear()}-${String(billingHistory.length + 1).padStart(3, '0')}`, description: `${plan.name} plan · ${frequency}`, amount: planPrice(plan, frequency === 'yearly'), date: today.toISOString().slice(0, 10), status: 'Pending' }
      onBillingHistoryChange((current) => [billing, ...current])
    }
    onNotice(`${plan.name} selected. Subscription changes are simulated; no payment was processed.`)
    setConfirmAction(null)
    setSelectedPlan(null)
    if (!subscriptionView) navigate('/subscription')
  }

  function setBilling(value: BillingFrequency) {
    setFrequency(value)
    onSubscriptionChange((current) => ({ ...current, billingFrequency: value }))
  }

  return <section className="business-module-page subscription-page">
    <div className="page-heading module-heading"><div><p className="eyebrow">WORKSPACE</p><h1>{subscriptionView ? 'Subscription & billing' : 'Pricing'}</h1><p className="page-subtitle">{subscriptionView ? 'Review your current plan, usage and mock billing history.' : 'Choose the right plan for your business as it grows.'}</p></div>{subscriptionView && <Link className="button button-secondary" to="/pricing"><Sparkles size={15} /> Compare plans</Link>}</div>
    {!subscriptionView && <>
      <div className="pricing-billing-toggle"><span className={frequency === 'monthly' ? 'selected' : ''}>Monthly</span><button className={`billing-switch${frequency === 'yearly' ? ' yearly' : ''}`} role="switch" aria-checked={frequency === 'yearly'} aria-label="Toggle yearly billing" onClick={() => setBilling(frequency === 'yearly' ? 'monthly' : 'yearly')}><i /></button><span className={frequency === 'yearly' ? 'selected' : ''}>Yearly</span><span className="yearly-discount-badge">Save {yearlyDiscountPercent}%</span><small>Provisional discount assumption</small></div>
      <div className="pricing-card-grid">{planConfigurations.map((plan) => {
        const price = planPrice(plan, frequency === 'yearly')
        const monthlyEquivalent = frequency === 'yearly' ? price / 12 : price
        const current = plan.id === subscription.planId
        return <article className={`pricing-card${plan.recommended ? ' recommended' : ''}${current ? ' current' : ''}`} key={plan.id}>{plan.recommended && <span className="pricing-recommended"><Sparkles size={12} /> Recommended</span>}{current && <span className="pricing-current-label">Current plan</span>}<div className="pricing-card-heading"><h2>{plan.name}</h2><p>{plan.description}</p></div><div className="pricing-card-price"><strong>{formatCurrency(monthlyEquivalent)}</strong><span>/ month</span></div>{frequency === 'yearly' && <p className="pricing-yearly-total">Billed yearly at {formatCurrency(price)} · {yearlyDiscountPercent}% assumed discount</p>}<button className={`button ${current ? 'button-secondary' : plan.recommended ? 'button-primary' : 'button-secondary'} pricing-plan-button`} onClick={() => choosePlan(plan.id)}>{current ? 'Current plan' : plan.monthlyPrice > currentPlan.monthlyPrice ? 'Upgrade' : 'Get started'}</button><div className="pricing-plan-limits"><strong>Plan limits</strong><span>{plan.limits.teamMembers} team members</span><span>{plan.limits.products.toLocaleString('en-GH')} products</span><span>{plan.limits.monthlyTransactions.toLocaleString('en-GH')} transactions / month</span><span>{plan.limits.locations} {plan.limits.locations === 1 ? 'location' : 'locations'}</span></div><ul>{plan.features.map((feature) => <li key={feature}><Check size={14} />{feature}</li>)}</ul><p className="pricing-reports-note">Reports: {plan.limits.reports.join(', ')}</p></article>
      })}</div>
      <section className="panel plan-comparison-panel"><div className="panel-header"><div><h2>Plan comparison</h2><p>Provisional limits are centralized and can be adjusted as the product evolves.</p></div></div><div className="relationship-table-scroll"><table className="relationship-table module-table plan-comparison-table"><thead><tr><th>Included</th>{planConfigurations.map((plan) => <th key={plan.id}>{plan.name}</th>)}</tr></thead><tbody><tr><td>Team members</td>{planConfigurations.map((plan) => <td key={plan.id}>{plan.limits.teamMembers}</td>)}</tr><tr><td>Products</td>{planConfigurations.map((plan) => <td key={plan.id}>{plan.limits.products.toLocaleString('en-GH')}</td>)}</tr><tr><td>Monthly transactions</td>{planConfigurations.map((plan) => <td key={plan.id}>{plan.limits.monthlyTransactions.toLocaleString('en-GH')}</td>)}</tr><tr><td>Locations</td>{planConfigurations.map((plan) => <td key={plan.id}>{plan.limits.locations}</td>)}</tr><tr><td>Advanced invoices</td>{planConfigurations.map((plan) => <td key={plan.id}>{plan.limits.invoices === 'advanced' ? 'Included' : 'Basic'}</td>)}</tr><tr><td>Profit report</td>{planConfigurations.map((plan) => <td key={plan.id}>{canAccessReport(plan.id, 'Profit') ? 'Included' : 'Upgrade required'}</td>)}</tr></tbody></table></div></section>
    </>}
    {subscriptionView && <>
      <div className="subscription-summary-grid">
        <section className="panel subscription-current-card"><div className="subscription-plan-title"><span className="subscription-crown"><Crown size={18} /></span><div><small>CURRENT PLAN</small><h2>{currentPlan.name}</h2></div><span className={`subscription-status ${subscription.status.toLowerCase().replace(' ', '-')}`}>{subscription.status}</span></div><p>{currentPlan.description}</p><div className="subscription-billing-info"><span><CircleDollarSign size={15} />{formatCurrency(currentBillablePrice)} / {subscription.billingFrequency === 'yearly' ? 'year' : 'month'}</span><span><CalendarDays size={15} />{subscription.nextBillingDate ? `Next billing ${formatDate(subscription.nextBillingDate)}` : 'Next billing date not scheduled'}</span></div><div className="subscription-actions"><Link className="button button-primary" to="/pricing">Change plan</Link>{subscription.status !== 'Cancelled' && <button className="button button-danger" onClick={() => setConfirmAction('cancel')}>Cancel subscription</button>}</div><p className="subscription-simulation-note"><Info size={14} /> Mock subscription state only. No payment method or real billing is connected.</p></section>
        <section className="panel subscription-usage-card"><div className="panel-header"><div><h2>Usage overview</h2><p>Current local mock records compared with plan limits.</p></div></div><UsageBar label="Team members" usage={usage.teamMembers} limit={currentPlan.limits.teamMembers} reached={limitsReached.teamMembers} /><UsageBar label="Products" usage={usage.products} limit={currentPlan.limits.products} reached={limitsReached.products} /><UsageBar label="Monthly transactions" usage={usage.monthlyTransactions} limit={currentPlan.limits.monthlyTransactions} reached={limitsReached.monthlyTransactions} /><UsageBar label="Locations" usage={usage.locations} limit={currentPlan.limits.locations} reached={limitsReached.locations} /></section>
      </div>
      <section className="panel feature-access-panel"><div className="panel-header"><div><h2>Feature access</h2><p>Example frontend gate. Backend authorization is required for production.</p></div></div><div className={`feature-gate-callout${featureGate.allowed ? ' allowed' : ''}`}><span>{featureGate.allowed ? <Check size={17} /> : <ShieldCheck size={17} />}</span><div><strong>{featureGate.allowed ? `${featureGate.report} reports are included` : `${featureGate.report} reports require Growth`}</strong><p>{featureGate.allowed ? `${currentPlan.name} currently includes this report.` : `Your ${currentPlan.name} plan includes ${currentPlan.limits.reports.join(', ')} reports. Upgrade to Growth to unlock Profit reporting.`}</p></div>{!featureGate.allowed && <Link className="button button-primary" to="/pricing">View plans</Link>}</div><p className="feature-gate-footnote">Feature access is informational only and can be bypassed in the browser. Always validate permissions and plan entitlements server-side.</p></section>
      <section className="panel billing-history-panel"><div className="module-list-heading"><div><h2>Billing history <span className="product-count">{billingHistory.length}</span></h2><p>Mock subscription invoices. No payments have been processed.</p></div></div><div className="relationship-table-scroll"><table className="relationship-table module-table"><thead><tr><th>Invoice number</th><th>Description</th><th>Amount</th><th>Billing date</th><th>Status</th><th>Invoice</th></tr></thead><tbody>{billingHistory.map((record) => <tr key={record.id}><td><strong className="receipt-number">{record.invoiceNumber}</strong></td><td>{record.description}</td><td className="relationship-financial">{formatCurrency(record.amount)}</td><td>{formatDate(record.date)}</td><td><span className={`relationship-status-badge ${record.status === 'Paid' ? 'active' : record.status === 'Failed' ? 'danger' : 'partial'}`}>{record.status}</span></td><td><button className="row-action" aria-label={`View billing invoice ${record.invoiceNumber}`} onClick={() => setSelectedBill(record)}><FileText size={14} /></button></td></tr>)}</tbody></table>{!billingHistory.length && <div className="module-empty"><span><CreditCard size={17} /></span><strong>No billing records yet.</strong></div>}</div></section>
    </>}
    {confirmAction && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setConfirmAction(null); setSelectedPlan(null) } }}><section className="modal-shell compact-modal" role="dialog" aria-modal="true" aria-labelledby="subscription-confirm-title"><div className="modal-heading"><span className="modal-icon"><BadgeCheck size={18} /></span><button className="icon-button" aria-label="Close dialog" onClick={() => { setConfirmAction(null); setSelectedPlan(null) }}><X size={18} /></button></div><h2 id="subscription-confirm-title">{confirmAction === 'cancel' ? 'Cancel subscription?' : `${subscriptionView ? 'Change' : 'Select'} plan?`}</h2><p className="modal-description">{confirmAction === 'cancel' ? 'Your subscription status will be marked Cancelled in local mock data. No payment or renewal will be processed.' : `Change from ${currentPlan.name} to ${planConfigurations.find((plan) => plan.id === selectedPlan)?.name ?? 'selected plan'}? This simulated update does not process a payment.`}</p>{confirmAction === 'change' && <div className="subscription-confirm-note"><Info size={14} />All billing actions in this demo are simulated.</div>}<div className="modal-actions"><button className="button button-secondary" onClick={() => { setConfirmAction(null); setSelectedPlan(null) }}>Keep current</button><button className={confirmAction === 'cancel' ? 'button button-danger' : 'button button-primary'} onClick={confirmPlanChange}>{confirmAction === 'cancel' ? 'Confirm cancellation' : 'Confirm plan'}</button></div></section></div>}
    {selectedBill && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedBill(null) }}><section className="modal-shell compact-modal" role="dialog" aria-modal="true" aria-labelledby="billing-record-title"><div className="modal-heading"><span className="modal-icon"><FileText size={18} /></span><button className="icon-button" aria-label="Close dialog" onClick={() => setSelectedBill(null)}><X size={18} /></button></div><h2 id="billing-record-title">{selectedBill.invoiceNumber}</h2><p className="modal-description">{selectedBill.description}</p><div className="module-detail-grid"><div className="module-detail-cell"><small>Amount</small><strong>{formatCurrency(selectedBill.amount)}</strong></div><div className="module-detail-cell"><small>Status</small><strong>{selectedBill.status} · Mock record</strong></div><div className="module-detail-cell"><small>Billing date</small><strong>{formatDate(selectedBill.date)}</strong></div></div><div className="modal-actions"><button className="button button-secondary" onClick={() => setSelectedBill(null)}>Close</button><button className="button button-secondary" onClick={() => { setSelectedBill(null); onNotice('Billing invoice export is a placeholder in this mock interface.') }}><Download size={14} /> Export placeholder</button></div></section></div>}
  </section>
}

function UsageBar({ label, usage, limit, reached }: { label: string; usage: number; limit: number; reached: boolean }) {
  const percent = limit > 0 ? Math.min(100, Math.round(usage / limit * 100)) : 0
  return <div className="subscription-usage-row"><div><span>{label}</span><strong>{usage.toLocaleString('en-GH')} / {limit.toLocaleString('en-GH')}</strong></div><div className="usage-progress"><i className={reached ? 'reached' : ''} style={{ width: `${percent}%` }} /></div>{reached && <small className="usage-limit-warning">Plan limit reached · <Link to="/pricing">Compare plans</Link></small>}</div>
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium' }).format(new Date(`${value.slice(0, 10)}T12:00:00`))
}
