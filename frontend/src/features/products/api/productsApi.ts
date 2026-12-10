import { authRequest } from '../../auth/services/authApi'

export interface ProductApiRecord {
  id: string
  name: string
  sku: string
  barcode?: string | null
  description: string
  categoryId?: string | null
  category?: string | null
  costPrice: string | number
  sellingPrice: string | number
  availableStock: string | number
  lowStockThreshold: string | number
  unitOfMeasurement: string
  tracksStock: boolean
  imageUrl?: string | null
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface ProductsResponse {
  success: boolean
  data: ProductApiRecord[]
  meta: { page: number; pageSize: number; total: number; totalPages: number }
}

export function listProducts(params: URLSearchParams = new URLSearchParams()) {
  return authRequest<ProductsResponse>(`/v1/products?${params.toString()}`)
}

export function createProduct(input: Record<string, unknown>) {
  return authRequest<{ success: boolean; data: ProductApiRecord }>('/v1/products', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateProduct(id: string, input: Record<string, unknown>) {
  return authRequest<{ success: boolean; data: ProductApiRecord }>(`/v1/products/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function adjustProductStock(id: string, input: { type: 'manual_increase' | 'manual_decrease' | 'stock_correction' | 'damaged' | 'purchase'; quantity: number; reason: string; reference?: string }) {
  return authRequest<{ success: boolean; data: { availableStock: number } }>(`/v1/products/${id}/adjust-stock`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}
