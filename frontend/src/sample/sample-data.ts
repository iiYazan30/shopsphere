import type { Product } from '../api/types'

export const sampleStore = { id: 14, name: 'Olive & Loom', slug: 'olive-and-loom', currency: 'ILS' }

export const sampleCategories = [
  'Apparel', 'Footwear', 'Electronics', 'Home', 'Beauty', 'Grocery',
  'Sports', 'Toys', 'Books', 'Jewelry', 'Baby', 'Garden',
]

export const sampleProducts: Product[] = [
  { id: 1, title: 'Ceramic Mug', category: 'Home', price: 48, stockQty: 12 },
  { id: 2, title: 'Oak Planter', category: 'Garden', price: 95, stockQty: 0 },
  { id: 3, title: 'Linen Scarf', category: 'Apparel', price: 72, stockQty: 8 },
  { id: 4, title: 'Olive Oil', category: 'Grocery', price: 55, stockQty: 16 },
].map(product => ({
  ...product, storeId: sampleStore.id, storeName: sampleStore.name, storeSlug: sampleStore.slug, currency: sampleStore.currency,
}))

export const sampleOrders = [
  { id: 'SS-1042', customer: 'Rana Khalil', status: 'Delivered', items: 3, total: 192 },
  { id: 'SS-1041', customer: 'Sami Nasser', status: 'Processing', items: 2, total: 120 },
  { id: 'SS-1040', customer: 'Maya Saleh', status: 'Cancelled', items: 1, total: 55 },
]

export const sampleStates = {
  empty: 'There are no products to show.',
  error: { title: 'Orders unavailable', detail: 'We could not load the latest orders.' },
  errorWithoutRetry: { title: 'Product unavailable', detail: 'We could not open this product.' },
}
