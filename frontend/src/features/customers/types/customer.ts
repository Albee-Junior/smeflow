import type { Sale } from '../../../types/sales'

export type CustomerType = 'Individual' | 'Business'
export type RelationshipStatus = 'Active' | 'Archived'
export type CustomerTab = 'Overview' | 'Sales History' | 'Invoices' | 'Payments' | 'Notes'

export interface CustomerNote {
  id: string
  body: string
  createdAt: string
}

export interface Customer {
  id: string
  name: string
  type: CustomerType
  phone: string
  email: string
  address: string
  ghanaPostGps: string
  businessName: string
  notes: CustomerNote[]
  registeredAt: string
  status: RelationshipStatus
}

export type CustomerFormValues = Omit<Customer, 'id' | 'notes' | 'registeredAt' | 'status'> & { notesText: string }

export interface CustomerPaymentsRow {
  reference: string
  sale: Sale
  method: Sale['paymentMethod']
  amount: number
  date: string
  status: 'Received' | 'Partially received' | 'Outstanding'
}
