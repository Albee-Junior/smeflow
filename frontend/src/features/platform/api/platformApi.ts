import { authRequest } from '../../auth/services/authApi'

export interface PlatformOverview {
  businesses: { total: number; active: number; suspended: number; new_this_month: number }
  users: { total: number; active: number; verified: number; new_this_month: number }
  subscriptions: { active: number; trialing: number; past_due: number; estimated_mrr: string }
  support: { awaiting_attention: number }
  revenue: { estimatedMrr: string; source: string; collections: null }
}

export interface PlatformBusiness {
  id: string
  name: string
  businessType: string
  status: 'active' | 'suspended'
  createdAt: string
  ownerName?: string
  ownerEmail?: string
  planName?: string
  subscriptionStatus?: string
  memberCount: number
  productCount: number
}

export function getPlatformOverview() {
  return authRequest<{ success: boolean; data: PlatformOverview }>('/v1/platform/admin/overview')
}

export function getPlatformBusinesses(search: string, page = 1) {
  const params = new URLSearchParams({ page: String(page), pageSize: '20' })
  if (search.trim()) params.set('search', search.trim())
  return authRequest<{ success: boolean; data: PlatformBusiness[]; meta: { page: number; pageSize: number; total: number } }>(`/v1/platform/admin/businesses?${params}`)
}

export function setPlatformBusinessStatus(id: string, status: 'active' | 'suspended', reason: string) {
  return authRequest<{ success: boolean; data: PlatformBusiness }>(`/v1/platform/admin/businesses/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, reason }),
  })
}

export function getPlatformUsers(search: string) {
  const params = new URLSearchParams({ page: '1', pageSize: '30' })
  if (search.trim()) params.set('search', search.trim())
  return authRequest<{ success: boolean; data: Array<{ id: string; fullName: string; email: string; emailVerifiedAt: string | null; status: string; createdAt: string; businessMembershipCount: number }> }>(`/v1/platform/admin/users?${params}`)
}

export function getPlatformStaff() {
  return authRequest<{ success: boolean; data: Array<{ id: string; fullName: string; email: string; status: string; isPlatformOwner: boolean; joinedAt: string; roles: string[] }> }>('/v1/platform/admin/staff')
}

export function getPlatformAuditLogs(page = 1) {
  return authRequest<{ success: boolean; data: Array<{ id: number; action: string; resourceType: string; resourceId: string | null; reason: string | null; actorName: string | null; actorEmail: string | null; createdAt: string; metadata: Record<string, unknown> }>; meta: { page: number; pageSize: number } }>(`/v1/platform/admin/audit-logs?page=${page}&pageSize=30`)
}
