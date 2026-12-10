import { authRequest } from '../../auth/services/authApi'

export type TicketStatus = 'Open' | 'In Progress' | 'Waiting for User' | 'Escalated' | 'Resolved' | 'Closed'

export interface StaffTicket {
  id: string
  businessId: string
  businessName: string
  requesterId: string | null
  requesterName: string | null
  requesterEmail: string | null
  subject: string
  category: string
  priority: 'Low' | 'Normal' | 'High' | 'Urgent'
  status: TicketStatus
  assignedStaffUserId: string | null
  assignedStaffName: string | null
  createdAt: string
  updatedAt: string
  description?: string | null
}

export interface StaffMessage {
  id: string
  userId: string | null
  authorName: string | null
  message: string
  internalNote: boolean
  createdAt: string
}

export interface StaffActivity {
  id: number
  action: string
  details: Record<string, unknown>
  createdAt: string
  actorName: string | null
  ticketId: string | null
  ticketSubject: string | null
}

export function getStaffOverview() {
  return authRequest<{ success: boolean; data: { workload: Record<string, number>; activity: StaffActivity[] } }>('/v1/staff/overview')
}

export function getStaffTickets(search = '', status = '') {
  const params = new URLSearchParams({ page: '1', pageSize: '50' })
  if (search.trim()) params.set('search', search.trim())
  if (status) params.set('status', status)
  return authRequest<{ success: boolean; data: StaffTicket[]; meta: { page: number; pageSize: number } }>(`/v1/staff/tickets?${params}`)
}

export function getStaffTicket(id: string) {
  return authRequest<{ success: boolean; data: StaffTicket & { messages: StaffMessage[]; activity: Array<{ id: number; action: string; details: Record<string, unknown>; createdAt: string; actorName: string | null }> } }>(`/v1/staff/tickets/${id}`)
}

export function updateStaffTicketStatus(id: string, status: TicketStatus) {
  return authRequest<{ success: boolean; data: { id: string; status: TicketStatus } }>(`/v1/staff/tickets/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

export function assignStaffTicket(id: string, assignedStaffUserId: string | null) {
  return authRequest<{ success: boolean; data: { id: string; assignedStaffUserId: string | null } }>(`/v1/staff/tickets/${id}/assignment`, {
    method: 'PATCH',
    body: JSON.stringify({ assignedStaffUserId }),
  })
}

export function sendStaffTicketMessage(id: string, message: string, internalNote: boolean) {
  return authRequest<{ success: boolean; data: StaffMessage }>(`/v1/staff/tickets/${id}/messages`, {
    method: 'POST',
    body: JSON.stringify({ message, internalNote }),
  })
}

export function getStaffActivity(page = 1) {
  return authRequest<{ success: boolean; data: StaffActivity[]; meta: { page: number; pageSize: number } }>(`/v1/staff/activity?page=${page}&pageSize=50`)
}
