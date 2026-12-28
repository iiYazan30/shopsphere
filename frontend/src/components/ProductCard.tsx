import { useMemo } from 'react'
import { Stitched } from '../theme/Stitched.jsx'
import { productTile, type StitchProduct } from '../theme/stitch.js'

export type CardProduct = StitchProduct & { price: number; stock_qty: number }

type ProductCardProps = {
  product: CardProduct
  store: { name: string; currency: string }
  onAddToCart: (product: CardProduct) => void
}

export function ProductCard({ product, store, onAddToCart }: ProductCardProps) {
  const { id, title, category, price, stock_qty } = product
  const art = useMemo(() => productTile({ id, title, category }), [id, title, category])
  const priceText = new Intl.NumberFormat('en', { style: 'currency', currency: store.currency }).format(price)

  return (
    <article className="product-card">
      <Stitched art={art} className="product-art" />
      <h3 className="product-name">{title}</h3>
      <p className="product-store muted">{store.name}</p>
      <div className="product-purchase">
        <p className="price number">{priceText}</p>
        {stock_qty > 0 ? (
          <button className="button" type="button" aria-label={`Add to cart: ${title}`} onClick={() => onAddToCart(product)}>
            Add to cart
          </button>
        ) : <p className="muted">Sold out</p>}
      </div>
    </article>
  )
}
