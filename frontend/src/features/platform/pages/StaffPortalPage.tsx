import { useState, type FormEvent } from 'react'
import { Activity, ArrowLeft, ArrowUpRight, ChevronDown, Clock3, Inbox, MessageSquare, Search, ShieldCheck, UserRound, Users } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { AuthApiError } from '../../auth/services/authApi'
import { useAuth } from '../../auth/hooks/useAuth'
import { getPlatformStaff } from '../api/platformApi'
import {
  assignStaffTicket,
  getStaffActivity,
  getStaffOverview,
  getStaffTicket,
  getStaffTickets,
  sendStaffTicketMessage,
  updateStaffTicketStatus,
  type TicketStatus,
} from '../api/staffApi'
import type { StaffTicket } from '../api/staffApi'
import './StaffPortalPage.css'

const ticketStates: TicketStatus[] = ['Open', 'In Progress', 'Waiting for User', 'Escalated', 'Resolved', 'Closed']

function getErrorMessage(error: unknown) {
  if (error instanceof AuthApiError && error.status === 403) return 'Your platform role does not allow access to this information.'
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

function StaffError({ error, retry }: { error: unknown; retry: () => void }) {
  return <div className="staff-error" role="alert"><strong>Could not load this section</strong><p>{getErrorMessage(error)}</p><button onClick={retry}>Retry</button></div>
}

export function StaffPortalPage() {
  const { session, loading } = useAuth()
  const path = useLocation().pathname
  if (loading) return <div className="staff-loading">Checking staff access…</div>
  if (!session) return <Navigate to="/login" replace state={{ from: { pathname: path } }} />
  const nav = [
    { path: '/staff', label: 'My workspace', icon: Users },
    { path: '/staff/tickets', label: 'Support tickets', icon: Inbox },
    { path: '/staff/activity', label: 'Team activity', icon: Activity },
  ]
  return <div className="staff-portal">
    <aside className="staff-sidebar">
      <Link to="/" className="staff-brand"><span>SF</span><strong>SMEFlow<small>STAFF PORTAL</small></strong></Link>
      <p className="staff-nav-label">SUPPORT WORKSPACE</p>
      <nav aria-label="Staff portal">{nav.map(({ path: target, label, icon: Icon }) => <Link key={target} to={target} className={`staff-nav${path === target || (target !== '/staff' && path.startsWith(`${target}/`)) ? ' active' : ''}`}><Icon size={16} />{label}</Link>)}</nav>
      <div className="staff-sidebar-bottom"><ShieldCheck size={14} /> Permission-checked access</div>
    </aside>
    <div className="staff-workspace">
      <header className="staff-topbar"><div><span>SMEFLOW</span><b>/</b><strong>STAFF</strong></div><div className="staff-user"><span>{session.user.fullName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span>{session.user.fullName}</div></header>
      <main className="staff-content"><Routes>
        <Route path="/staff" element={<StaffHome />} />
        <Route path="/staff/tickets" element={<StaffTicketList />} />
        <Route path="/staff/tickets/:ticketId" element={<StaffTicketDetail />} />
        <Route path="/staff/activity" element={<StaffActivityPage />} />
        <Route path="*" element={<Navigate to="/staff" replace />} />
      </Routes></main>
    </div>
  </div>
}

function StaffHeading({ eyebrow, title, description, back }: { eyebrow: string; title: string; description: string; back?: string }) {
  return <div className="staff-heading">{back && <Link to={back}><ArrowLeft size={14} /> All tickets</Link>}<p>{eyebrow}</p><h1>{title}</h1><span>{description}</span></div>
}

function StaffHome() {
  const overview = useQuery({ queryKey: ['staff', 'overview'], queryFn: getStaffOverview })
  const tickets = useQuery({ queryKey: ['staff', 'tickets', '', ''], queryFn: () => getStaffTickets() })
  if (overview.isPending) return <div className="staff-loading">Loading your workspace…</div>
  if (overview.isError) return <StaffError error={overview.error} retry={() => void overview.refetch()} />
  const work = overview.data.data.workload
  const stats = [
    ['Assigned to me', work.assigned ?? 0],
    ['Unassigned queue', work.unassigned ?? 0],
    ['Awaiting response', work.awaiting_response ?? 0],
    ['Awaiting customer', work.awaiting_user ?? 0],
    ['Urgent tickets', work.urgent ?? 0],
    ['Resolved this week', work.recently_resolved ?? 0],
  ]
  return <section><StaffHeading eyebrow="STAFF WORKSPACE" title="My workspace" description="Support queue and activity available to your platform role." />
    <div className="staff-kpi-grid">{stats.map(([label, count]) => <article key={label}><small>{label}</small><strong>{count}</strong></article>)}</div>
    <div className="staff-home-grid">
      <section className="staff-panel"><div className="staff-panel-title"><h2>Recent tickets</h2><Link to="/staff/tickets">View queue <ArrowUpRight size={13} /></Link></div>{tickets.isError ? <StaffError error={tickets.error} retry={() => void tickets.refetch()} /> : tickets.isPending ? <div className="staff-loading">Loading tickets…</div> : <TicketRows tickets={tickets.data.data.slice(0, 6)} empty="No tickets require attention." />}</section>
      <section className="staff-panel"><div className="staff-panel-title"><h2>Recent activity</h2><Link to="/staff/activity">View all <ArrowUpRight size={13} /></Link></div><ActivityRows items={overview.data.data.activity} /></section>
    </div>
  </section>
}

function TicketRows({ tickets, empty }: { tickets: StaffTicket[]; empty: string }) {
  if (!tickets.length) return <div className="staff-empty">{empty}</div>
  return <div className="staff-ticket-rows">{tickets.map((ticket) => <Link className="staff-ticket-row" to={`/staff/tickets/${ticket.id}`} key={ticket.id}><span className={`staff-priority ${ticket.priority.toLowerCase()}`} /><div><strong>{ticket.subject}</strong><small>{ticket.businessName} · {ticket.requesterName ?? ticket.requesterEmail ?? 'Requester unavailable'}</small></div><span className={`staff-status ${ticket.status.toLowerCase().replaceAll(' ', '-')}`}>{ticket.status}</span><time>{new Date(ticket.updatedAt).toLocaleDateString()}</time></Link>)}</div>
}

function StaffTicketList() {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const query = useQuery({ queryKey: ['staff', 'tickets', search, status], queryFn: () => getStaffTickets(search, status) })
  return <section><StaffHeading eyebrow="CUSTOMER SUPPORT" title="Support tickets" description="Review customer conversations, assign ownership, and track case status." />
    <div className="staff-panel staff-ticket-panel"><div className="staff-list-toolbar"><label><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search subject, business, requester or ticket" /></label><label className="staff-select"><span className="sr-only">Filter by status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option>{ticketStates.map((state) => <option key={state} value={state}>{state}</option>)}</select><ChevronDown size={13} /></label></div>
      {query.isPending ? <div className="staff-loading">Loading support queue…</div> : query.isError ? <StaffError error={query.error} retry={() => void query.refetch()} /> : <TicketRows tickets={query.data.data} empty="No tickets match your filters." />}
    </div>
  </section>
}

function StaffTicketDetail() {
  const { ticketId = '' } = useParams()
  const { session } = useAuth()
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['staff', 'ticket', ticketId], queryFn: () => getStaffTicket(ticketId), enabled: Boolean(ticketId) })
  const ticket = query.data?.data
  const invalidate = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['staff', 'ticket', ticketId] }),
    queryClient.invalidateQueries({ queryKey: ['staff', 'tickets'] }),
    queryClient.invalidateQueries({ queryKey: ['staff', 'overview'] }),
    queryClient.invalidateQueries({ queryKey: ['platform', 'audit'] }),
  ])
  const assignMutation = useMutation({ mutationFn: (id: string | null) => assignStaffTicket(ticketId, id), onSuccess: invalidate })
  const statusMutation = useMutation({ mutationFn: (status: TicketStatus) => updateStaffTicketStatus(ticketId, status), onSuccess: invalidate })
  const messageMutation = useMutation({ mutationFn: ({ message, internal }: { message: string; internal: boolean }) => sendStaffTicketMessage(ticketId, message, internal), onSuccess: invalidate })
  const [message, setMessage] = useState('')
  const [internalNote, setInternalNote] = useState(false)
  const [notice, setNotice] = useState('')
  if (query.isPending) return <div className="staff-loading">Loading ticket…</div>
  if (query.isError) return <StaffError error={query.error} retry={() => void query.refetch()} />
  if (!ticket) return <div className="staff-empty">Ticket not found.</div>
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!message.trim()) return
    setNotice('')
    messageMutation.mutate({ message: message.trim(), internal: internalNote }, {
      onSuccess: () => { setMessage(''); setNotice(internalNote ? 'Internal note saved.' : 'Reply sent to the customer.') },
      onError: (error) => setNotice(getErrorMessage(error)),
    })
  }
  const updateStatus = (next: TicketStatus) => statusMutation.mutate(next, {
    onSuccess: () => setNotice(`Ticket moved to ${next}.`),
    onError: (error) => setNotice(getErrorMessage(error)),
  })
  const updateAssignment = (assignee: string | null) => assignMutation.mutate(assignee, {
    onSuccess: () => setNotice(assignee ? 'Ticket assigned to you.' : 'Ticket returned to the unassigned queue.'),
    onError: (error) => setNotice(getErrorMessage(error)),
  })
  return <section><StaffHeading eyebrow={`TICKET · ${ticket.id.slice(0, 8).toUpperCase()}`} title={ticket.subject} description={`${ticket.businessName} · ${ticket.requesterName ?? ticket.requesterEmail ?? 'Requester unavailable'} · Opened ${new Date(ticket.createdAt).toLocaleString()}`} back="/staff/tickets" />
    <div className="staff-ticket-detail-grid"><div className="staff-panel staff-conversation">
      <div className="staff-conversation-header"><div><span className={`staff-priority ${ticket.priority.toLowerCase()}`} />{ticket.priority} priority <span>·</span> {ticket.category}</div><span className={`staff-status ${ticket.status.toLowerCase().replaceAll(' ', '-')}`}>{ticket.status}</span></div>
      <div className="staff-messages">{ticket.messages.map((item) => <article key={item.id} className={`staff-message${item.internalNote ? ' internal' : ''}`}><header><strong>{item.authorName ?? 'Former user'}{item.userId === session?.user.id ? ' (you)' : ''}</strong><time>{new Date(item.createdAt).toLocaleString()}</time>{item.internalNote && <span>INTERNAL NOTE</span>}</header><p>{item.message}</p></article>)}</div>
      <form className="staff-reply-form" onSubmit={submit}><div className="staff-note-toggle"><label><input type="checkbox" checked={internalNote} onChange={(event) => setInternalNote(event.target.checked)} /> Internal note (not visible to customer)</label><span>{message.length}/10000</span></div><textarea value={message} maxLength={10000} onChange={(event) => setMessage(event.target.value)} placeholder={internalNote ? 'Add an internal note for staff…' : 'Write a customer-visible reply…'} /><div className="staff-reply-footer">{notice && <span role="status">{notice}</span>}<button disabled={!message.trim() || messageMutation.isPending || ticket.status === 'Closed'}>{messageMutation.isPending ? 'Sending…' : internalNote ? 'Add internal note' : 'Send reply'} <MessageSquare size={13} /></button></div></form>
    </div><aside className="staff-panel staff-ticket-sidebar"><h2>Ticket details</h2><div className="staff-detail-pair"><span>Status</span><select value={ticket.status} onChange={(event) => updateStatus(event.target.value as TicketStatus)} disabled={statusMutation.isPending}>{ticketStates.map((state) => <option key={state}>{state}</option>)}</select></div><div className="staff-detail-pair"><span>Assigned to</span><strong>{ticket.assignedStaffName ?? 'Unassigned'}</strong></div><div className="staff-assignment-buttons"><button onClick={() => updateAssignment(session?.user.id ?? null)} disabled={assignMutation.isPending || ticket.assignedStaffUserId === session?.user.id}><UserRound size={13} /> Assign to me</button><button onClick={() => updateAssignment(null)} disabled={assignMutation.isPending || !ticket.assignedStaffUserId}><Users size={13} /> Unassign</button></div><div className="staff-detail-pair"><span>Business</span><strong>{ticket.businessName}</strong></div><div className="staff-detail-pair"><span>Requester</span><strong>{ticket.requesterName ?? 'Unavailable'}<small>{ticket.requesterEmail}</small></strong></div><div className="staff-detail-pair"><span>Last updated</span><strong>{new Date(ticket.updatedAt).toLocaleString()}</strong></div><TicketHistory activity={ticket.activity} /></aside></div>
  </section>
}

