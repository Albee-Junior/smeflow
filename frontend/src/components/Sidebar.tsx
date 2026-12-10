import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Check, ChevronDown, HelpCircle, LogOut, Plus, Store, X } from 'lucide-react'
import { navigationItems } from '../data/dashboard'
import { SMEFlowMark } from './SMEFlowMark'

interface SidebarProps {
  isOpen: boolean
  onClose: () => void
  onLogout: () => void
  memberName: string
  memberRole: string
  businessName: string
}

export function Sidebar({ isOpen, onClose, onLogout, memberName, memberRole, businessName }: SidebarProps) {
  const [businessMenuOpen, setBusinessMenuOpen] = useState(false)
  const location = useLocation()

  return (
    <aside className={`sidebar${isOpen ? ' sidebar-open' : ''}`}>
      <div className="brand-row">
        <Link to="/dashboard" className="brand" onClick={onClose} aria-label="SMEFlow dashboard">
          <SMEFlowMark className="brand-mark" />
          <span>SME<span className="brand-light">Flow</span></span>
        </Link>
        <button className="icon-button close-sidebar" aria-label="Close navigation" onClick={onClose}><X size={18} /></button>
      </div>

      <div className="business-switcher-wrap">
        <button className="business-switcher" onClick={() => setBusinessMenuOpen((open) => !open)} aria-expanded={businessMenuOpen}>
          <span className="business-avatar"><Store size={17} /></span>
          <span className="business-copy"><strong>{businessName}</strong><small>Business workspace</small></span>
          <ChevronDown size={15} className={businessMenuOpen ? 'chevron-up' : ''} />
        </button>
        {businessMenuOpen && <div className="business-menu">
          <div className="business-menu-heading">YOUR BUSINESSES</div>
          <button className="business-menu-item selected"><span className="business-avatar small"><Store size={14} /></span><span>{businessName}</span><Check size={15} /></button>
          <button className="business-menu-item" onClick={() => setBusinessMenuOpen(false)}><Plus size={15} /><span>Add a business</span></button>
        </div>}
      </div>

      <nav className="primary-nav" aria-label="Main navigation">
        <p className="nav-section-label">MENU</p>
        {navigationItems.filter(({ path }) => ['/dashboard', '/sales', '/products', '/inventory'].includes(path)).map(({ label, path, icon: Icon }) => (
          <Link key={path} to={path} onClick={onClose} className={`nav-link${location.pathname === path || (['/sales', '/products', '/inventory'].includes(path) && location.pathname.startsWith(`${path}/`)) ? ' active' : ''}`}>
            <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
            {label === 'Invoices' && <span className="nav-badge">3</span>}
          </Link>
        ))}
        <p className="nav-section-label nav-settings-label">RELATIONSHIPS</p>
        {navigationItems.filter(({ path }) => ['/customers', '/suppliers'].includes(path)).map(({ label, path, icon: Icon }) => (
          <Link key={path} to={path} onClick={onClose} className={`nav-link${location.pathname === path || location.pathname.startsWith(`${path}/`) ? ' active' : ''}`}>
            <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
          </Link>
        ))}
        <p className="nav-section-label nav-settings-label">PREFERENCES</p>
        {navigationItems.filter(({ path }) => ['/expenses', '/invoices', '/reports', '/team', '/settings', '/pricing'].includes(path)).map(({ label, path, icon: Icon }) => (
          <Link key={path} to={path} onClick={onClose} className={`nav-link${location.pathname === path || (path === '/settings' && location.pathname.startsWith('/settings/')) || (path === '/pricing' && location.pathname === '/subscription') ? ' active' : ''}`}>
            <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
          </Link>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="upgrade-card">
          <div className="upgrade-icon"><Store size={16} /></div>
          <strong>Grow your business</strong>
          <p>Unlock more tools to take your business further.</p>
          <button onClick={() => setBusinessMenuOpen(false)}>Explore plans <span>→</span></button>
        </div>
        <Link className="sidebar-footer-link" to="/help" onClick={onClose}><HelpCircle size={17} />Help & support</Link>
        <div className="sidebar-user">
          <span className="avatar">{memberName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span>
          <span className="sidebar-user-copy"><strong>{memberName}</strong><small>{memberRole}</small></span>
          <button className="icon-button logout-button" aria-label="Sign out" onClick={onLogout}><LogOut size={16} /></button>
        </div>
      </div>
    </aside>
  )
}
