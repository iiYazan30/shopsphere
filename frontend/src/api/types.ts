export interface ProblemDetail {
  type?: string
  title?: string
  status?: number
  detail?: string
  instance?: string
  errors?: Record<string, string>
  [extension: string]: unknown
}

export interface Category {
  name: string
  products: number
}

export interface Store {
  id: number
  name: string
  slug: string
  currency: string
}

export interface StoreCard extends Store {
  /** Missing when the backend is older than the pages. */
  newest?: { id: number; title: string; category: string }[]
}

export interface StoreDetail extends Store {
  products: number
}

export interface Product {
  id: number
  title: string
  category: string
  price: number
  currency: string
  stockQty: number
  storeId: number
  storeName: string
  storeSlug: string
}

export interface ProductDetail extends Product {
  sku: string
}

export interface ProductPage {
  items: Product[]
  nextCursor: string | null
}

export interface User {
  id: number
  email: string
  fullName: string
  role: 'customer' | 'merchant' | 'admin'
}

export interface Credentials {
  email: string
  password: string
}

export interface Registration extends Credentials {
  fullName: string
}

export interface MerchantRegistration extends Registration {
  businessName: string
  countryCode: string
}

export interface CartItem {
  productId: number
  title: string | null
  category: string | null
  unitPrice: number | null
  quantity: number
  lineTotal: number | null
  stockQty: number
  available: boolean
}

export interface Cart {
  store: Store | null
  items: CartItem[]
  itemCount: number
  subtotal: number
  shippingFee: number
  total: number
}

export interface PlacedOrder {
  id: number
  orderNumber: string
  status: string
  currency: string
  total: number
}

export interface OrderRow extends PlacedOrder {
  itemCount: number
  storeName: string
  storeSlug: string
  createdAt: string
}

export interface OrderPage {
  items: OrderRow[]
  nextCursor: string | null
}

export interface OrderDetail {
  order: OrderRow & {
    subtotal: number
    shippingFee: number
    discount: number
    shippingCity: string
    shippingCountry: string
  }
  items: {
    productId: number
    title: string
    quantity: number
    unitPrice: number
    lineTotal: number
  }[]
  payments: { provider: string; status: string; amount: number; createdAt: string }[]
}
