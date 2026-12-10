import type { RelationshipStatus } from '../../customers/types/customer'

export type SupplierTab = 'Overview' | 'Products Supplied' | 'Purchase History' | 'Payments' | 'Notes'

export interface SupplierNote {
  id: string
  body: string
  createdAt: string
}

export interface Supplier {
  id: string
  name: string
  contactPerson: string
  phone: string
  email: string
  address: string
  ghanaPostGps: string
  notes: SupplierNote[]
  registeredAt: string
  status: RelationshipStatus
}

export type SupplierFormValues = Omit<Supplier, 'id' | 'notes' | 'registeredAt' | 'status'> & { notesText: string }

export interface SupplierPurchaseItem {
  productId: string
  productName: string
  sku: string
  quantity: number
  unitCost: number
}

export interface SupplierPurchase {
  id: string
  supplierId: string
  reference: string
  date: string
  items: SupplierPurchaseItem[]
  total: number
  amountPaid: number
  paymentMethod: 'Cash' | 'Mobile Money' | 'Bank Transfer'
  paymentReference: string
}

export interface SupplierPayment {
  reference: string
  purchase: SupplierPurchase
  amount: number
  method: SupplierPurchase['paymentMethod']
  date: string
  status: 'Paid'
}
