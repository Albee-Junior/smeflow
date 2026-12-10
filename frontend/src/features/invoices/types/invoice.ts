import type { PaymentMethod } from '../../../types/sales'

export type InvoiceStatus = 'Draft' | 'Sent' | 'Partially Paid' | 'Paid' | 'Overdue' | 'Cancelled'
export type InvoiceDiscountType = 'fixed' | 'percentage'

export interface InvoiceItem {
  id: string
  productId: string | null
  description: string
  quantity: number
  unitPrice: number
}

export interface InvoicePayment {
  id: string
  amount: number
  method: PaymentMethod
  reference: string
  date: string
}

export interface Invoice {
  id: string
  number: string
  customerId: string
  customerName: string
  customerEmail: string
  customerPhone: string
  issueDate: string
  dueDate: string
  paymentTerms: string
  referenceNumber: string
  items: InvoiceItem[]
  subtotal: number
  discountType: InvoiceDiscountType | null
  discountValue: number
  discountAmount: number
  taxAmount: number
  taxLabel: string
  total: number
  amountPaid: number
  status: InvoiceStatus
  payments: InvoicePayment[]
  notes: string
  paymentInstructions: string
  terms: string
  createdAt: string
}

export interface InvoiceFormValues {
  customerId: string
  issueDate: string
  dueDate: string
  paymentTerms: string
  referenceNumber: string
  items: InvoiceItem[]
  discountType: InvoiceDiscountType | null
  discountValue: number
  taxAmount: number
  taxLabel: string
  amountPaid: number
  status: 'Draft' | 'Sent'
  notes: string
  paymentInstructions: string
  terms: string
}

export function getInvoiceStatus(invoice: Pick<Invoice, 'status' | 'amountPaid' | 'total' | 'dueDate'>, today = new Date()) {
  if (invoice.status === 'Cancelled' || invoice.status === 'Draft') return invoice.status
  if (invoice.amountPaid >= invoice.total) return 'Paid'
  if (new Date(`${invoice.dueDate}T23:59:59`).getTime() < today.getTime()) return 'Overdue'
  if (invoice.amountPaid > 0) return 'Partially Paid'
  return 'Sent'
}
