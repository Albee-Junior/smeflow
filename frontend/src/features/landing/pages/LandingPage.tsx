import { useEffect, useState } from 'react'
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, Boxes, Check, ChevronDown, CircleDollarSign, ClipboardList, CreditCard, FileText, Menu, Package, ShieldCheck, ShoppingBag, Users, Wallet, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { SMEFlowMark } from '../../../components/SMEFlowMark'
import { planConfigurations } from '../../subscriptions/data/plans'
import './LandingPage.css'

const features = [
  { icon: ShoppingBag, title: 'Sales management', description: 'Record sales, track payments and keep everyday transactions organized.' },
  { icon: Boxes, title: 'Inventory management', description: 'Monitor stock quantities, record adjustments and spot low-stock products.' },
  { icon: Users, title: 'Customer management', description: 'Keep customer details, purchase history and outstanding balances together.' },
  { icon: Package, title: 'Supplier management', description: 'Organize supplier information and keep purchasing records close at hand.' },
  { icon: Wallet, title: 'Expense management', description: 'Record business spending and understand where your money is going.' },
  { icon: FileText, title: 'Invoicing', description: 'Create invoices, record partial payments and follow outstanding balances.' },
  { icon: BarChart3, title: 'Business reports', description: 'Review sales, expenses, inventory and performance in one place.' },
  { icon: ShieldCheck, title: 'Team management', description: 'Organize your team with roles and a clear view of workspace access.' },
]

const businessTypes = [
  { icon: ShoppingBag, title: 'Retail shops', text: 'Keep sales, products and stock in view.' },
  { icon: Package, title: 'Fashion & beauty', text: 'Organize your catalog, customers and transactions.' },
  { icon: CircleDollarSign, title: 'Restaurants & food', text: 'Bring day-to-day sales and expenses together.' },
  { icon: Boxes, title: 'Wholesalers & distributors', text: 'Track products and customer balances.' },
  { icon: ClipboardList, title: 'Service businesses', text: 'Manage customers, invoices and business spending.' },
  { icon: ShoppingBag, title: 'Online sellers', text: 'Keep orders, products and customer records organized.' },
]

const faqs = [
  { question: 'What is SMEFlow?', answer: 'SMEFlow is a business management platform that brings sales, inventory, expenses, customer and supplier records, invoices and business reports together in one workspace.' },
  { question: 'Which businesses can use SMEFlow?', answer: 'SMEFlow is designed for small businesses such as retail shops, fashion and beauty businesses, food businesses, wholesalers, service businesses and online sellers. Specialized industry workflows may vary.' },
  { question: 'Can I manage inventory?', answer: 'Yes. You can keep product records, monitor available quantities, record stock adjustments and identify products that need replenishment.' },
  { question: 'Can I record partial payments?', answer: 'Yes. Sales and invoices can track amounts paid and remaining balances, including partial payments. SMEFlow does not process payments.' },
  { question: 'Can multiple employees use one business account?', answer: 'Team management supports member records, invitations and role demonstrations. Invitations are local mock records in this preview; real user accounts and authorization are not connected.' },
  { question: 'Does SMEFlow support Ghanaian businesses?', answer: 'SMEFlow is being developed with Ghanaian businesses in mind, including GH₵ currency display and Ghana-oriented sample data.' },
  { question: 'Can I change my subscription plan?', answer: 'Plan selection is available as a simulated flow in the current preview. No payment is processed and no real subscription is changed.' },
  { question: 'Is there a free plan?', answer: 'Yes. The current provisional plans include Free, Starter, Growth and Business. Plan limits and pricing may change before launch.' },
  { question: 'Can I access SMEFlow on mobile?', answer: 'The interface is responsive and designed to adapt to mobile, tablet and desktop screens.' },
]

const demoTransactions = [
  { label: 'Kofi Mensah', detail: 'Order #SF-2048', amount: '+ GH₵ 480.00', state: 'Paid' },
  { label: 'Ama’s Kitchen', detail: 'Order #SF-2047', amount: '+ GH₵ 265.00', state: 'Paid' },
  { label: 'Abena Fashion', detail: 'Invoice #INV-105', amount: 'GH₵ 350.00', state: 'Due' },
]

