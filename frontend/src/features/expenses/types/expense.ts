import type { PaymentMethod } from '../../../types/sales'

export type ExpensePaymentStatus = 'Paid' | 'Partially paid' | 'Unpaid'

export interface ExpensePayment {
  id: string
  amount: number
  method: PaymentMethod
  reference: string
  date: string
}

export interface Expense {
  id: string
  title: string
  description: string
  category: string
  amount: number
  paymentMethod: PaymentMethod
  paymentStatus: ExpensePaymentStatus
  expenseDate: string
  referenceNumber: string
  supplierId: string | null
  attachmentName: string
  createdAt: string
  archived: boolean
  payments: ExpensePayment[]
}

export type ExpenseFormValues = Omit<Expense, 'id' | 'createdAt' | 'archived' | 'payments' | 'paymentStatus'> & {
  paymentStatus: ExpensePaymentStatus
}
