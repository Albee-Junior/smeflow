import { lazy, Suspense, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Activity, Bell, ChevronDown, Menu, Search, X } from 'lucide-react'
import { DashboardPage } from './features/dashboard/pages/DashboardPage'
import { ProductsPage } from './features/products/pages/ProductsPage'
import { SalesPage } from './features/sales/pages/SalesPage'
import { NewSalePage } from './features/sales/pages/NewSalePage'
import { InventoryPage } from './features/inventory/pages/InventoryPage'
import { CustomersPage } from './features/customers/pages/CustomersPage'
import { CustomerProfilePage } from './features/customers/pages/CustomerProfilePage'
import { SuppliersPage } from './features/suppliers/pages/SuppliersPage'
import { SupplierProfilePage } from './features/suppliers/pages/SupplierProfilePage'
import { initialExpenses } from './features/expenses/data/expenses'
import type { Expense } from './features/expenses/types/expense'
import { initialInvoices } from './features/invoices/data/invoices'
import type { Invoice } from './features/invoices/types/invoice'
const ExpensesPage = lazy(() => import('./features/expenses/pages/ExpensesPage').then((module) => ({ default: module.ExpensesPage })))
const InvoicesPage = lazy(() => import('./features/invoices/pages/InvoicesPage').then((module) => ({ default: module.InvoicesPage })))
const ReportsPage = lazy(() => import('./features/reports/pages/ReportsPage').then((module) => ({ default: module.ReportsPage })))
import { Sidebar } from './components/Sidebar'
import { QuickActionModal } from './components/QuickActionModal'
import { navigationItems } from './data/dashboard'
import type { QuickAction } from './types'
import { initialProducts } from './data/products'
import { initialSales } from './data/sales'
import { initialCustomers } from './features/customers/data/customers'
import { initialSuppliers, initialSupplierPurchases } from './features/suppliers/data/suppliers'
import type { Customer } from './features/customers/types/customer'
import type { Supplier } from './features/suppliers/types/supplier'
import { getPaymentStatus, type RefundResult, type SaleCompletionResult, type StockMovement } from './types/sales'
import { initialTeamMembers, initialTeamRoles } from './features/team/data/team'
import type { TeamMember, TeamRole } from './features/team/types/team'
import { initialSubscription, initialBillingHistory } from './features/subscriptions/data/plans'
import type { BillingRecord, SubscriptionState, UsageSnapshot } from './features/subscriptions/types/subscription'
import { defaultSettings } from './features/settings/types/settings'
import type { AppSettings } from './features/settings/types/settings'
import { usePersistentState } from './hooks/usePersistentState'
import { AuthProvider } from './features/auth/hooks/AuthProvider'
import { useAuth } from './features/auth/hooks/useAuth'
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage, VerifyEmailPage } from './features/auth/pages/AuthPages'
const TeamPage = lazy(() => import('./features/team/pages/TeamPage').then((module) => ({ default: module.TeamPage })))
const SettingsPage = lazy(() => import('./features/settings/pages/SettingsPage').then((module) => ({ default: module.SettingsPage })))
const SubscriptionPage = lazy(() => import('./features/subscriptions/pages/SubscriptionPage').then((module) => ({ default: module.SubscriptionPage })))
const PlatformAdminPage = lazy(() => import('./features/platform/pages/PlatformAdminPage').then((module) => ({ default: module.PlatformAdminPage })))
const StaffPortalPage = lazy(() => import('./features/platform/pages/StaffPortalPage').then((module) => ({ default: module.StaffPortalPage })))
const BusinessInvitationAcceptPage = lazy(() => import('./features/team/pages/BusinessInvitationAcceptPage').then((module) => ({ default: module.BusinessInvitationAcceptPage })))
import { LandingPage } from './features/landing/pages/LandingPage'
import { PublicInfoPage, type PublicInfoPageKind } from './features/public/pages/PublicInfoPages'
import './App.css'

