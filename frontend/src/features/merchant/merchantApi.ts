import { apiFetch, type ApiPath } from '../../api/client'
import type { OrderDetail, PlacedOrder, Store } from '../../api/types'

export interface MerchantStore extends Store {
  tenantId: number
  status: string
}

export interface MerchantProduct {
  id: number
  sku: string
  title: string
  category: string
  price: number
  stockQty: number
  active: boolean
}

export interface MerchantOrderRow extends PlacedOrder {
  itemCount: number
  customerName: string
  createdAt: string
}

export interface MerchantOrder extends Omit<OrderDetail, 'order'> {
  order: Omit<OrderDetail['order'], 'itemCount' | 'storeName' | 'storeSlug'> & {
    customerName: string
    channel: string
  }
}

export interface Dashboard {
  currency: string
  from: string
  to: string
  revenue: number
  orders: number
  averageOrder: number
  previousRevenue: number
  days: { date: string; orders: number; revenue: number }[]
  statuses: { status: string; orders: number }[]
  topProducts: { productId: number; title: string; category: string; quantity: number; revenue: number }[]
  lowStock: number
}

export const merchantStores = '/merchant/stores'
export const categories = ['Apparel', 'Baby', 'Beauty', 'Books', 'Electronics', 'Footwear', 'Garden', 'Grocery', 'Home', 'Jewelry', 'Sports', 'Toys']
export const currencies = ['AED', 'EGP', 'EUR', 'GBP', 'ILS', 'INR', 'JOD', 'SAR', 'TRY', 'USD']
export const orderStatuses = ['pending', 'paid', 'fulfilled', 'shipped', 'delivered', 'cancelled', 'refunded'] as const
export type OrderStatus = typeof orderStatuses[number]

export function readMerchantOrders(path: ApiPath, signal: AbortSignal) {
  return apiFetch<{ items: MerchantOrderRow[]; nextCursor: string | null }>(path, { signal })
}

export function readMerchantProducts(path: ApiPath, signal: AbortSignal) {
  return apiFetch<{ items: MerchantProduct[]; nextCursor: string | null }>(path, { signal })
}
