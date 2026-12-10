import { getPaymentStatus, type PaymentMethod, type Sale } from '../types/sales'

const now = Date.now()
const day = 24 * 60 * 60 * 1000

function sampleSale(input: {
  id: string
  receiptNumber: string
  customerId: string
  customerName: string
  customerPhone: string
  productId: string
  productName: string
  sku: string
  quantity: number
  unitPrice: number
  unitCost: number
  age: number
  paymentMethod: PaymentMethod
  amountPaid: number
  discountAmount?: number
}): Sale {
  const subtotal = input.quantity * input.unitPrice
  const discountAmount = input.discountAmount ?? 0
  const total = subtotal - discountAmount
  const amountPaid = Math.min(input.amountPaid, total)
  return {
    id: input.id,
    receiptNumber: input.receiptNumber,
    saleStatus: 'Completed',
    customerId: input.customerId,
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    items: [{ productId: input.productId, productName: input.productName, sku: input.sku, quantity: input.quantity, unitPrice: input.unitPrice, unitCost: input.unitCost, refundedQuantity: 0 }],
    subtotal,
    discountType: discountAmount ? 'fixed' : null,
    discountValue: discountAmount,
    discountAmount,
    taxAmount: 0,
    total,
    amountPaid,
    outstandingBalance: total - amountPaid,
    paymentMethod: input.paymentMethod,
    paymentStatus: getPaymentStatus(amountPaid, total),
    createdAt: new Date(now - input.age * day - 10 * 60 * 1000).toISOString(),
    refundStatus: null,
    refundedAmount: 0,
    refunds: [],
  }
}

export const initialSales: Sale[] = [
  sampleSale({ id: 'sale-sample-01', receiptNumber: 'SME-2026-08142', customerId: 'cus-ama-serwaa', customerName: 'Ama Serwaa', customerPhone: '024 555 0182', productId: 'prd-001', productName: 'Kente Tote Bag', sku: 'ACC-KTB-001', quantity: 2, unitPrice: 350, unitCost: 180, age: 0, paymentMethod: 'Mobile Money', amountPaid: 700 }),
  sampleSale({ id: 'sale-sample-02', receiptNumber: 'SME-2026-08141', customerId: 'cus-kwame-asante', customerName: 'Kwame Asante', customerPhone: '020 221 4600', productId: 'prd-002', productName: 'Shea Butter 250ml', sku: 'SKN-SHB-250', quantity: 3, unitPrice: 85, unitCost: 45, age: 0, paymentMethod: 'Cash', amountPaid: 150 }),
  sampleSale({ id: 'sale-sample-03', receiptNumber: 'SME-2026-08139', customerId: 'cus-abena-owusu', customerName: 'Abena Owusu', customerPhone: '055 643 0128', productId: 'prd-003', productName: 'African Print Dress', sku: 'CLO-APD-004', quantity: 2, unitPrice: 520, unitCost: 260, age: 1, paymentMethod: 'Bank Transfer', amountPaid: 1040 }),
  sampleSale({ id: 'sale-sample-04', receiptNumber: 'SME-2026-08136', customerId: 'cus-kofi-mensah', customerName: 'Kofi Mensah', customerPhone: '024 309 7281', productId: 'prd-004', productName: 'Handwoven Basket', sku: 'HOM-HWB-012', quantity: 2, unitPrice: 240, unitCost: 120, age: 2, paymentMethod: 'Cash', amountPaid: 480 }),
  sampleSale({ id: 'sale-sample-05', receiptNumber: 'SME-2026-08132', customerId: 'cus-efua-boateng', customerName: 'Efua Boateng', customerPhone: '027 901 2460', productId: 'prd-006', productName: 'Black Soap Bar', sku: 'SKN-BSB-100', quantity: 5, unitPrice: 40, unitCost: 18, age: 3, paymentMethod: 'Mobile Money', amountPaid: 200 }),
  sampleSale({ id: 'sale-sample-06', receiptNumber: 'SME-2026-08129', customerId: 'cus-yaw-ofori', customerName: 'Yaw Ofori', customerPhone: '050 337 4219', productId: 'prd-007', productName: 'Kente Clutch Purse', sku: 'ACC-KCP-006', quantity: 2, unitPrice: 175, unitCost: 90, age: 5, paymentMethod: 'Cash', amountPaid: 350, discountAmount: 20 }),
  sampleSale({ id: 'sale-sample-07', receiptNumber: 'SME-2026-08124', customerId: 'cus-akua-frimpong', customerName: 'Akua Frimpong', customerPhone: '026 478 5201', productId: 'prd-008', productName: 'Shea Butter Gift Set', sku: 'SKN-SGS-003', quantity: 1, unitPrice: 260, unitCost: 130, age: 8, paymentMethod: 'Bank Transfer', amountPaid: 0 }),
  sampleSale({ id: 'sale-sample-08', receiptNumber: 'SME-2026-08118', customerId: 'cus-nana-adjei', customerName: 'Nana Adjei', customerPhone: '054 105 9921', productId: 'prd-001', productName: 'Kente Tote Bag', sku: 'ACC-KTB-001', quantity: 1, unitPrice: 350, unitCost: 180, age: 18, paymentMethod: 'Mobile Money', amountPaid: 350 }),
]

export const businessDetails = {
  name: 'Akosua’s Crafts',
  address: '14 Oxford Street, Osu, Accra, Ghana',
  phone: '+233 24 555 0182',
  email: 'hello@akosuas-crafts.example',
  tin: 'C0012345678',
}
