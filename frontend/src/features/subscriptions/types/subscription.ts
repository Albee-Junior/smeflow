export type PlanId = 'free' | 'starter' | 'growth' | 'business'
export type BillingFrequency = 'monthly' | 'yearly'
export type SubscriptionStatus = 'Active' | 'Trial' | 'Past Due' | 'Cancelled' | 'Expired'

export interface PlanConfiguration {
  id: PlanId
  name: string
  monthlyPrice: number
  description: string
  recommended?: boolean
  limits: {
    teamMembers: number
    products: number
    monthlyTransactions: number
    reports: string[]
    locations: number
    invoices: 'basic' | 'advanced'
  }
  features: string[]
}

export interface SubscriptionState {
  planId: PlanId
  status: SubscriptionStatus
  billingFrequency: BillingFrequency
  nextBillingDate: string | null
  startedAt: string
  cancelledAt: string | null
}

export interface BillingRecord {
  id: string
  invoiceNumber: string
  description: string
  amount: number
  date: string
  status: 'Paid' | 'Pending' | 'Failed'
}

export interface UsageSnapshot {
  teamMembers: number
  products: number
  monthlyTransactions: number
  locations: number
}
