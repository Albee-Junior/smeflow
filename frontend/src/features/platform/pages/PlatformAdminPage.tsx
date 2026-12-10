import { useState } from 'react'
import { Activity, Building2, ChevronLeft, ChevronRight, CircleDollarSign, LayoutDashboard, Search, ShieldCheck, Users, X } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthApiError } from '../../auth/services/authApi'
import { useAuth } from '../../auth/hooks/useAuth'
import {
  getPlatformAuditLogs,
  getPlatformBusinesses,
  getPlatformOverview,
  getPlatformStaff,
  getPlatformUsers,
  setPlatformBusinessStatus,
  type PlatformBusiness,
} from '../api/platformApi'
import './PlatformAdminPage.css'

type AdminSection = 'overview' | 'businesses' | 'users' | 'staff' | 'audit-logs'

const links: Array<{ id: AdminSection; label: string; path: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', path: '/platform/admin', icon: LayoutDashboard },
  { id: 'businesses', label: 'Businesses', path: '/platform/admin/businesses', icon: Building2 },
  { id: 'users', label: 'Users', path: '/platform/admin/users', icon: Users },
  { id: 'staff', label: 'Platform staff', path: '/platform/admin/staff', icon: ShieldCheck },
  { id: 'audit-logs', label: 'Audit logs', path: '/platform/admin/audit-logs', icon: Activity },
]

function platformError(error: unknown) {
  if (error instanceof AuthApiError && error.status === 403) return 'Your platform role does not allow access to this information.'
  return error instanceof Error ? error.message : 'The platform request could not be completed.'
}

export function PlatformAdminPage() {
  const { session, loading } = useAuth()
  const path = useLocation().pathname
  if (loading) return <div className="platform-loading">Checking platform access…</div>
  if (!session) return <Navigate to="/login" replace state={{ from: { pathname: path } }} />

  return <div className="platform-admin-shell">
    <aside className="platform-admin-sidebar">
      <Link to="/" className="platform-admin-brand"><span className="platform-admin-logo">SF</span><span>SMEFlow<small>PLATFORM</small></span></Link>
      <div className="platform-admin-label">OPERATIONS</div>
      <nav aria-label="Platform administration">{links.map(({ id, label, path: href, icon: Icon }) => <Link key={id} to={href} className={`platform-admin-nav${(path === href || (id === 'overview' && path === '/platform/admin/')) ? ' active' : ''}`}><Icon size={17} />{label}</Link>)}</nav>
      <div className="platform-admin-sidebar-foot"><span className="platform-secure-dot" /> Staff access controls apply</div>
    </aside>
    <div className="platform-admin-main">
      <header className="platform-admin-topbar">
        <div className="platform-admin-crumb">SMEFLOW <span>/</span> PLATFORM ADMIN <span>/</span> <strong>{links.find((item) => item.path === path)?.label ?? 'Overview'}</strong></div>
        <div className="platform-admin-top-actions"><label><Search size={15} /><input placeholder="Search platform" aria-label="Search platform" /></label><span className="platform-admin-user">{session.user.fullName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span></div>
      </header>
      <main className="platform-admin-content">
        <Routes>
          <Route path="/platform/admin" element={<PlatformOverview />} />
          <Route path="/platform/admin/businesses" element={<BusinessesDirectory />} />
          <Route path="/platform/admin/users" element={<UsersDirectory />} />
          <Route path="/platform/admin/staff" element={<StaffDirectory />} />
          <Route path="/platform/admin/audit-logs" element={<AuditDirectory />} />
          <Route path="*" element={<Navigate to="/platform/admin" replace />} />
        </Routes>
      </main>
    </div>
  </div>
}

function PageHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="platform-page-heading"><div><p>{eyebrow}</p><h1>{title}</h1><span>{description}</span></div></div>
}

function QueryError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return <div className="platform-error" role="alert"><strong>Could not load this section</strong><p>{platformError(error)}</p><button onClick={onRetry}>Retry</button></div>
}

