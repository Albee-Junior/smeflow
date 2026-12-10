export const permissionModules = [
  'Dashboard',
  'Sales',
  'Products',
  'Inventory',
  'Customers',
  'Suppliers',
  'Expenses',
  'Invoices',
  'Reports',
  'Team',
  'Settings',
] as const

export const permissionActions = ['view', 'create', 'edit', 'delete', 'manage'] as const

export type PermissionModule = typeof permissionModules[number]
export type PermissionAction = typeof permissionActions[number]
export type PermissionMatrix = Record<PermissionModule, Record<PermissionAction, boolean>>
export type DefaultRole = 'Owner' | 'Admin' | 'Manager' | 'Cashier' | 'Accountant' | 'Inventory Manager'
export type TeamRoleName = DefaultRole | 'Custom' | string
export type TeamMemberStatus = 'Active' | 'Inactive' | 'Pending'

export interface TeamRole {
  id: string
  name: TeamRoleName
  description: string
  permissions: PermissionMatrix
  isSystem: boolean
  protected: boolean
}

export interface TeamMember {
  id: string
  name: string
  email: string
  roleId: string
  status: TeamMemberStatus
  joinedAt: string
  lastActiveAt: string | null
  avatarColor: string
  activity: TeamActivity[]
}

export interface TeamInvitation {
  id: string
  name: string
  email: string
  roleId: string
  message: string
  invitedAt: string
  status: 'Pending' | 'Expired'
}

export interface TeamActivity {
  id: string
  title: string
  detail: string
  date: string
}

export function emptyPermissionMatrix(): PermissionMatrix {
  return Object.fromEntries(permissionModules.map((module) => [module, Object.fromEntries(permissionActions.map((action) => [action, false]))])) as PermissionMatrix
}
