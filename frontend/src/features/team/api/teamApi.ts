import { authRequest } from '../../auth/services/authApi'

export interface BusinessInvitationRecord {
  id: string
  email: string
  role: string
  expiresAt: string
  deliveryStatus: 'pending' | 'sent' | 'failed'
  expired: boolean
  cancelled: boolean
  createdAt: string
}

export function listBusinessInvitations() {
  return authRequest<{ success: boolean; data: BusinessInvitationRecord[] }>('/v1/team/invitations')
}

export function createBusinessInvitation(input: { email: string; role: string }) {
  return authRequest<{ success: boolean; data: { id: string; email: string; role: string; deliveryStatus: 'sent' } }>('/v1/team/invitations', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function resendBusinessInvitation(id: string) {
  return authRequest<{ success: boolean; data: { id: string; email: string; role: string; deliveryStatus: 'sent' } }>(`/v1/team/invitations/${id}/resend`, {
    method: 'POST',
  })
}

export function cancelBusinessInvitation(id: string) {
  return authRequest<{ success: boolean; data: { id: string } }>(`/v1/team/invitations/${id}`, {
    method: 'DELETE',
  })
}

export function acceptBusinessInvitation(token: string) {
  return authRequest<{ success: boolean; data: { business: { id: string; name: string }; role: string } }>('/auth/business-invitations/accept', {
    method: 'POST',
    body: JSON.stringify({ token }),
  })
}