function ApplicationShell() {
  const { session, signOut } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [action, setAction] = useState<QuickAction | null>(null)
  const [notice, setNotice] = useState('')
  const [products, setProducts] = useState(initialProducts)
  const [sales, setSales] = useState(initialSales)
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([])
  const [customers, setCustomers] = useState<Customer[]>(initialCustomers)
  const [suppliers, setSuppliers] = useState<Supplier[]>(initialSuppliers)
  const [expenses, setExpenses] = useState<Expense[]>(initialExpenses)
  const [invoices, setInvoices] = useState<Invoice[]>(initialInvoices)
  const [teamMembers, setTeamMembers] = usePersistentState<TeamMember[]>('smeflow-team-members', initialTeamMembers)
  const [teamRoles, setTeamRoles] = usePersistentState<TeamRole[]>('smeflow-team-roles', initialTeamRoles)
  const [settings, setSettings] = usePersistentState<AppSettings>('smeflow-settings', defaultSettings)
  const [subscription, setSubscription] = usePersistentState<SubscriptionState>('smeflow-subscription', initialSubscription)
  const [billingHistory, setBillingHistory] = usePersistentState<BillingRecord[]>('smeflow-billing-history', initialBillingHistory)
  const location = useLocation()
  const navigate = useNavigate()
  const currentPage = navigationItems.find((item) => item.path === location.pathname)
    ?? navigationItems.find((item) => location.pathname.startsWith(`${item.path}/`))
  const usage: UsageSnapshot = {
    teamMembers: teamMembers.filter((member) => member.status !== 'Inactive').length,
    products: products.filter((product) => !product.archived).length,
    monthlyTransactions: sales.filter((sale) => new Date(sale.createdAt).getMonth() === new Date().getMonth() && new Date(sale.createdAt).getFullYear() === new Date().getFullYear()).length,
    locations: 1,
  }

  const showNotice = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 3200)
  }

  const handleLogout = async () => {
    try {
      await signOut()
      navigate('/')
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Unable to sign out. Please try again.')
    }
  }

  const completeSale = (result: SaleCompletionResult) => {
    const requestedQuantities = new Map<string, number>()
    result.sale.items.forEach((item) => requestedQuantities.set(item.productId, (requestedQuantities.get(item.productId) ?? 0) + item.quantity))
    const stockIsValid = [...requestedQuantities].every(([productId, quantity]) => {
      const product = products.find((candidate) => candidate.id === productId)
      return product && Number.isInteger(quantity) && quantity > 0 && quantity <= product.availableStock
    })
    const calculatedSubtotal = result.sale.items.reduce((total, item) => total + item.quantity * item.unitPrice, 0)
    const calculatedTotal = Math.max(0, result.sale.subtotal - result.sale.discountAmount + result.sale.taxAmount)
    if (!stockIsValid) {
      showNotice('Stock changed before checkout. Review your cart and try again.')
      return false
    }
    if (result.sale.items.length === 0 || result.sale.items.some((item) => !Number.isInteger(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.unitPrice) || item.unitPrice < 0) || !Number.isFinite(result.sale.subtotal) || result.sale.subtotal < 0 || Math.abs(result.sale.subtotal - calculatedSubtotal) > 0.01 || !Number.isFinite(result.sale.discountAmount) || result.sale.discountAmount < 0 || result.sale.discountAmount > result.sale.subtotal || !Number.isFinite(result.sale.taxAmount) || result.sale.taxAmount < 0 || !Number.isFinite(result.sale.total) || result.sale.total < 0 || Math.abs(result.sale.total - calculatedTotal) > 0.01 || !Number.isFinite(result.sale.amountPaid) || result.sale.amountPaid < 0 || result.sale.amountPaid > result.sale.total || !Number.isFinite(result.sale.outstandingBalance) || Math.abs(result.sale.outstandingBalance - (result.sale.total - result.sale.amountPaid)) > 0.01 || result.sale.paymentStatus !== getPaymentStatus(result.sale.amountPaid, result.sale.total) || Number.isNaN(new Date(result.sale.createdAt).getTime()) || !result.sale.receiptNumber.trim()) {
      showNotice('This sale has invalid totals. Review the checkout details.')
      return false
    }
    setProducts((current) => current.map((product) => {
      const quantitySold = requestedQuantities.get(product.id) ?? 0
      return quantitySold ? { ...product, availableStock: product.availableStock - quantitySold } : product
    }))
    setStockMovements((current) => [...result.movements, ...current])
    setSales((current) => [result.sale, ...current])
    showNotice(`${result.sale.receiptNumber} completed successfully.`)
    return true
  }

  const completeRefund = (result: RefundResult) => {
    const originalSale = sales.find((sale) => sale.id === result.sale.id)
    const restockableItems = result.refund.items.filter((item) => item.restock)
    const invalidStock = restockableItems.some((item) => !products.some((product) => product.id === item.productId))
    const expectedRefundTotal = originalSale && originalSale.subtotal > 0
      ? result.refund.items.reduce((total, item) => total + item.quantity * roundMoney(item.unitPrice * originalSale.total / originalSale.subtotal), 0)
      : 0
    const invalidQuantities = !originalSale || result.refund.items.some((item) => {
      const originalItem = originalSale.items.find((saleItem) => saleItem.productId === item.productId)
      return !originalItem || item.unitPrice !== originalItem.unitPrice || !Number.isInteger(item.quantity) || item.quantity <= 0 || item.quantity > originalItem.quantity - originalItem.refundedQuantity
    })
    if (!originalSale || invalidStock || invalidQuantities || !result.refund.reason.trim() || !Number.isFinite(result.refund.total) || result.refund.total <= 0 || Math.abs(result.refund.total - expectedRefundTotal) > 0.01 || result.refund.total > originalSale.amountPaid - originalSale.refundedAmount) {
      showNotice('This refund is no longer valid. Review the sale and try again.')
      return false
    }
    setProducts((current) => current.map((product) => {
      const returned = restockableItems.filter((item) => item.productId === product.id).reduce((total, item) => total + item.quantity, 0)
      return returned ? { ...product, availableStock: product.availableStock + returned } : product
    }))
    setStockMovements((current) => [
      ...restockableItems.map((item) => {
        const product = products.find((candidate) => candidate.id === item.productId)
        return {
          id: crypto.randomUUID(),
          productId: item.productId,
          productName: item.productName,
          sku: product?.sku ?? '',
          type: 'add' as const,
          quantity: item.quantity,
          reason: `Restockable refund · ${result.sale.receiptNumber}`,
          date: result.refund.createdAt,
          source: 'refund' as const,
        }
      }),
      ...current,
    ])
    setSales((current) => current.map((sale) => sale.id === result.sale.id ? result.sale : sale))
    showNotice(`${formatRefundAmount(result.refund.total)} refunded for ${result.sale.receiptNumber}.`)
    return true
  }

  const handleQuickAction = (nextAction: QuickAction) => {
    if (nextAction === 'sale') {
      navigate('/sales/new')
      return
    }
    setAction(nextAction)
  }

  return (
    <div className="app-shell">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={() => void handleLogout()}
        memberName={session?.user.fullName ?? 'SMEFlow user'}
        memberRole={session?.businesses.find((business) => business.id === session.activeBusinessId)?.role ?? 'Member'}
        businessName={session?.businesses.find((business) => business.id === session.activeBusinessId)?.name ?? 'Your business'}
      />
      {sidebarOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <div className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}>
              <Menu size={19} />
            </button>
            <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-divider">/</span><strong>{currentPage?.label ?? 'Dashboard'}</strong></div>
          </div>
          <div className="topbar-actions">
            <label className="search-field">
              <Search size={16} />
              <input aria-label="Search" placeholder="Search anything..." onKeyDown={(event) => {
                if (event.key === 'Enter' && event.currentTarget.value.trim()) showNotice(`Search for “${event.currentTarget.value.trim()}” is coming soon.`)
              }} />
              <kbd>⌘ K</kbd>
            </label>
            <div className="topbar-divider" />
            <button className="icon-button notification-button" aria-label="View notifications" onClick={() => showNotice('You’re all caught up on notifications.')}>
              <Bell size={18} /><span className="notification-dot" />
            </button>
            <button className="profile-button" onClick={() => navigate('/settings/profile')}>
              <span className="avatar">{(session?.user.fullName ?? 'SF').split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span>
              <span className="profile-copy"><strong>{session?.user.fullName ?? settings.profile.fullName}</strong><small>{session?.businesses.find((business) => business.id === session.activeBusinessId)?.role ?? 'Business owner'}</small></span>
              <ChevronDown size={15} className="profile-chevron" />
            </button>
          </div>
        </header>
        <main className="page-content">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage onAction={handleQuickAction} onNotice={showNotice} />} />
            <Route path="/sales/new" element={<NewSalePage products={products} customers={customers} onCustomersChange={setCustomers} onNotice={showNotice} onComplete={completeSale} onCancel={() => navigate('/sales')} />} />
            <Route path="/sales" element={<SalesPage sales={sales} onRefund={completeRefund} onNotice={showNotice} />} />
            <Route path="/products" element={<ProductsPage products={products} onProductsChange={setProducts} suppliers={suppliers} onNotice={showNotice} />} />
            <Route path="/inventory" element={<InventoryPage products={products} onProductsChange={setProducts} stockMovements={stockMovements} onStockMovementsChange={setStockMovements} suppliers={suppliers} onNotice={showNotice} />} />
            <Route path="/customers" element={<CustomersPage customers={customers} onCustomersChange={setCustomers} sales={sales} invoices={invoices} onNotice={showNotice} />} />
            <Route path="/customers/:customerId" element={<CustomerProfilePage customers={customers} onCustomersChange={setCustomers} sales={sales} invoices={invoices} onNotice={showNotice} />} />
            <Route path="/suppliers" element={<SuppliersPage suppliers={suppliers} onSuppliersChange={setSuppliers} purchases={initialSupplierPurchases} onNotice={showNotice} />} />
            <Route path="/suppliers/:supplierId" element={<SupplierProfilePage suppliers={suppliers} onSuppliersChange={setSuppliers} products={products} purchases={initialSupplierPurchases} onNotice={showNotice} />} />
            <Route path="/expenses" element={<Suspense fallback={<div className="module-loading">Loading Expenses…</div>}><ExpensesPage expenses={expenses} onExpensesChange={setExpenses} suppliers={suppliers} onNotice={showNotice} /></Suspense>} />
            <Route path="/invoices" element={<Suspense fallback={<div className="module-loading">Loading Invoices…</div>}><InvoicesPage invoices={invoices} onInvoicesChange={setInvoices} customers={customers} products={products} onNotice={showNotice} /></Suspense>} />
            <Route path="/reports" element={<Suspense fallback={<div className="module-loading">Loading reports…</div>}><ReportsPage sales={sales} expenses={expenses} invoices={invoices} products={products} stockMovements={stockMovements} customers={customers} /></Suspense>} />
            <Route path="/team" element={<Suspense fallback={<div className="module-loading">Loading team…</div>}><TeamPage members={teamMembers} onMembersChange={setTeamMembers} roles={teamRoles} onRolesChange={setTeamRoles} onNotice={showNotice} /></Suspense>} />
            <Route path="/settings" element={<Suspense fallback={<div className="module-loading">Loading settings…</div>}><SettingsPage settings={settings} onSettingsChange={setSettings} onNotice={showNotice} /></Suspense>} />
            <Route path="/settings/:section" element={<Suspense fallback={<div className="module-loading">Loading settings…</div>}><SettingsPage settings={settings} onSettingsChange={setSettings} onNotice={showNotice} /></Suspense>} />
            <Route path="/pricing" element={<Suspense fallback={<div className="module-loading">Loading pricing…</div>}><SubscriptionPage subscription={subscription} onSubscriptionChange={setSubscription} billingHistory={billingHistory} onBillingHistoryChange={setBillingHistory} usage={usage} onNotice={showNotice} /></Suspense>} />
            <Route path="/subscription" element={<Suspense fallback={<div className="module-loading">Loading subscription…</div>}><SubscriptionPage subscription={subscription} onSubscriptionChange={setSubscription} billingHistory={billingHistory} onBillingHistoryChange={setBillingHistory} usage={usage} onNotice={showNotice} /></Suspense>} />
            <Route path="*" element={<ModuleRoute onAction={handleQuickAction} />} />
          </Routes>
        </main>
      </div>
      {action && <QuickActionModal action={action} onClose={() => setAction(null)} onSuccess={(message) => { setAction(null); showNotice(message) }} />}
      {notice && <div className="toast" role="status"><Activity size={17} />{notice}<button aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={15} /></button></div>}
    </div>
  )
}

