export type PaymentMethod = 'Cash' | 'Mobile Money' | 'Bank Transfer'
export type PaymentStatus = 'Paid' | 'Partially paid' | 'Unpaid'
export type SaleStatus = 'Completed'
export type SaleDiscountType = 'fixed' | 'percentage'

export interface SaleItem {
  productId: string
  productName: string
  sku: string
  quantity: number
  unitPrice: number
  unitCost?: number
  refundedQuantity: number
}

export interface Sale {
  id: string
  receiptNumber: string
  saleStatus: SaleStatus
  customerId: string | null
  customerName: string
  customerPhone: string
  items: SaleItem[]
  subtotal: number
  discountType: SaleDiscountType | null
  discountValue: number
  discountAmount: number
  taxAmount: number
  total: number
  amountPaid: number
  outstandingBalance: number
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  createdAt: string
  refundStatus: 'Partially refunded' | 'Refunded' | null
  refundedAmount: number
  refunds: RefundRecord[]
}

export interface StockMovement {
  id: string
  productId: string
  productName: string
  sku: string
  type: 'add' | 'reduce'
  quantity: number
  reason: string
  date: string
  source: 'sale' | 'refund' | 'manual'
}

export interface SaleDraftItem {
  productId: string
  productName: string
  sku: string
  quantity: number
  unitPrice: number
  availableStock: number
}

export interface SaleCompletionResult {
  sale: Sale
  movements: StockMovement[]
}

export interface RefundItemSelection {
  productId: string
  productName: string
  quantity: number
  unitPrice: number
  restock: boolean
}

export interface RefundRecord {
  id: string
  saleId: string
  reason: string
  createdAt: string
  items: RefundItemSelection[]
  total: number
}

export interface RefundResult {
  sale: Sale
  refund: RefundRecord
  movements: StockMovement[]
}

export function getPaymentStatus(amountPaid: number, total: number): PaymentStatus {
  if (amountPaid <= 0) return 'Unpaid'
  if (amountPaid >= total) return 'Paid'
  return 'Partially paid'
}

export function getAvailableRefundQuantity(saleItem: SaleItem) {
  return Math.max(0, saleItem.quantity - saleItem.refundedQuantity)
}