function PlatformOverview() {
  const query = useQuery({ queryKey: ['platform', 'overview'], queryFn: getPlatformOverview })
  if (query.isPending) return <div className="platform-loading">Loading platform overview…</div>
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />
  const data = query.data.data
  const stats = [
    { label: 'Registered businesses', value: data.businesses.total.toLocaleString(), detail: `${data.businesses.active} active · ${data.businesses.suspended} suspended`, icon: Building2 },
    { label: 'Registered users', value: data.users.total.toLocaleString(), detail: `${data.users.verified} verified · ${data.users.new_this_month} new this month`, icon: Users },
    { label: 'Active subscriptions', value: data.subscriptions.active.toLocaleString(), detail: `${data.subscriptions.trialing} trial · ${data.subscriptions.past_due} past due`, icon: ShieldCheck },
    { label: 'Estimated monthly recurring revenue', value: `GH₵ ${data.revenue.estimatedMrr}`, detail: 'Based on active configured plan prices; not collections', icon: CircleDollarSign },
  ]
  return <section className="platform-dashboard">
    <PageHeading eyebrow="PLATFORM OPERATIONS" title="Platform overview" description="Service-level business and account indicators from current platform records." />
    <div className="platform-stat-grid">{stats.map(({ label, value, detail, icon: Icon }) => <article className="platform-stat-card" key={label}><span className="platform-stat-icon"><Icon size={18} /></span><small>{label}</small><strong>{value}</strong><p>{detail}</p></article>)}</div>
    <div className="platform-overview-panels">
      <section className="platform-panel"><div className="platform-panel-heading"><h2>Account activity</h2><span>Current database totals</span></div><div className="platform-overview-list"><div><span>New businesses this month</span><strong>{data.businesses.new_this_month}</strong></div><div><span>New users this month</span><strong>{data.users.new_this_month}</strong></div><div><span>Accounts awaiting support attention</span><strong>{data.support.awaiting_attention}</strong></div><div><span>Estimated MRR source</span><strong className="platform-small-value">Configured plan price</strong></div></div></section>
      <section className="platform-panel platform-note-panel"><span className="platform-stat-icon"><Activity size={18} /></span><h2>Figures are intentionally conservative</h2><p>Recurring revenue is an estimate based on active subscriptions and current plan configuration. Provider-confirmed collections and historical trends are not represented as available until billing data is connected.</p></section>
    </div>
  </section>
}

function BusinessesDirectory() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const query = useQuery({ queryKey: ['platform', 'businesses', search, page], queryFn: () => getPlatformBusinesses(search, page) })
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: ({ business, status, reason }: { business: PlatformBusiness; status: 'active' | 'suspended'; reason: string }) => setPlatformBusinessStatus(business.id, status, reason),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['platform'] }),
  })
  const [selected, setSelected] = useState<PlatformBusiness | null>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const rows = query.data?.data ?? []
  return <section>
    <PageHeading eyebrow="TENANT OPERATIONS" title="Businesses" description="Review customer business accounts, their subscription status and basic usage." />
    <div className="platform-panel platform-directory-panel">
      <div className="platform-directory-toolbar"><label><Search size={15} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search business, ID or owner" /></label><span>{query.data?.meta.total ?? '—'} businesses</span></div>
      {query.isPending ? <div className="platform-loading">Loading business directory…</div> : query.isError ? <QueryError error={query.error} onRetry={() => void query.refetch()} /> : rows.length === 0 ? <div className="platform-empty">No business accounts match this search.</div> : <div className="platform-table-wrap"><table className="platform-table"><thead><tr><th>BUSINESS</th><th>OWNER</th><th>PLAN</th><th>MEMBERS</th><th>PRODUCTS</th><th>STATUS</th><th /></tr></thead><tbody>{rows.map((business) => <tr key={business.id}><td><strong>{business.name}</strong><small>{business.businessType} · {business.id.slice(0, 8)}</small></td><td>{business.ownerName ?? '—'}<small>{business.ownerEmail ?? '—'}</small></td><td>{business.planName ?? 'Free'}<small>{business.subscriptionStatus ?? 'No subscription record'}</small></td><td>{business.memberCount}</td><td>{business.productCount}</td><td><span className={`platform-status ${business.status}`}>{business.status}</span></td><td><button className="platform-action-button" onClick={() => { setSelected(business); setReason(''); setError('') }}>{business.status === 'active' ? 'Suspend' : 'Reactivate'}</button></td></tr>)}</tbody></table></div>}
      <div className="platform-pagination"><span>Page {page}</span><button aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft size={16} /></button><button aria-label="Next page" disabled={rows.length < (query.data?.meta.pageSize ?? 20)} onClick={() => setPage((value) => value + 1)}><ChevronRight size={16} /></button></div>
    </div>
    {selected && <div className="platform-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null) }}><section className="platform-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="platform-confirm-title"><button className="platform-modal-close" aria-label="Close dialog" onClick={() => setSelected(null)}><X size={17} /></button><p className="platform-modal-eyebrow">BUSINESS ACCOUNT ACTION</p><h2 id="platform-confirm-title">{selected.status === 'active' ? 'Suspend business?' : 'Reactivate business?'}</h2><p>{selected.name} data remains intact. Suspension blocks business operations except account notices and support access.</p><label>Reason<textarea value={reason} onChange={(event) => setReason(event.target.value)} minLength={5} maxLength={1000} placeholder="Document the administrative reason" /></label>{error && <p className="platform-inline-error" role="alert">{error}</p>}<div><button className="platform-cancel-button" onClick={() => setSelected(null)}>Cancel</button><button className="platform-confirm-button" disabled={reason.trim().length < 5 || mutation.isPending} onClick={() => { setError(''); mutation.mutate({ business: selected, status: selected.status === 'active' ? 'suspended' : 'active', reason }, { onSuccess: () => setSelected(null), onError: (requestError) => setError(platformError(requestError)) }) }}>{mutation.isPending ? 'Saving…' : selected.status === 'active' ? 'Suspend account' : 'Reactivate account'}</button></div></section></div>}
  </section>
}

