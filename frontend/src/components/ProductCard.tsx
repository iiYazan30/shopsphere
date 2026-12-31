import { Link } from 'react-router'
import type { Product } from '../api/types'
import { money } from '../money'
import { photoOf } from '../photos/photos'
import { AddToCart } from './AddToCart'
import { ProductPhoto } from './ProductPhoto'

type ProductCardProps = {
  product: Product
  /** Inside one store its name is already the page's heading. */
  showStore?: boolean
}

export function stockText(stockQty: number) {
  return stockQty === 0 ? 'Sold out' : stockQty <= 5 ? `Only ${stockQty} left` : 'In stock'
}

export function ProductCard({ product, showStore = true }: ProductCardProps) {
  const { id, title, price, currency, stockQty, storeName, storeSlug } = product
  return (
    <article className={stockQty === 0 ? 'product-card is-sold-out' : 'product-card'}>
      <h3 className="product-name"><Link className="product-link" to={`/products/${id}`}>{title}</Link></h3>
      <ProductPhoto photo={photoOf(product)} />
      <p className="price number">{money(price, currency).replace('\u00a0', ' ')}</p>
      {showStore && <Link className="product-store" to={`/stores/${encodeURIComponent(storeSlug)}`}>{storeName}</Link>}
      <p className={stockQty > 5 ? 'product-stock' : 'product-stock is-low'}>{stockText(stockQty)}</p>
      <AddToCart product={product} />
    </article>
  )
}
