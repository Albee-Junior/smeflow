import { useMemo, useState, type FormEvent } from 'react'
import { ArrowDownUp, Check, ChevronLeft, ChevronRight, CircleUserRound, KeyRound, MailPlus, MoreHorizontal, Pencil, Plus, Search, ShieldCheck, ShieldOff, Trash2, Users, X } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AuthApiError } from '../../auth/services/authApi'
import { cancelBusinessInvitation, createBusinessInvitation, listBusinessInvitations, resendBusinessInvitation } from '../api/teamApi'
import type { PermissionAction, PermissionMatrix, TeamInvitation, TeamMember, TeamRole } from '../types/team'
import { emptyPermissionMatrix, permissionActions, permissionModules } from '../types/team'

interface TeamPageProps {
  members: TeamMember[]
  onMembersChange: (members: TeamMember[] | ((current: TeamMember[]) => TeamMember[])) => void
  roles: TeamRole[]
  onRolesChange: (roles: TeamRole[] | ((current: TeamRole[]) => TeamRole[])) => void
  onNotice: (message: string) => void
}

const pageSize = 8
type TeamTab = 'Members' | 'Roles & permissions'

export function TeamPage({ members, onMembersChange, roles, onRolesChange, onNotice }: TeamPageProps) {
  const [tab, setTab] = useState<TeamTab>('Members')
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('All roles')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [sort, setSort] = useState<'name' | 'joined'>('name')
  const [ascending, setAscending] = useState(true)
  const [page, setPage] = useState(1)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [roleEditor, setRoleEditor] = useState<TeamRole | 'new' | null>(null)
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null)
  const [pendingAction, setPendingAction] = useState<{ member: TeamMember; kind: 'deactivate' | 'activate' | 'role'; roleId?: string } | null>(null)

  const queryClient = useQueryClient()
  const invitationsQuery = useQuery({ queryKey: ['business', 'team', 'invitations'], queryFn: listBusinessInvitations })
  const invitations: TeamInvitation[] = (invitationsQuery.data?.data ?? []).filter((item) => !item.cancelled).map((item) => ({
    id: item.id,
    name: '',
    email: item.email,
    roleId: roles.find((role) => role.name === item.role)?.id ?? '',
    message: '',
    invitedAt: item.createdAt,
    status: item.expired || item.deliveryStatus === 'failed' ? 'Expired' : 'Pending',
  }))
  const createInvitation = useMutation({ mutationFn: createBusinessInvitation, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['business', 'team', 'invitations'] }) })
  const resendInvitation = useMutation({ mutationFn: resendBusinessInvitation, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['business', 'team', 'invitations'] }) })
  const cancelInvitation = useMutation({ mutationFn: cancelBusinessInvitation, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['business', 'team', 'invitations'] }) })
  const pendingInvitations = invitations.filter((invite) => invite.status === 'Pending')
  const activeCount = members.filter((member) => member.status === 'Active').length
  const inactiveCount = members.filter((member) => member.status === 'Inactive').length
  const visible = useMemo(() => members.filter((member) => {
    const text = `${member.name} ${member.email}`.toLocaleLowerCase()
    const roleName = roles.find((role) => role.id === member.roleId)?.name
    return (!query || text.includes(query.toLocaleLowerCase()))
      && (roleFilter === 'All roles' || roleName === roleFilter)
      && (statusFilter === 'All statuses' || member.status === statusFilter)
  }).sort((a, b) => {
    const comparison = sort === 'name' ? a.name.localeCompare(b.name) : a.joinedAt.localeCompare(b.joinedAt)
    return ascending ? comparison : -comparison
  }), [members, roles, query, roleFilter, statusFilter, sort, ascending])
  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pagedMembers = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  async function invite(values: { name: string; email: string; roleId: string; message: string }) {
    const duplicate = invitations.filter((item) => item.status === 'Pending').some((item) => item.email.toLocaleLowerCase() === values.email.toLocaleLowerCase())
    if (duplicate) {
      throw new Error('A team member or pending invitation already uses this email.')
    }
    const role = roles.find((candidate) => candidate.id === values.roleId)
    if (!role) throw new Error('Choose a valid team role.')
    await createInvitation.mutateAsync({ email: values.email, role: role.name })
    onNotice(`Invitation email sent to ${values.email}.`)
    setInviteOpen(false)
    return true
  }

  async function resend(invitation: TeamInvitation) {
    try {
      await resendInvitation.mutateAsync(invitation.id)
      onNotice(`Invitation email resent to ${invitation.email}.`)
    } catch (error) {
      onNotice(error instanceof AuthApiError ? error.message : error instanceof Error ? error.message : 'Invitation could not be resent.')
    }
  }

  async function cancelInvite(invitation: TeamInvitation) {
    try {
      await cancelInvitation.mutateAsync(invitation.id)
      onNotice(`Invitation for ${invitation.email} cancelled.`)
    } catch (error) {
      onNotice(error instanceof AuthApiError ? error.message : error instanceof Error ? error.message : 'Invitation could not be cancelled.')
    }
  }

  function updateMemberRole(member: TeamMember, roleId: string) {
    if (member.roleId === roleId) return
    setPendingAction({ member, kind: 'role', roleId })
  }

  function confirmMemberAction() {
    if (!pendingAction) return
    const { member, kind, roleId } = pendingAction
    if (kind === 'role' && roleId) {
      onMembersChange((current) => current.map((item) => item.id === member.id ? { ...item, roleId } : item))
      onNotice(`${member.name}’s role updated.`)
    } else {
      const status = kind === 'activate' ? 'Active' : 'Inactive'
      onMembersChange((current) => current.map((item) => item.id === member.id ? { ...item, status } : item))
      onNotice(`${member.name} is now ${status.toLowerCase()}.`)
    }
    setPendingAction(null)
    setSelectedMember(null)
  }

  function saveRole(role: TeamRole) {
    if (role.name === 'Owner') {
      onNotice('The protected Owner role cannot be edited or removed.')
      return false
    }
    const duplicate = roles.some((item) => item.id !== role.id && item.name.toLowerCase() === role.name.trim().toLowerCase())
    if (!role.name.trim() || duplicate) return false
    if (roleEditor === 'new') onRolesChange((current) => [...current, { ...role, id: crypto.randomUUID(), name: role.name.trim(), isSystem: false, protected: false }])
    else onRolesChange((current) => current.map((item) => item.id === role.id ? { ...role, name: role.name.trim() } : item))
    onNotice(`Role ${role.name} saved.`)
    setRoleEditor(null)
    return true
  }

  function removeRole(role: TeamRole) {
    if (role.protected || members.some((member) => member.roleId === role.id)) {
      onNotice(role.protected ? 'Owner access is protected.' : 'Reassign members before removing this role.')
      return
    }
    onRolesChange((current) => current.filter((item) => item.id !== role.id))
    onNotice(`${role.name} role removed.`)
  }

  function changeSort(next: 'name' | 'joined') {
    if (sort === next) setAscending((current) => !current)
    else { setSort(next); setAscending(true) }
    setPage(1)
  }

  return <section className="business-module-page team-page">
    <div className="page-heading module-heading"><div><p className="eyebrow">BUSINESS MANAGEMENT</p><h1>Team Management</h1><p className="page-subtitle">Invite your team, assign responsibilities and review access.</p></div><button className="button button-primary" onClick={() => setInviteOpen(true)}><MailPlus size={16} /> Invite member</button></div>
    <div className="module-metric-grid">
      <TeamMetric label="Total members" value={String(members.length)} detail="Registered team accounts" icon={Users} />
      <TeamMetric label="Active members" value={String(activeCount)} detail="Can access the workspace" icon={Check} />
      <TeamMetric label="Pending invitations" value={String(pendingInvitations.length)} detail="Awaiting acceptance" icon={MailPlus} />
      <TeamMetric label="Inactive members" value={String(inactiveCount)} detail="Access currently disabled" icon={ShieldOff} />
    </div>
    <section className="panel team-workspace">
      <div className="team-tabs" role="tablist" aria-label="Team management sections">{(['Members', 'Roles & permissions'] as const).map((item) => <button key={item} role="tab" aria-selected={tab === item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>{item}{item === 'Members' && <span>{members.length}</span>}{item === 'Roles & permissions' && <span>{roles.length}</span>}</button>)}</div>
      {tab === 'Members' && <>
        <div className="module-list-heading"><div><h2>Team directory <span className="product-count">{visible.length}</span></h2><p>Member access and recent activity.</p></div></div>
        <div className="module-toolbar"><label className="product-search"><Search size={16} /><input value={query} onChange={(event) => { setQuery(event.currentTarget.value); setPage(1) }} placeholder="Search name or email..." aria-label="Search team members" /></label><div className="module-filter-row"><select className="filter-select" aria-label="Filter by role" value={roleFilter} onChange={(event) => { setRoleFilter(event.currentTarget.value); setPage(1) }}><option>All roles</option>{roles.map((role) => <option key={role.id}>{role.name}</option>)}</select><select className="filter-select" aria-label="Filter by status" value={statusFilter} onChange={(event) => { setStatusFilter(event.currentTarget.value); setPage(1) }}><option>All statuses</option><option>Active</option><option>Inactive</option></select></div></div>
        <div className="relationship-table-scroll"><table className="relationship-table module-table team-table"><thead><tr><th><button className="table-sort-button" onClick={() => changeSort('name')}>Member <ArrowDownUp size={12} /></button></th><th>Email</th><th>Role</th><th><button className="table-sort-button" onClick={() => changeSort('joined')}>Date joined <ArrowDownUp size={12} /></button></th><th>Last active</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {pagedMembers.map((member) => {
            const role = roles.find((item) => item.id === member.roleId)
            return <tr key={member.id}><td><button className="team-person-cell" onClick={() => setSelectedMember(member)}><span className="team-avatar" style={{ backgroundColor: member.avatarColor }}>{initials(member.name)}</span><strong>{member.name}</strong></button></td><td>{member.email}</td><td><span className="team-role-chip">{role?.name ?? 'Unknown role'}</span></td><td>{formatDate(member.joinedAt)}</td><td>{member.lastActiveAt ? timeAgo(member.lastActiveAt) : 'Never'}</td><td><span className={`relationship-status-badge ${member.status === 'Active' ? 'active' : 'archived'}`}>{member.status}</span></td><td><button className="row-action" aria-label={`View ${member.name}`} onClick={() => setSelectedMember(member)}><MoreHorizontal size={15} /></button></td></tr>
          })}
        </tbody></table>{!visible.length && <div className="module-empty"><span><Users size={18} /></span><strong>No team members match these filters.</strong></div>}</div>
        {visible.length > pageSize && <div className="module-pagination"><span>Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, visible.length)} of {visible.length}</span><button aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={16} /></button><strong>{currentPage} / {totalPages}</strong><button aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight size={16} /></button></div>}
        <div className="team-invitations"><div className="team-subsection-heading"><div><h3>Invitations <span>{pendingInvitations.length}</span></h3><p>Invitation delivery and acceptance are managed through your SMEFlow account.</p></div><button className="button button-secondary" onClick={() => setInviteOpen(true)}><Plus size={14} /> Invite</button></div>
          {invitationsQuery.isPending ? <div className="team-invitation-empty">Loading invitations…</div> : invitationsQuery.isError ? <div className="team-invitation-empty"><span role="alert">{invitationsQuery.error instanceof Error ? invitationsQuery.error.message : 'Invitations could not be loaded.'}</span><button className="button button-secondary" onClick={() => void invitationsQuery.refetch()}>Retry</button></div> : invitations.length ? <div className="team-invitation-list">{invitations.map((invitation) => <InvitationRow key={invitation.id} invitation={invitation} role={roles.find((role) => role.id === invitation.roleId)} onResend={() => void resend(invitation)} onCancel={() => void cancelInvite(invitation)} />)}</div> : <div className="team-invitation-empty">No pending invitations.</div>}
        </div>
      </>}
      {tab === 'Roles & permissions' && <div className="team-role-section">
        <div className="module-list-heading"><div><h2>Roles &amp; permissions</h2><p>Set module access for each team role. Enforcement is demonstration-only.</p></div><button className="button button-primary" onClick={() => setRoleEditor('new')}><Plus size={15} /> Create role</button></div>
        <div className="team-role-cards">{roles.map((role) => <article className="team-role-card" key={role.id}><div className="team-role-card-heading"><span className="team-role-icon"><ShieldCheck size={17} /></span><div><h3>{role.name}{role.protected && <span className="protected-role-label">Protected</span>}</h3><p>{role.description}</p></div><div className="team-role-actions"><button className="row-action" aria-label={`Edit ${role.name} role`} disabled={role.protected} onClick={() => setRoleEditor(role)}><Pencil size={14} /></button><button className="row-action danger-action" aria-label={`Remove ${role.name} role`} disabled={role.protected} onClick={() => removeRole(role)}><Trash2 size={14} /></button></div></div><div className="team-role-permission-summary">{permissionModules.filter((module) => role.permissions[module].view).slice(0, 5).map((module) => <span key={module}>{module}</span>)}{permissionModules.filter((module) => role.permissions[module].view).length > 5 && <small>+{permissionModules.filter((module) => role.permissions[module].view).length - 5} modules</small>}</div><div className="team-role-member-count">{members.filter((member) => member.roleId === role.id).length} members assigned</div></article>)}</div>
        <div className="permission-matrix-wrap"><h3>Permission matrix</h3><div className="relationship-table-scroll"><table className="relationship-table permission-matrix"><thead><tr><th>Module</th>{roles.map((role) => <th key={role.id}>{role.name}</th>)}</tr></thead><tbody>{permissionModules.map((module) => <tr key={module}><td><strong>{module}</strong></td>{roles.map((role) => <td key={role.id}><span className={role.permissions[module].view ? 'permission-yes' : 'permission-no'}>{role.permissions[module].view ? 'View' : '—'}</span><small>{role.permissions[module].manage ? 'Manage' : role.permissions[module].edit ? 'Edit' : role.permissions[module].create ? 'Create' : ''}</small></td>)}</tr>)}</tbody></table></div></div>
      </div>}
      <p className="team-security-note"><KeyRound size={14} /> Invitation emails and server-side API permissions are enforced by SMEFlow.</p>
    </section>
    {inviteOpen && <InviteModal roles={roles} invitations={invitations} busy={createInvitation.isPending} onClose={() => setInviteOpen(false)} onSave={invite} />}
    {roleEditor && <RoleEditorModal role={roleEditor === 'new' ? null : roleEditor} onClose={() => setRoleEditor(null)} onSave={saveRole} />}
    {selectedMember && <MemberDetailsModal member={selectedMember} roles={roles} onClose={() => setSelectedMember(null)} onRoleChange={(roleId) => updateMemberRole(selectedMember, roleId)} onStatusChange={(kind) => setPendingAction({ member: selectedMember, kind })} />}
    {pendingAction && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingAction(null) }}><section className="modal-shell compact-modal" role="dialog" aria-modal="true" aria-labelledby="team-action-title"><h2 id="team-action-title">{pendingAction.kind === 'role' ? 'Change member role?' : `${pendingAction.kind === 'activate' ? 'Activate' : 'Deactivate'} member?`}</h2><p className="modal-description">{pendingAction.kind === 'role' ? `Change ${pendingAction.member.name} to ${roles.find((role) => role.id === pendingAction.roleId)?.name}?` : `${pendingAction.member.name}’s account access will be ${pendingAction.kind === 'activate' ? 'restored' : 'disabled'}.`}</p><div className="modal-actions"><button className="button button-secondary" onClick={() => setPendingAction(null)}>Cancel</button><button className="button button-primary" onClick={confirmMemberAction}>Confirm</button></div></section></div>}
  </section>
}

