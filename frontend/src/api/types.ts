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
