import type { Expense } from '../types/expense'

const now = Date.now()
const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString()

export const defaultExpenseCategories = [
  'Rent',
  'Utilities',
  'Transportation',
  'Salaries',
  'Marketing',
  'Internet & Communication',
  'Equipment',
  'Maintenance',
  'Supplies',
  'Other',
]

export const initialExpenses: Expense[] = [
  { id: 'exp-001', title: 'Studio rent', description: 'December workshop and storefront rent', category: 'Rent', amount: 2400, paymentMethod: 'Bank Transfer', paymentStatus: 'Paid', expenseDate: daysAgo(2), referenceNumber: 'RENT-DEC-26', supplierId: null, attachmentName: '', createdAt: daysAgo(2), archived: false, payments: [{ id: 'expp-001', amount: 2400, method: 'Bank Transfer', reference: 'RENT-DEC-26', date: daysAgo(2) }] },
  { id: 'exp-002', title: 'Packaging materials', description: 'Boxes, tissue and branded bags', category: 'Supplies', amount: 860, paymentMethod: 'Mobile Money', paymentStatus: 'Paid', expenseDate: daysAgo(4), referenceNumber: 'SUP-882', supplierId: 'sup-bolgatanga-weavers', attachmentName: '', createdAt: daysAgo(4), archived: false, payments: [{ id: 'expp-002', amount: 860, method: 'Mobile Money', reference: 'SUP-882', date: daysAgo(4) }] },
  { id: 'exp-003', title: 'Electricity bill', description: 'Workshop electricity for the month', category: 'Utilities', amount: 540, paymentMethod: 'Cash', paymentStatus: 'Unpaid', expenseDate: daysAgo(1), referenceNumber: 'ECG-DEC-804', supplierId: null, attachmentName: '', createdAt: daysAgo(1), archived: false, payments: [] },
  { id: 'exp-004', title: 'Social media campaign', description: 'Holiday market promotion', category: 'Marketing', amount: 1250, paymentMethod: 'Bank Transfer', paymentStatus: 'Paid', expenseDate: daysAgo(9), referenceNumber: 'MKT-DEC-14', supplierId: null, attachmentName: '', createdAt: daysAgo(9), archived: false, payments: [{ id: 'expp-004', amount: 1250, method: 'Bank Transfer', reference: 'MKT-DEC-14', date: daysAgo(9) }] },
  { id: 'exp-005', title: 'Delivery fuel', description: 'Local product deliveries', category: 'Transportation', amount: 320, paymentMethod: 'Cash', paymentStatus: 'Paid', expenseDate: daysAgo(16), referenceNumber: '', supplierId: null, attachmentName: '', createdAt: daysAgo(16), archived: false, payments: [{ id: 'expp-005', amount: 320, method: 'Cash', reference: '', date: daysAgo(16) }] },
  { id: 'exp-006', title: 'Workshop internet', description: 'Monthly fibre subscription', category: 'Internet & Communication', amount: 280, paymentMethod: 'Mobile Money', paymentStatus: 'Paid', expenseDate: daysAgo(31), referenceNumber: '', supplierId: null, attachmentName: '', createdAt: daysAgo(31), archived: true, payments: [{ id: 'expp-006', amount: 280, method: 'Mobile Money', reference: '', date: daysAgo(31) }] },
]