function formatRefundAmount(amount: number) {
  return `GH₵ ${amount.toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function roundMoney(amount: number) {
  return Math.round((amount + Number.EPSILON) * 100) / 100
}

function ModuleRoute({ onAction }: { onAction: (action: QuickAction) => void }) {
  const location = useLocation()
  const currentPage = navigationItems.find((item) => item.path === location.pathname)
  if (!currentPage || currentPage.path === '/dashboard') return <Navigate to="/dashboard" replace />
  return <ModulePage label={currentPage.label} onAction={onAction} />
}

function ModulePage({ label, onAction }: { label: string; onAction: (action: QuickAction) => void }) {
  const action: QuickAction = label === 'Products' || label === 'Inventory' ? 'product' : label === 'Expenses' ? 'expense' : 'sale'
  return (
    <section className="module-page">
      <div className="page-heading">
        <div><p className="eyebrow">BUSINESS MANAGEMENT</p><h1>{label}</h1><p className="page-subtitle">Manage your {label.toLowerCase()} and keep your business moving.</p></div>
        <button className="button button-primary" onClick={() => onAction(action)}><span>+</span> {label === 'Products' || label === 'Inventory' ? 'Add product' : label === 'Expenses' ? 'Add expense' : 'Record sale'}</button>
      </div>
      <div className="module-welcome">
        <span className="module-icon"><Activity size={22} /></span>
        <div><h2>Your {label.toLowerCase()} workspace</h2><p>This section is ready for your business data. Your updates will appear here as you start recording activity.</p></div>
      </div>
    </section>
  )
}

export default function App() {
  return <BrowserRouter><AuthProvider><PublicApplicationRouter /></AuthProvider></BrowserRouter>
}

function PublicApplicationRouter() {
  const location = useLocation()
  const { session, loading, error, refresh } = useAuth()
  if (location.pathname === '/staff' || location.pathname.startsWith('/staff/')) {
    return <Suspense fallback={<div className="auth-guard-loading" role="status"><span /> Loading staff workspace…</div>}><StaffPortalPage /></Suspense>
  }
  if (location.pathname === '/platform/admin' || location.pathname.startsWith('/platform/admin/')) {
    return <Suspense fallback={<div className="auth-guard-loading" role="status"><span /> Loading platform administration…</div>}><PlatformAdminPage /></Suspense>
  }
  if (location.pathname === '/') return <LandingPage />
  if (location.pathname === '/help' || location.pathname === '/privacy' || location.pathname === '/terms') {
    return <PublicInfoPage page={location.pathname.slice(1) as PublicInfoPageKind} />
  }
  if (location.pathname === '/login') return <LoginPage />
  if (location.pathname === '/register') return <RegisterPage />
  if (location.pathname === '/verify-email') return <VerifyEmailPage />
  if (location.pathname === '/forgot-password') return <ForgotPasswordPage />
  if (location.pathname === '/reset-password') return <ResetPasswordPage />
  if (loading) return <div className="auth-guard-loading" role="status"><span /> Checking your SMEFlow session…</div>
  if (error) return <main className="auth-guard-error"><p className="eyebrow">CONNECTION ISSUE</p><h1>We couldn’t verify your session.</h1><p>{error} Check that the SMEFlow API is available, then try again.</p><button className="button button-primary" onClick={() => void refresh()}>Retry connection</button><a href="/">Return to SMEFlow</a></main>
  if (location.pathname === '/invitations/accept') return <Suspense fallback={<div className="auth-guard-loading" role="status"><span /> Loading invitation…</div>}><BusinessInvitationAcceptPage /></Suspense>
  if (!session) return <Navigate to="/login" replace state={{ from: location }} />
  return <ApplicationShell />
}
