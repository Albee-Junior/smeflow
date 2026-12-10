import {
  ArrowDownLeft, ArrowUpRight, BadgeDollarSign, BarChart3, Boxes,
  ChartNoAxesCombined, CircleDollarSign, ClipboardList, CreditCard, FileText, LayoutDashboard,
  Package, Settings, ShoppingBag, Truck, Users, Wallet, UserCog,
} from 'lucide-react'
import type { BusinessActivity, Metric, NavigationItem, RevenuePoint, Sale, StockProduct } from '../types'

export const navigationItems: NavigationItem[] = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Sales', path: '/sales', icon: ChartNoAxesCombined },
  { label: 'Products', path: '/products', icon: Package },
  { label: 'Inventory', path: '/inventory', icon: Boxes },
  { label: 'Customers', path: '/customers', icon: Users },
  { label: 'Suppliers', path: '/suppliers', icon: Truck },
  { label: 'Expenses', path: '/expenses', icon: Wallet },
  { label: 'Invoices', path: '/invoices', icon: FileText },
  { label: 'Reports', path: '/reports', icon: BarChart3 },
  { label: 'Team', path: '/team', icon: UserCog },
  { label: 'Settings', path: '/settings', icon: Settings },
  { label: 'Pricing', path: '/pricing', icon: BadgeDollarSign },
]

export const metrics: Metric[] = [
  { label: 'Total sales', amount: 24850, change: 12.8, comparison: 'vs. last month', icon: ArrowUpRight, tone: 'blue' },
  { label: 'Total expenses', amount: 8320, change: 4.2, comparison: 'vs. last month', icon: ArrowDownLeft, tone: 'violet' },
  { label: 'Estimated profit', amount: 16530, change: 18.6, comparison: 'vs. last month', icon: BadgeDollarSign, tone: 'green' },
  { label: 'Outstanding payments', amount: 4260, change: -2.4, comparison: 'vs. last month', icon: CreditCard, tone: 'amber' },
]

export const revenueByMonth: RevenuePoint[] = [
  { day: 'May 1', revenue: 3200, expenses: 1800 },
  { day: 'May 5', revenue: 4800, expenses: 2400 },
  { day: 'May 9', revenue: 4100, expenses: 2100 },
  { day: 'May 13', revenue: 6200, expenses: 2800 },
  { day: 'May 17', revenue: 5300, expenses: 2500 },
  { day: 'May 21', revenue: 7900, expenses: 3300 },
  { day: 'May 25', revenue: 6800, expenses: 2900 },
  { day: 'May 31', revenue: 9200, expenses: 3700 },
]

export const recentSales: Sale[] = [
  { id: 'INV-2048', customer: 'Ama Serwaa', initials: 'AS', product: 'Kente Tote Bag', date: 'Today, 10:42 AM', amount: 850, status: 'Completed', color: 'coral' },
  { id: 'INV-2047', customer: 'Kwame Asante', initials: 'KA', product: 'Shea Butter (3x)', date: 'Today, 9:18 AM', amount: 420, status: 'Pending', color: 'blue' },
  { id: 'INV-2046', customer: 'Abena Owusu', initials: 'AO', product: 'African Print Dress', date: 'Yesterday', amount: 1250, status: 'Completed', color: 'purple' },
  { id: 'INV-2045', customer: 'Kofi Mensah', initials: 'KM', product: 'Handwoven Basket', date: 'Yesterday', amount: 680, status: 'Completed', color: 'green' },
  { id: 'INV-2044', customer: 'Efua Boateng', initials: 'EB', product: 'Beaded Necklace', date: 'May 29, 2025', amount: 350, status: 'Refunded', color: 'amber' },
]

export const lowStock: StockProduct[] = [
  { name: 'Kente Tote Bag', category: 'Accessories', remaining: 4, capacity: 30, color: 'coral' },
  { name: 'Shea Butter 250ml', category: 'Skincare', remaining: 7, capacity: 40, color: 'green' },
  { name: 'Beaded Necklace', category: 'Jewellery', remaining: 9, capacity: 25, color: 'purple' },
]

export const businessActivity: BusinessActivity[] = [
  { title: 'New sale recorded', description: 'Ama Serwaa · GH₵ 850.00', time: '10 min ago', icon: ShoppingBag, tone: 'blue' },
  { title: 'Payment received', description: 'Invoice INV-2042 · GH₵ 1,200.00', time: '1 hour ago', icon: CircleDollarSign, tone: 'green' },
  { title: 'Stock running low', description: 'Kente Tote Bag · 4 units left', time: '3 hours ago', icon: Package, tone: 'amber' },
  { title: 'New expense added', description: 'Packaging supplies · GH₵ 340.00', time: 'Yesterday', icon: ClipboardList, tone: 'violet' },
]

export const quickActions = [
  { label: 'Record sale', action: 'sale' as const, icon: ShoppingBag },
  { label: 'Add product', action: 'product' as const, icon: Package },
  { label: 'Add expense', action: 'expense' as const, icon: Wallet },
]