function TicketHistory({ activity }: { activity: Array<{ id: number; action: string; createdAt: string; actorName: string | null }> }) {
  return <div className="staff-history"><h3>Ticket history</h3>{activity.length ? activity.map((item) => <div key={item.id}><Clock3 size={12} /><span>{item.action.replaceAll('ticket.', '').replaceAll('_', ' ')}<small>{item.actorName ?? 'System'} · {new Date(item.createdAt).toLocaleString()}</small></span></div>) : <p>No staff actions recorded.</p>}</div>
}

function ActivityRows({ items }: { items: Array<{ id: number; action: string; createdAt: string; actorName: string | null; ticketId: string | null; ticketSubject: string | null }> }) {
  if (!items.length) return <div className="staff-empty">No recent staff activity.</div>
  return <div className="staff-activity-list">{items.map((item) => <div key={item.id}><span><Activity size={13} /></span><p><strong>{item.action.replaceAll('ticket.', '').replaceAll('_', ' ')}</strong><small>{item.actorName ?? 'System'}{item.ticketSubject ? ` · ${item.ticketSubject}` : ''}</small></p><time>{new Date(item.createdAt).toLocaleDateString()}</time></div>)}</div>
}

function StaffActivityPage() {
  const query = useQuery({ queryKey: ['staff', 'activity', 1], queryFn: () => getStaffActivity() })
  const staffQuery = useQuery({ queryKey: ['platform', 'staff'], queryFn: getPlatformStaff, retry: false })
  return <section><StaffHeading eyebrow="TEAM OPERATIONS" title="Staff activity" description="Recent operational changes recorded in the support workspace." />
    <div className="staff-activity-columns"><section className="staff-panel"><div className="staff-panel-title"><h2>Recent activity</h2></div>{query.isPending ? <div className="staff-loading">Loading activity…</div> : query.isError ? <StaffError error={query.error} retry={() => void query.refetch()} /> : <ActivityRows items={query.data.data} />}</section>
      <section className="staff-panel"><div className="staff-panel-title"><h2>Platform team directory</h2></div>{staffQuery.isPending ? <div className="staff-loading">Loading directory…</div> : staffQuery.isError ? <div className="staff-empty">Staff directory access requires staff-view permission.</div> : staffQuery.data.data.map((staff) => <div className="staff-directory-row" key={staff.id}><span>{staff.fullName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><p><strong>{staff.fullName}</strong><small>{staff.roles.join(', ')}</small></p><i className={staff.status} /></div>)}</section>
    </div>
  </section>
}
