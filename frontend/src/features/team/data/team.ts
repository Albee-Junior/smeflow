import { emptyPermissionMatrix, permissionModules, type PermissionMatrix, type TeamInvitation, type TeamMember, type TeamRole } from '../types/team'

function permissionsFor(modules: string[], actions: string[]): PermissionMatrix {
  const permissions = emptyPermissionMatrix()
  for (const module of modules) {
    for (const action of actions) {
      if (permissionModules.includes(module as typeof permissionModules[number])) permissions[module as typeof permissionModules[number]][action as keyof PermissionMatrix[typeof permissionModules[number]]] = true
    }
  }
  return permissions
}

export const initialTeamRoles: TeamRole[] = [
  { id: 'role-owner', name: 'Owner', description: 'Full business access and ownership controls.', permissions: permissionsFor([...permissionModules], ['view', 'create', 'edit', 'delete', 'manage']), isSystem: true, protected: true },
  { id: 'role-admin', name: 'Admin', description: 'Manage day-to-day operations and team access.', permissions: permissionsFor([...permissionModules].filter((module) => module !== 'Settings'), ['view', 'create', 'edit', 'delete', 'manage']), isSystem: true, protected: false },
  { id: 'role-manager', name: 'Manager', description: 'Oversee sales, stock and customer operations.', permissions: permissionsFor(['Dashboard', 'Sales', 'Products', 'Inventory', 'Customers', 'Suppliers', 'Expenses', 'Invoices', 'Reports'], ['view', 'create', 'edit']), isSystem: true, protected: false },
  { id: 'role-cashier', name: 'Cashier', description: 'Record sales and view customer information.', permissions: permissionsFor(['Dashboard', 'Sales', 'Customers', 'Products'], ['view', 'create']), isSystem: true, protected: false },
  { id: 'role-accountant', name: 'Accountant', description: 'Review financial activity, invoices and reports.', permissions: permissionsFor(['Dashboard', 'Sales', 'Customers', 'Suppliers', 'Expenses', 'Invoices', 'Reports'], ['view', 'create', 'edit']), isSystem: true, protected: false },
  { id: 'role-inventory', name: 'Inventory Manager', description: 'Manage product records and stock movements.', permissions: permissionsFor(['Dashboard', 'Products', 'Inventory', 'Suppliers'], ['view', 'create', 'edit', 'manage']), isSystem: true, protected: false },
]

const now = Date.now()
const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString()

export const initialTeamMembers: TeamMember[] = [
  { id: 'mem-akosua-owner', name: 'Akosua Mensah', email: 'akosua@akosuas-crafts.example', roleId: 'role-owner', status: 'Active', joinedAt: daysAgo(280), lastActiveAt: daysAgo(0), avatarColor: '#3b82f6', activity: [{ id: 'act-owner-1', title: 'Updated business settings', detail: 'Business profile', date: daysAgo(0) }, { id: 'act-owner-2', title: 'Recorded a sale', detail: 'SME-2026-08142', date: daysAgo(1) }] },
  { id: 'mem-ama-ops', name: 'Ama Kusi', email: 'ama.kusi@akosuas-crafts.example', roleId: 'role-manager', status: 'Active', joinedAt: daysAgo(92), lastActiveAt: daysAgo(1), avatarColor: '#8b5cf6', activity: [{ id: 'act-ama-1', title: 'Adjusted product stock', detail: 'Stock movement', date: daysAgo(1) }, { id: 'act-ama-2', title: 'Added a customer', detail: 'Customer directory', date: daysAgo(3) }] },
  { id: 'mem-kojo-sales', name: 'Kojo Asare', email: 'kojo.asare@akosuas-crafts.example', roleId: 'role-cashier', status: 'Active', joinedAt: daysAgo(47), lastActiveAt: daysAgo(0), avatarColor: '#14b8a6', activity: [{ id: 'act-kojo-1', title: 'Completed a sale', detail: 'POS checkout', date: daysAgo(0) }] },
  { id: 'mem-efua-finance', name: 'Efua Nkrumah', email: 'efua.nkrumah@akosuas-crafts.example', roleId: 'role-accountant', status: 'Active', joinedAt: daysAgo(38), lastActiveAt: daysAgo(4), avatarColor: '#f59e0b', activity: [{ id: 'act-efua-1', title: 'Reviewed invoice collections', detail: 'Invoice report', date: daysAgo(4) }] },
  { id: 'mem-yaw-stock', name: 'Yaw Boateng', email: 'yaw.boateng@akosuas-crafts.example', roleId: 'role-inventory', status: 'Inactive', joinedAt: daysAgo(150), lastActiveAt: daysAgo(45), avatarColor: '#ec4899', activity: [{ id: 'act-yaw-1', title: 'Recorded stock received', detail: 'Inventory adjustment', date: daysAgo(45) }] },
]

export const initialTeamInvitations: TeamInvitation[] = [
  { id: 'invite-selina', name: 'Selina Owusu', email: 'selina.owusu@example.com', roleId: 'role-cashier', message: 'Welcome to the team.', invitedAt: daysAgo(2), status: 'Pending' },
]
