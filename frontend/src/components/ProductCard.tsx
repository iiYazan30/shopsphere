import { useMemo } from 'react'
import { Link } from 'react-router'
import type { Product } from '../api/types'
import { money } from '../money'
import { Stitched } from '../theme/Stitched.jsx'
import { productTile } from '../theme/stitch.js'
import { AddToCart } from './AddToCart'

type ProductCardProps = {
  product: Product
  onAddToCart?: (product: Product) => void
  preview?: boolean
}

export function ProductCard({ product, onAddToCart, preview }: ProductCardProps) {
  const { id, title, category, price, currency, stockQty, storeName, storeSlug } = product
  const art = useMemo(() => productTile({ id, title, category }), [id, title, category])

  return (
    <article className="product-card">
      <Link className="product-link" to={`/products/${id}`}>
        <Stitched art={art} className="product-art" />
        <h3 className="product-name">{title}</h3>
      </Link>
      <Link className="product-store" to={`/stores/${encodeURIComponent(storeSlug)}`}>{storeName}</Link>
      <div className="product-purchase">
        <p className="price number">{money(price, currency)}</p>
        {stockQty === 0 ? <p className="muted">Sold out</p> : onAddToCart ? (
          <button className="button" type="button" aria-label={`Add to cart: ${title}`} onClick={() => onAddToCart(product)}>
            Add to cart
          </button>
        ) : !preview && <AddToCart product={product} />}
      </div>
    </article>
  )
}