export function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const previousTitle = document.title
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    const previousDescription = description?.content
    document.title = 'SMEFlow — Run Your Business. All in One Place.'
    if (description) description.content = 'Manage sales, inventory, expenses, customers, invoices and business performance in one simple platform with SMEFlow.'
    return () => {
      document.title = previousTitle
      if (description && previousDescription) description.content = previousDescription
    }
  }, [])

  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="landing-page">
      <header className="landing-header">
        <div className="landing-nav-wrap">
          <a className="landing-brand" href="#home" aria-label="SMEFlow home" onClick={closeMenu}>
            <SMEFlowMark className="landing-brand-mark" />
            <span>SMEFlow</span>
          </a>
          <button className="landing-menu-button" type="button" aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={menuOpen} aria-controls="landing-navigation" onClick={() => setMenuOpen((open) => !open)}>
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
          <nav id="landing-navigation" className={`landing-navigation${menuOpen ? ' is-open' : ''}`} aria-label="Main navigation">
            <a href="#features" onClick={closeMenu}>Features</a>
            <a href="#solutions" onClick={closeMenu}>Solutions</a>
            <a href="#pricing" onClick={closeMenu}>Pricing</a>
            <a href="#resources" onClick={closeMenu}>Resources</a>
          </nav>
          <div className="landing-nav-actions">
            <Link className="landing-login-link" to="/login">Login</Link>
            <Link className="landing-button landing-button-primary landing-nav-cta" to="/register">Get Started Free <ArrowRight size={15} /></Link>
          </div>
        </div>
      </header>

      <main id="home">
        <section className="landing-hero landing-container">
          <div className="landing-hero-copy">
            <span className="landing-eyebrow"><span /> BUSINESS MANAGEMENT, MADE CLEAR</span>
            <h1>Run Your Business.<br /><span>All in One Place.</span></h1>
            <p>Manage sales, inventory, expenses, customers and your business performance from one simple platform. SMEFlow helps you stay organized, make informed decisions and grow with confidence.</p>
            <div className="landing-hero-actions">
              <Link className="landing-button landing-button-primary" to="/register">Get Started Free <ArrowRight size={16} /></Link>
              <a className="landing-button landing-button-secondary" href="#features">Explore Features <ArrowDownRight size={16} /></a>
            </div>
            <div className="landing-hero-note"><Check size={15} /> Start with the Free plan <span /> Built for growing businesses</div>
          </div>
          <div className="landing-hero-visual" aria-label="SMEFlow product demonstration preview">
            <ProductPreview />
            <div className="landing-float-note"><span className="landing-float-icon"><ArrowUpRight size={16} /></span><span><strong>Business at a glance</strong><small>Sales, stock and activity</small></span></div>
          </div>
        </section>

        <section className="landing-value-strip" aria-label="SMEFlow benefits">
          <div className="landing-container landing-value-grid">
            {[
              ['All-in-one management', 'The essentials in one workspace', Boxes],
              ['Clear business visibility', 'See activity in context', BarChart3],
              ['Organized records', 'Keep transactions together', ClipboardList],
              ['Made to grow with you', 'Tools for your next steps', ArrowUpRight],
            ].map(([title, detail, Icon]) => <div className="landing-value-item" key={title as string}><span><Icon size={18} /></span><div><strong>{title as string}</strong><small>{detail as string}</small></div></div>)}
          </div>
        </section>

        <section id="about" className="landing-section landing-problem-section">
          <div className="landing-container landing-problem-grid">
            <div className="landing-section-copy">
              <span className="landing-eyebrow">ONE CONNECTED WORKSPACE</span>
              <h2>Less time piecing records together.<br /><span>More clarity for your next move.</span></h2>
              <p>When business information is spread across notebooks, spreadsheets and separate tools, it can be harder to see the whole picture. SMEFlow brings everyday records into one place.</p>
              <Link className="landing-text-link" to="/register">See how it works <ArrowRight size={15} /></Link>
            </div>
            <div className="landing-compare-card">
              <div className="landing-compare-side landing-compare-old">
                <span className="landing-compare-label">SCATTERED RECORDS</span>
                <div><span className="landing-compare-icon"><FileText size={17} /></span><span><strong>Sales notes</strong><small>In different places</small></span><X size={15} /></div>
                <div><span className="landing-compare-icon"><Boxes size={17} /></span><span><strong>Stock counts</strong><small>Hard to keep in sync</small></span><X size={15} /></div>
                <div><span className="landing-compare-icon"><Wallet size={17} /></span><span><strong>Expense records</strong><small>Scattered entries</small></span><X size={15} /></div>
                <div><span className="landing-compare-icon"><Users size={17} /></span><span><strong>Customer balances</strong><small>Not easy to follow</small></span><X size={15} /></div>
              </div>
              <div className="landing-compare-divider"><ArrowRight size={17} /></div>
              <div className="landing-compare-side landing-compare-new">
                <span className="landing-compare-label">SMEFLOW WORKSPACE</span>
                <div className="landing-flow-card"><SMEFlowMark className="landing-brand-mark" /><strong>Your business,<br />in one view.</strong><small>Sales · Inventory · Customers · More</small><span className="landing-flow-check"><Check size={14} /></span></div>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="landing-section landing-features-section">
          <div className="landing-container">
            <div className="landing-section-heading"><span className="landing-eyebrow">EVERYDAY TOOLS, TOGETHER</span><h2>Everything you need to stay <span>on top of business.</span></h2><p>Keep core operations connected, from the first sale to the latest report.</p></div>
            <div className="landing-feature-grid">
              {features.map(({ icon: Icon, title, description }) => <article className="landing-feature-card" key={title}><span className="landing-feature-icon"><Icon size={20} /></span><h3>{title}</h3><p>{description}</p><a href="#preview" aria-label={`See ${title.toLowerCase()} in the product preview`}><ArrowRight size={15} /></a></article>)}
            </div>
          </div>
        </section>

        <section className="landing-section landing-steps-section">
          <div className="landing-container">
            <div className="landing-section-heading"><span className="landing-eyebrow">GET STARTED AT YOUR PACE</span><h2>A clear start. <span>A more organized day.</span></h2><p>Bring your business into SMEFlow in a few straightforward steps.</p></div>
            <div className="landing-steps-grid">
              {[
                ['01', 'Create your business account', 'Set up your access to the SMEFlow workspace.'],
                ['02', 'Set up your business', 'Add business details, products and the records you need.'],
                ['03', 'Manage your operations', 'Record activity and review how your business is doing.'],
              ].map(([number, title, body], index) => <article className="landing-step" key={number}><div className="landing-step-top"><span>{number}</span>{index < 2 && <i />}</div><h3>{title}</h3><p>{body}</p></article>)}
            </div>
          </div>
        </section>

        <section id="preview" className="landing-section landing-preview-section">
          <div className="landing-container">
            <div className="landing-section-heading"><span className="landing-eyebrow">A LOOK INSIDE</span><h2>Your business picture, <span>at a glance.</span></h2><p>Explore a presentation preview with sample Ghanaian business data. Figures shown are illustrative, not your business results.</p></div>
            <div className="landing-showcase-frame"><ProductPreview expanded /></div>
          </div>
        </section>

        <section id="solutions" className="landing-section landing-business-section">
          <div className="landing-container">
            <div className="landing-section-heading"><span className="landing-eyebrow">FOR YOUR KIND OF BUSINESS</span><h2>Flexible tools for <span>the way you work.</span></h2><p>SMEFlow supports everyday business management across a range of small-business types.</p></div>
            <div className="landing-business-grid">{businessTypes.map(({ icon: Icon, title, text }) => <article className="landing-business-card" key={title}><Icon size={19} /><div><h3>{title}</h3><p>{text}</p></div></article>)}</div>
            <p className="landing-business-note">Some specialized industry processes may need additional tools beyond the features currently shown.</p>
          </div>
        </section>

        <section id="pricing" className="landing-section landing-pricing-section">
          <div className="landing-container">
            <div className="landing-section-heading"><span className="landing-eyebrow">SIMPLE, PROVISIONAL PLANS</span><h2>Start with what you need. <span>Grow when you’re ready.</span></h2><p>Choose a plan that fits where your business is today. Prices and limits are provisional.</p></div>
            <div className="landing-pricing-grid">
              {planConfigurations.map((plan) => <article className={`landing-plan-card${plan.recommended ? ' is-recommended' : ''}`} key={plan.id}>
                {plan.recommended && <span className="landing-plan-badge">Recommended</span>}
                <h3>{plan.name}</h3><p className="landing-plan-description">{plan.description}</p>
                <div className="landing-plan-price"><strong>{formatGhsPrice(plan.monthlyPrice)}</strong><span>/ month</span></div>
                <ul>{plan.features.slice(0, 4).map((feature) => <li key={feature}><Check size={14} />{feature}</li>)}</ul>
                <Link className={`landing-button ${plan.recommended ? 'landing-button-primary' : 'landing-button-secondary'}`} to="/register">Get Started <ArrowRight size={14} /></Link>
              </article>)}
            </div>
            <p className="landing-pricing-footnote">All prices are provisional monthly rates. <Link to="/pricing">View full plan details <ArrowRight size={13} /></Link></p>
          </div>
        </section>

        <section id="resources" className="landing-section landing-faq-section">
          <div className="landing-container landing-faq-grid">
            <div className="landing-section-copy"><span className="landing-eyebrow">GOOD TO KNOW</span><h2>Questions? <span>We’ve got the basics covered.</span></h2><p>Learn what SMEFlow can do today and what is still part of the preview.</p><Link className="landing-text-link" to="/pricing">Explore plan details <ArrowRight size={15} /></Link></div>
            <div id="faq" className="landing-faq-list">{faqs.map(({ question, answer }) => <details className="landing-faq-item" key={question}><summary>{question}<ChevronDown size={17} /></summary><p>{answer}</p></details>)}</div>
          </div>
        </section>

        <section className="landing-final-cta">
          <div className="landing-container landing-final-cta-inner"><span className="landing-cta-mark"><Activity size={22} /></span><h2>Take Control of Your Business Operations.</h2><p>Bring your everyday business activities together with SMEFlow.</p><div><Link className="landing-button landing-button-white" to="/register">Get Started Free <ArrowRight size={15} /></Link><Link className="landing-button landing-button-ghost" to="/pricing">View Pricing</Link></div></div>
        </section>
      </main>

      <footer id="footer" className="landing-footer">
        <div className="landing-container">
          <div className="landing-footer-top">
            <div className="landing-footer-brand"><a className="landing-brand" href="#home"><SMEFlowMark className="landing-brand-mark" /><span>SMEFlow</span></a><p>Run Your Business.<br />All in One Place.</p><small>Business management for growing businesses.</small></div>
            <div className="landing-footer-column"><h3>Product</h3><a href="#features">Features</a><a href="#pricing">Pricing</a><a href="#preview">Product Overview</a></div>
            <div className="landing-footer-column"><h3>Company</h3><a href="#about">About SMEFlow</a><Link to="/help">Contact support</Link></div>
            <div className="landing-footer-column"><h3>Resources</h3><Link to="/help">Help Center</Link><a href="#faq">FAQs</a></div>
            <div className="landing-footer-column"><h3>Legal</h3><Link to="/terms">Terms of Service</Link><Link to="/privacy">Privacy Policy</Link></div>
            <div className="landing-footer-column"><h3>Account</h3><Link to="/login">Login</Link><Link to="/register">Create Account</Link></div>
          </div>
          <div className="landing-footer-bottom"><span>© {new Date().getFullYear()} SMEFlow. All rights reserved.</span><span><Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link> · <Link to="/help">Support</Link></span></div>
        </div>
      </footer>
    </div>
  )
}

