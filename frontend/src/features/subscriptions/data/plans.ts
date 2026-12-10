import type { BillingRecord, PlanConfiguration, PlanId, SubscriptionState, UsageSnapshot } from '../types/subscription'

export const yearlyDiscountPercent = 20

export const planConfigurations: PlanConfiguration[] = [
  { id: 'free', name: 'Free', monthlyPrice: 0, description: 'The essentials to start managing your business.', limits: { teamMembers: 2, products: 50, monthlyTransactions: 100, reports: ['Overview'], locations: 1, invoices: 'basic' }, features: ['Sales & POS', 'Product and inventory tracking', 'Customer and supplier directory', 'Basic invoices', 'Overview reports', '2 team members'] },
  { id: 'starter', name: 'Starter', monthlyPrice: 49, description: 'More room for a growing shop and small team.', limits: { teamMembers: 5, products: 500, monthlyTransactions: 1000, reports: ['Overview', 'Sales', 'Expenses'], locations: 1, invoices: 'basic' }, features: ['Everything in Free', 'Up to 5 team members', 'Up to 500 products', '1,000 transactions / month', 'Sales and expense reports', 'CSV exports'] },
  { id: 'growth', name: 'Growth', monthlyPrice: 99, description: 'Advanced insights and more capacity for busy teams.', recommended: true, limits: { teamMembers: 15, products: 2500, monthlyTransactions: 5000, reports: ['Overview', 'Sales', 'Expenses', 'Profit', 'Inventory', 'Collections'], locations: 3, invoices: 'advanced' }, features: ['Everything in Starter', 'Up to 15 team members', 'Up to 2,500 products', '5,000 transactions / month', 'Advanced reports and analytics', 'Advanced invoice features', 'Up to 3 locations'] },
  { id: 'business', name: 'Business', monthlyPrice: 199, description: 'Higher limits and the full toolkit for established teams.', limits: { teamMembers: 50, products: 10000, monthlyTransactions: 25000, reports: ['Overview', 'Sales', 'Expenses', 'Profit', 'Inventory', 'Collections', 'Custom'], locations: 10, invoices: 'advanced' }, features: ['Everything in Growth', 'Up to 50 team members', 'Up to 10,000 products', '25,000 transactions / month', 'Custom report access', 'Up to 10 locations', 'Priority support'] },
]

export const initialSubscription: SubscriptionState = {
  planId: 'free',
  status: 'Active',
  billingFrequency: 'monthly',
  nextBillingDate: null,
  startedAt: new Date().toISOString(),
  cancelledAt: null,
}

const today = new Date()
const daysAgo = (days: number) => new Date(today.getTime() - days * 86_400_000).toISOString().slice(0, 10)

export const initialBillingHistory: BillingRecord[] = [
  { id: 'bill-free-001', invoiceNumber: 'SME-BILL-2026-001', description: 'Free plan · December 2026', amount: 0, date: daysAgo(4), status: 'Paid' },
  { id: 'bill-free-002', invoiceNumber: 'SME-BILL-2026-002', description: 'Free plan · November 2026', amount: 0, date: daysAgo(34), status: 'Paid' },
  { id: 'bill-free-003', invoiceNumber: 'SME-BILL-2026-003', description: 'Free plan · October 2026', amount: 0, date: daysAgo(65), status: 'Paid' },
]

export const planById = (id: PlanId) => planConfigurations.find((plan) => plan.id === id) ?? planConfigurations[0]

export function planPrice(plan: PlanConfiguration, yearly: boolean) {
  return yearly ? Math.round(plan.monthlyPrice * 12 * (1 - yearlyDiscountPercent / 100) * 100) / 100 : plan.monthlyPrice
}

export function canAccessReport(planId: PlanId, reportName: string) {
  return planById(planId).limits.reports.some((report) => report.toLowerCase() === reportName.toLowerCase() || report === 'Custom')
}

export function getPlanLimit(planId: PlanId, feature: keyof PlanConfiguration['limits']) {
  return planById(planId).limits[feature]
}

export function getUsageLimitReached(planId: PlanId, usage: UsageSnapshot) {
  const limits = planById(planId).limits
  return {
    teamMembers: usage.teamMembers >= limits.teamMembers,
    products: usage.products >= limits.products,
    monthlyTransactions: usage.monthlyTransactions >= limits.monthlyTransactions,
    locations: usage.locations >= limits.locations,
  }
}
