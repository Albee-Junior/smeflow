import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adjustProductStock, createProduct, listProducts, updateProduct } from '../../products/api/productsApi'

export function useProducts(params: URLSearchParams) {
  return useQuery({
    queryKey: ['products', params.toString()],
    queryFn: () => listProducts(params),
  })
}

export function useCreateProduct() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: createProduct,
    onSuccess: () => void client.invalidateQueries({ queryKey: ['products'] }),
  })
}

export function useUpdateProduct(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: Record<string, unknown>) => updateProduct(id, input),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['products'] }),
  })
}

export function useAdjustProductStock(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: Parameters<typeof adjustProductStock>[1]) => adjustProductStock(id, input),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['products'] }),
  })
}