function ProductPreview({ expanded = false }: { expanded?: boolean }) {
  return <div className={`landing-product-window${expanded ? ' is-expanded' : ''}`}>
    <aside className="landing-demo-sidebar"><div className="landing-demo-brand"><SMEFlowMark className="landing-brand-mark" /><strong>SMEFlow</strong></div><div className="landing-demo-business"><span>AC</span><div><strong>Akosua’s Crafts</strong><small>Business workspace</small></div><ChevronDown size={12} /></div><div className="landing-demo-nav-label">WORKSPACE</div><div className="landing-demo-nav active"><BarChart3 size={14} />Overview</div><div className="landing-demo-nav"><ShoppingBag size={14} />Sales</div><div className="landing-demo-nav"><Boxes size={14} />Products</div><div className="landing-demo-nav"><Users size={14} />Customers</div><div className="landing-demo-nav"><Wallet size={14} />Expenses</div><div className="landing-demo-nav"><FileText size={14} />Invoices</div></aside>
    <div className="landing-demo-main">
      <div className="landing-demo-topbar"><div><span>Workspace</span><b>/</b><strong>Overview</strong></div><span className="landing-demo-avatar">AM</span></div>
      <div className="landing-demo-content">
        <div className="landing-demo-heading"><div><h3>Good morning, Akosua</h3><p>Here’s a snapshot of your business. <span>Demo data</span></p></div><span className="landing-demo-date">This month⌄</span></div>
        <div className="landing-demo-kpis">
          <div><span>Total sales <ShoppingBag size={12} /></span><strong>GH₵ 24,680</strong><small><i>+8.2%</i> vs. last month</small></div>
          <div><span>Expenses <Wallet size={12} /></span><strong>GH₵ 8,340</strong><small>Recorded this month</small></div>
          <div><span>Outstanding <CreditCard size={12} /></span><strong>GH₵ 2,150</strong><small>Across 6 invoices</small></div>
        </div>
        <div className="landing-demo-panels">
          <div className="landing-demo-chart-card"><div className="landing-demo-card-heading"><div><strong>Sales overview</strong><small>Illustrative monthly activity</small></div><span>GH₵</span></div><div className="landing-chart-value">GH₵ 24,680 <small><ArrowUpRight size={11} /> 8.2%</small></div><div className="landing-chart"><div className="landing-chart-y"><span>8k</span><span>6k</span><span>4k</span><span>2k</span></div><svg viewBox="0 0 480 120" role="img" aria-label="Illustrative sales trend chart"><defs><linearGradient id="landingChartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#3b82f6" stopOpacity=".24" /><stop offset="100%" stopColor="#3b82f6" stopOpacity="0" /></linearGradient></defs><path d="M0 92 C28 85 34 66 64 73 S105 88 136 62 S179 76 209 48 S251 67 280 41 S327 57 354 32 S394 47 420 23 S455 29 480 10 V120 H0 Z" fill="url(#landingChartFill)" /><path d="M0 92 C28 85 34 66 64 73 S105 88 136 62 S179 76 209 48 S251 67 280 41 S327 57 354 32 S394 47 420 23 S455 29 480 10" fill="none" stroke="#60a5fa" strokeWidth="2.5" /></svg><div className="landing-chart-x"><span>1</span><span>5</span><span>10</span><span>15</span><span>20</span><span>25</span><span>30</span></div></div></div>
          <div className="landing-demo-stock-card"><div className="landing-demo-card-heading"><div><strong>Inventory snapshot</strong><small>Products to keep an eye on</small></div><Boxes size={14} /></div><div className="landing-stock-row"><span className="landing-stock-product">Kente Tote Bag<small>SKU-104 · Accessories</small></span><span className="landing-stock-qty low">4 left</span></div><div className="landing-stock-row"><span className="landing-stock-product">Beaded Bracelet<small>SKU-208 · Jewelry</small></span><span className="landing-stock-qty">18 left</span></div><div className="landing-stock-row"><span className="landing-stock-product">Handwoven Basket<small>SKU-315 · Home</small></span><span className="landing-stock-qty">26 left</span></div></div>
        </div>
        <div className="landing-demo-transactions"><div className="landing-demo-card-heading"><div><strong>Recent activity</strong><small>Sample transactions and invoices</small></div><span>View all <ArrowRight size={11} /></span></div>{demoTransactions.map((transaction) => <div className="landing-demo-transaction" key={transaction.detail}><span className="landing-demo-transaction-icon"><CircleDollarSign size={13} /></span><span className="landing-demo-transaction-name"><strong>{transaction.label}</strong><small>{transaction.detail}</small></span><strong className="landing-demo-transaction-amount">{transaction.amount}</strong><span className={`landing-demo-status${transaction.state === 'Due' ? ' due' : ''}`}>{transaction.state}</span></div>)}</div>
      </div>
    </div>
    <span className="landing-demo-disclaimer">Illustrative product preview · Sample data</span>
  </div>
}

function formatGhsPrice(amount: number) {
  return `GH₵ ${amount.toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