function InviteModal({ roles, invitations, busy: saving, onClose, onSave }: { roles: TeamRole[]; invitations: TeamInvitation[]; busy: boolean; onClose: () => void; onSave: (values: { name: string; email: string; roleId: string; message: string }) => Promise<boolean> }) {
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const email = String(data.get('email') ?? '').trim()
    const roleId = String(data.get('roleId') ?? '')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !roles.some((role) => role.id === roleId)) {
      setError('Enter a valid email address and choose a role.')
      return
    }
    if (invitations.filter((invite) => invite.status === 'Pending').some((invite) => invite.email.toLowerCase() === email.toLowerCase())) {
      setError('A team member or pending invitation already uses this email.')
      return
    }
    setError('')
    try {
      await onSave({ name: '', email, roleId, message: '' })
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Invitation could not be sent.')
    }
  }
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal-shell module-modal" role="dialog" aria-modal="true" aria-labelledby="invite-title"><div className="modal-heading"><span className="modal-icon"><MailPlus size={18} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div><h2 id="invite-title">Invite team member</h2><p className="modal-description">An invitation email will be sent to the address you provide.</p><form className="relationship-form" onSubmit={submit}><label>Email address <span className="required-mark">*</span><input name="email" type="email" maxLength={254} required placeholder="name@business.com" /></label><label>Assigned role <span className="required-mark">*</span><select name="roleId" defaultValue={roles.find((role) => role.name === 'Cashier')?.id ?? roles[0]?.id}>{roles.filter((role) => !role.protected).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>{error && <p className="field-error relationship-full" role="alert">{error}</p>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button disabled={saving} className="button button-primary">{saving ? 'Sending…' : 'Send invitation'}</button></div></form></section></div>
}