function UsersDirectory() {
  const [search, setSearch] = useState('')
  const query = useQuery({ queryKey: ['platform', 'users', search], queryFn: () => getPlatformUsers(search) })
  return <section><PageHeading eyebrow="IDENTITY OPERATIONS" title="Users" description="Review account status and business membership counts without exposing credentials or tokens." /><div className="platform-panel platform-directory-panel"><div className="platform-directory-toolbar"><label><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name or email" /></label><span>{query.data?.data.length ?? '—'} shown</span></div>{query.isPending ? <div className="platform-loading">Loading user directory…</div> : query.isError ? <QueryError error={query.error} onRetry={() => void query.refetch()} /> : <div className="platform-table-wrap"><table className="platform-table"><thead><tr><th>USER</th><th>VERIFICATION</th><th>BUSINESSES</th><th>STATUS</th><th>REGISTERED</th></tr></thead><tbody>{query.data?.data.map((user) => <tr key={user.id}><td><strong>{user.fullName}</strong><small>{user.email}</small></td><td>{user.emailVerifiedAt ? 'Verified' : 'Unverified'}</td><td>{user.businessMembershipCount}</td><td><span className={`platform-status ${user.status}`}>{user.status}</span></td><td>{new Date(user.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table></div>}</div></section>
}

function StaffDirectory() {
  const query = useQuery({ queryKey: ['platform', 'staff'], queryFn: getPlatformStaff })
  return <section><PageHeading eyebrow="PLATFORM ACCESS" title="Platform staff" description="Customer business roles do not grant platform access. Only explicitly provisioned platform staff appear here." /><div className="platform-panel platform-directory-panel">{query.isPending ? <div className="platform-loading">Loading authorized platform staff…</div> : query.isError ? <QueryError error={query.error} onRetry={() => void query.refetch()} /> : !query.data?.data.length ? <div className="platform-empty">No platform staff are provisioned.</div> : <div className="platform-table-wrap"><table className="platform-table"><thead><tr><th>STAFF MEMBER</th><th>PLATFORM ROLE</th><th>STATUS</th><th>JOINED</th></tr></thead><tbody>{query.data.data.map((staff) => <tr key={staff.id}><td><strong>{staff.fullName}{staff.isPlatformOwner ? ' · Owner' : ''}</strong><small>{staff.email}</small></td><td>{staff.roles.join(', ') || 'No assigned role'}</td><td><span className={`platform-status ${staff.status}`}>{staff.status}</span></td><td>{new Date(staff.joinedAt).toLocaleDateString()}</td></tr>)}</tbody></table></div>}</div></section>
}

function AuditDirectory() {
  const query = useQuery({ queryKey: ['platform', 'audit', 1], queryFn: () => getPlatformAuditLogs(1) })
  return <section><PageHeading eyebrow="GOVERNANCE" title="Platform audit log" description="Read-only history of administrative changes and their documented reasons." /><div className="platform-panel platform-directory-panel">{query.isPending ? <div className="platform-loading">Loading audit events…</div> : query.isError ? <QueryError error={query.error} onRetry={() => void query.refetch()} /> : !query.data?.data.length ? <div className="platform-empty">No platform audit events have been recorded.</div> : <div className="platform-table-wrap"><table className="platform-table"><thead><tr><th>EVENT</th><th>ACTOR</th><th>RESOURCE</th><th>REASON</th><th>DATE</th></tr></thead><tbody>{query.data.data.map((event) => <tr key={event.id}><td><strong>{event.action}</strong></td><td>{event.actorName ?? 'System'}<small>{event.actorEmail ?? ''}</small></td><td>{event.resourceType}<small>{event.resourceId ?? '—'}</small></td><td>{event.reason ?? '—'}</td><td>{new Date(event.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div>}</div></section>
}
