import type { LucideIcon } from 'lucide-react'

export interface NavigationItem {
  label: string
  path: string
  icon: LucideIcon
}

export interface Metric {
  label: string
  amount: number
  change: number
  comparison: string
  icon: LucideIcon
  tone: 'blue' | 'green' | 'violet' | 'amber'
}

export interface RevenuePoint {
  day: string
  revenue: number
  expenses: number
}

export interface Sale {
  id: string
  customer: string
  initials: string
  product: string
  date: string
  amount: number
  status: 'Completed' | 'Pending' | 'Refunded'
  color: string
}

export interface StockProduct {
  name: string
  category: string
  remaining: number
  capacity: number
  color: string
}

export interface BusinessActivity {
  title: string
  description: string
  time: string
  icon: LucideIcon
  tone: string
}

export type QuickAction = 'sale' | 'product' | 'expense'
