import type { Product } from '../types/products'

export const initialProducts: Product[] = [
  { id: 'prd-001', name: 'Kente Tote Bag', sku: 'ACC-KTB-001', description: 'Handwoven Kente tote bag with reinforced handles.', category: 'Accessories', costPrice: 180, sellingPrice: 350, availableStock: 4, lowStockThreshold: 8, unit: 'piece', supplierId: 'sup-bolgatanga-weavers', archived: false },
  { id: 'prd-002', name: 'Shea Butter 250ml', sku: 'SKN-SHB-250', description: 'Unrefined, locally sourced shea butter.', category: 'Skincare', costPrice: 45, sellingPrice: 85, availableStock: 7, lowStockThreshold: 10, unit: 'bottle', supplierId: 'sup-northern-shea', archived: false },
  { id: 'prd-003', name: 'African Print Dress', sku: 'CLO-APD-004', description: 'Made-to-order Ankara print dress.', category: 'Clothing', costPrice: 260, sellingPrice: 520, availableStock: 18, lowStockThreshold: 5, unit: 'piece', supplierId: 'sup-kumasi-prints', archived: false },
  { id: 'prd-004', name: 'Handwoven Basket', sku: 'HOM-HWB-012', description: 'Bolga-style woven basket in natural straw.', category: 'Homeware', costPrice: 120, sellingPrice: 240, availableStock: 23, lowStockThreshold: 6, unit: 'piece', supplierId: 'sup-bolgatanga-weavers', archived: false },
  { id: 'prd-005', name: 'Beaded Necklace', sku: 'JWL-BDN-018', description: 'Colourful handmade glass bead necklace.', category: 'Jewellery', costPrice: 65, sellingPrice: 140, availableStock: 0, lowStockThreshold: 5, unit: 'piece', supplierId: 'sup-accra-beads', archived: false },
  { id: 'prd-006', name: 'Black Soap Bar', sku: 'SKN-BSB-100', description: 'Traditional Ghanaian black soap, 100g bar.', category: 'Skincare', costPrice: 18, sellingPrice: 40, availableStock: 32, lowStockThreshold: 10, unit: 'piece', supplierId: 'sup-northern-shea', archived: false },
  { id: 'prd-007', name: 'Kente Clutch Purse', sku: 'ACC-KCP-006', description: 'Compact clutch featuring vibrant Kente detail.', category: 'Accessories', costPrice: 90, sellingPrice: 175, availableStock: 12, lowStockThreshold: 4, unit: 'piece', supplierId: 'sup-accra-beads', archived: false },
  { id: 'prd-008', name: 'Shea Butter Gift Set', sku: 'SKN-SGS-003', description: 'Three-piece shea skincare gift set.', category: 'Skincare', costPrice: 130, sellingPrice: 260, availableStock: 2, lowStockThreshold: 4, unit: 'pack', supplierId: 'sup-northern-shea', archived: false },
]

export const productCategories = ['Accessories', 'Clothing', 'Homeware', 'Jewellery', 'Skincare']
