import type { Product } from '../api/types'

export const sampleStore = { id: 14, name: 'Olive & Loom', slug: 'olive-and-loom', currency: 'ILS' }

export const sampleProducts: Product[] = [
  { id: 1, title: 'Ceramic Mug', category: 'Home', price: 48, stockQty: 12 },
  { id: 2, title: 'Oak Planter', category: 'Garden', price: 95, stockQty: 0 },
  { id: 3, title: 'Linen Scarf', category: 'Apparel', price: 72, stockQty: 8 },
  { id: 4, title: 'Olive Oil', category: 'Grocery', price: 55, stockQty: 16 },
].map(product => ({
  ...product, storeId: sampleStore.id, storeName: sampleStore.name, storeSlug: sampleStore.slug, currency: sampleStore.currency,
}))