function RoleEditorModal({ role, onClose, onSave }: { role: TeamRole | null; onClose: () => void; onSave: (role: TeamRole) => boolean }) {
  const [name, setName] = useState(role?.name === 'Custom' ? '' : role?.name ?? '')
  const [description, setDescription] = useState(role?.description ?? '')
  const [permissions, setPermissions] = useState<PermissionMatrix>(() => role ? structuredClone(role.permissions) : emptyPermissionMatrix())
  const [error, setError] = useState('')
  function toggle(module: typeof permissionModules[number], action: PermissionAction) {
    setPermissions((current) => ({ ...current, [module]: { ...current[module], [action]: !current[module][action] } }))
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validName = name.trim()
    if (!validName || validName === 'Owner') {
      setError('Enter a role name other than Owner.')
      return
    }
    const result = onSave({ id: role?.id ?? '', name: validName, description: description.trim(), permissions, isSystem: role?.isSystem ?? false, protected: false })
    if (!result) setError('This role name is already in use.')
  }
  return <div className="modal-backdrop permission-modal-backdrop"><section className="modal-shell role-editor-shell" role="dialog" aria-modal="true" aria-labelledby="role-editor-title"><div className="modal-heading"><span className="modal-icon"><ShieldCheck size={18} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div><h2 id="role-editor-title">{role ? 'Edit role' : 'Create custom role'}</h2><p className="modal-description">Choose module permissions. Owner access remains protected.</p><form onSubmit={submit}><div className="relationship-form role-meta-form"><label>Role name<input value={name} onChange={(event) => setName(event.currentTarget.value)} maxLength={60} required placeholder="e.g. Sales Lead" /></label><label>Description<input value={description} onChange={(event) => setDescription(event.currentTarget.value)} maxLength={160} placeholder="What can this role do?" /></label></div><div className="role-permission-editor"><div className="role-permission-heading"><strong>Module permissions</strong><small>Toggle access per module</small></div><table><thead><tr><th>Module</th>{permissionActions.map((action) => <th key={action}>{action}</th>)}</tr></thead><tbody>{permissionModules.map((module) => <tr key={module}><td>{module}</td>{permissionActions.map((action) => <td key={action}><input type="checkbox" aria-label={`${module} ${action}`} checked={permissions[module][action]} onChange={() => toggle(module, action)} /></td>)}</tr>)}</tbody></table></div>{error && <p className="field-error">{error}</p>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary">Save role</button></div></form></section></div>
}

function MemberDetailsModal({ member, roles, onClose, onRoleChange, onStatusChange }: { member: TeamMember; roles: TeamRole[]; onClose: () => void; onRoleChange: (roleId: string) => void; onStatusChange: (kind: 'activate' | 'deactivate') => void }) {
  const role = roles.find((item) => item.id === member.roleId)
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal-shell module-modal member-detail-modal" role="dialog" aria-modal="true" aria-labelledby="member-detail-title"><div className="modal-heading"><span className="modal-icon"><CircleUserRound size={18} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div><div className="member-detail-identity"><span className="team-avatar large" style={{ backgroundColor: member.avatarColor }}>{initials(member.name)}</span><div><h2 id="member-detail-title">{member.name}</h2><p>{member.email}</p><span className={`relationship-status-badge ${member.status === 'Active' ? 'active' : 'archived'}`}>{member.status}</span></div></div><div className="module-detail-grid"><div className="module-detail-cell"><small>Date joined</small><strong>{formatDate(member.joinedAt)}</strong></div><div className="module-detail-cell"><small>Last active</small><strong>{member.lastActiveAt ? timeAgo(member.lastActiveAt) : 'Never'}</strong></div><label className="module-detail-cell">Assigned role<select value={member.roleId} onChange={(event) => onRoleChange(event.currentTarget.value)}>{roles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><div className="module-detail-cell"><small>Permission summary</small><strong>{role ? `${permissionModules.filter((module) => role.permissions[module].view).length} modules · ${permissionActions.filter((action) => permissionModules.some((module) => role.permissions[module][action])).length} permission types` : 'No role assigned'}</strong></div></div><h3 className="module-subheading">Recent activity</h3>{member.activity.length ? <div className="module-history-list">{member.activity.map((activity) => <div key={activity.id}><span>{activity.title}<small>{activity.detail} · {formatDate(activity.date)}</small></span></div>)}</div> : <div className="team-invitation-empty">No recent activity.</div>}<div className="member-detail-actions">{member.status === 'Active' ? <button className="button button-danger" onClick={() => onStatusChange('deactivate')}><ShieldOff size={14} /> Deactivate member</button> : <button className="button button-primary" onClick={() => onStatusChange('activate')}><Check size={14} /> Activate member</button>}<button className="button button-secondary" onClick={onClose}>Done</button></div></section></div>
}

function InvitationRow({ invitation, role, onResend, onCancel }: { invitation: TeamInvitation; role?: TeamRole; onResend: () => void; onCancel: () => void }) {
  return <div className="team-invitation-row"><span className="team-invitation-avatar"><MailPlus size={15} /></span><div><strong>{invitation.name || invitation.email}</strong><small>{invitation.email} · {role?.name ?? 'Role removed'} · Invited {timeAgo(invitation.invitedAt)}</small></div><span className="relationship-status-badge partial">Pending</span><button className="row-action" title="Resend invitation" aria-label={`Resend invitation to ${invitation.email}`} onClick={onResend}><MailPlus size={14} /></button><button className="row-action danger-action" title="Cancel invitation" aria-label={`Cancel invitation to ${invitation.email}`} onClick={onCancel}><X size={14} /></button></div>
}

function TeamMetric({ label, value, detail, icon: Icon }: { label: string; value: string; detail: string; icon: typeof Users }) {
  return <article className="metric-card module-metric-card"><span className="module-metric-icon"><Icon size={17} /></span><small>{label}</small><strong>{value}</strong><span>{detail}</span></article>
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toLocaleUpperCase() ?? '').join('')
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium' }).format(new Date(value))
}

function timeAgo(value: string) {
  const days = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000))
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 30) return `${days} days ago`
  return formatDate(value)
}
