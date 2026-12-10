export type StockStatus = 'In stock' | 'Low stock' | 'Out of stock'
export type ProductStockFilter = 'All stock' | StockStatus
export type ProductUnit = 'piece' | 'pack' | 'box' | 'bottle' | 'pair' | 'kg' | 'litre'

export interface Product {
  id: string
  name: string
  sku: string
  description: string
  category: string
  costPrice: number
  sellingPrice: number
  availableStock: number
  lowStockThreshold: number
  unit: ProductUnit
  supplierId?: string
  archived: boolean
}

export interface ProductFormValues {
  name: string
  sku: string
  description: string
  category: string
  costPrice: number
  sellingPrice: number
  availableStock: number
  lowStockThreshold: number
  unit: ProductUnit
  supplierId?: string
}

export interface StockAdjustment {
  type: 'add' | 'reduce'
  quantity: number
  reason: string
  date: string
}
