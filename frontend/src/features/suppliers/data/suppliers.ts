import type { Product } from '../../../types/products'
import type { Supplier, SupplierPurchase } from '../types/supplier'

const now = Date.now()
const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString()

export const initialSuppliers: Supplier[] = [
  { id: 'sup-bolgatanga-weavers', name: 'Bolgatanga Weavers Cooperative', contactPerson: 'Naa Asana', phone: '024 812 3004', email: 'orders@bolgaweavers.example', address: 'Bolgatanga, Upper East Region', ghanaPostGps: 'UE-051-9012', notes: [], registeredAt: daysAgo(230), status: 'Active' },
  { id: 'sup-northern-shea', name: 'Northern Shea Collective', contactPerson: 'Mariam Yakubu', phone: '020 495 3310', email: 'mariam@northernshea.example', address: 'Tamale, Northern Region', ghanaPostGps: 'NT-001-4450', notes: [], registeredAt: daysAgo(188), status: 'Active' },
  { id: 'sup-kumasi-prints', name: 'Kumasi Heritage Textiles', contactPerson: 'Yaw Kwarteng', phone: '055 720 6155', email: 'sales@kumasiheritage.example', address: 'Adum, Kumasi', ghanaPostGps: 'AK-102-7782', notes: [], registeredAt: daysAgo(146), status: 'Active' },
  { id: 'sup-accra-beads', name: 'Accra Bead & Craft Studio', contactPerson: 'Esi Nyarko', phone: '027 441 8063', email: 'esi@beadcraft.example', address: 'Osu, Accra', ghanaPostGps: 'GA-041-5632', notes: [], registeredAt: daysAgo(120), status: 'Active' },
  { id: 'sup-old-provision', name: 'Old Town Provisions', contactPerson: 'Kwaku Boadu', phone: '024 110 5522', email: 'kwaku@oldtown.example', address: 'Cape Coast, Central Region', ghanaPostGps: '', notes: [], registeredAt: daysAgo(310), status: 'Archived' },
]

export const initialSupplierPurchases: SupplierPurchase[] = [
  { id: 'pur-001', supplierId: 'sup-bolgatanga-weavers', reference: 'PO-2026-0142', date: daysAgo(4), items: [{ productId: 'prd-004', productName: 'Handwoven Basket', sku: 'HOM-HWB-012', quantity: 12, unitCost: 120 }, { productId: 'prd-001', productName: 'Kente Tote Bag', sku: 'ACC-KTB-001', quantity: 8, unitCost: 180 }], total: 2880, amountPaid: 2400, paymentMethod: 'Mobile Money', paymentReference: 'PAY-SUP-4012' },
  { id: 'pur-002', supplierId: 'sup-northern-shea', reference: 'PO-2026-0136', date: daysAgo(11), items: [{ productId: 'prd-002', productName: 'Shea Butter 250ml', sku: 'SKN-SHB-250', quantity: 20, unitCost: 45 }, { productId: 'prd-008', productName: 'Shea Butter Gift Set', sku: 'SKN-SGS-003', quantity: 8, unitCost: 130 }], total: 3640, amountPaid: 3640, paymentMethod: 'Bank Transfer', paymentReference: 'PAY-SUP-3987' },
  { id: 'pur-003', supplierId: 'sup-kumasi-prints', reference: 'PO-2026-0120', date: daysAgo(26), items: [{ productId: 'prd-003', productName: 'African Print Dress', sku: 'CLO-APD-004', quantity: 6, unitCost: 260 }], total: 1560, amountPaid: 1000, paymentMethod: 'Cash', paymentReference: 'PAY-SUP-3825' },
  { id: 'pur-004', supplierId: 'sup-accra-beads', reference: 'PO-2026-0102', date: daysAgo(45), items: [{ productId: 'prd-005', productName: 'Beaded Necklace', sku: 'JWL-BDN-018', quantity: 15, unitCost: 65 }, { productId: 'prd-007', productName: 'Kente Clutch Purse', sku: 'ACC-KCP-006', quantity: 10, unitCost: 90 }], total: 1875, amountPaid: 1875, paymentMethod: 'Mobile Money', paymentReference: 'PAY-SUP-3510' },
  { id: 'pur-005', supplierId: 'sup-bolgatanga-weavers', reference: 'PO-2026-0088', date: daysAgo(72), items: [{ productId: 'prd-004', productName: 'Handwoven Basket', sku: 'HOM-HWB-012', quantity: 10, unitCost: 120 }], total: 1200, amountPaid: 1200, paymentMethod: 'Bank Transfer', paymentReference: 'PAY-SUP-3299' },
]

export function getPreferredSupplier(product: Product, suppliers: Supplier[]) {
  return suppliers.find((supplier) => supplier.id === product.supplierId)
}
