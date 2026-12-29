import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { ProductDetail, ProductPage as ProductPageResponse } from '../../api/types'
import { useLoad } from '../../api/useLoad'
import { usePageTitle } from '../../app/usePageTitle'
import { ProductCard } from '../../components/ProductCard'
import { AddToCart } from '../../components/AddToCart'
import { EmptyState, LoadError, LoadingState, NotFound } from '../../components/States'
import { money } from '../../money'
import { Stitched } from '../../theme/Stitched.jsx'
import { productTile } from '../../theme/stitch.js'

export function ProductPage() {
  const { productId } = useParams<'productId'>()
  const validId = !!productId && /^[1-9][0-9]*$/.test(productId)
  const product = useLoad<ProductDetail>(validId ? `/products/${productId}` : null)
  usePageTitle(product.data?.title ?? (!validId ? 'Page not found' : 'Product'))
  return (
    <div className="page-content page-sections">
      {!validId ? <NotFound /> : product.loading ? <LoadingState label="Loading product" />
        : product.data ? <ProductDetails product={product.data} />
          : <LoadError error={product.error} detail="We could not load this product." onRetry={product.reload} />}
    </div>
  )
}

function ProductDetails({ product }: { product: ProductDetail }) {
  const { id, title, category, price, currency, storeSlug, storeName, sku, stockQty } = product
  const art = useMemo(() => productTile({ id, title, category }), [id, title, category])
  const storePath = `/stores/${encodeURIComponent(storeSlug)}` as const
  const related = useLoad<ProductPageResponse>(`${storePath}/products?sort=newest&limit=5`)
  const others = related.data?.items.filter(item => item.id !== id).slice(0, 4)
  const navigate = useNavigate()

  return (
    <>
      <section className="product-detail" aria-labelledby="product-title">
        <Stitched art={art} className="product-art" />
        <div className="product-detail-copy">
          <h1 id="product-title">{title}</h1>
          <p className="price number">{money(price, currency)}</p>
          <div className="product-detail-links">
            <Link to={storePath}>{storeName}</Link>
            <Link to={`/products?category=${encodeURIComponent(category)}`}>{category}</Link>
          </div>
          <p>{stockQty === 0 ? 'Sold out' : stockQty <= 5 ? `Only ${stockQty} left` : 'In stock'}</p>
          <p className="muted">{sku}</p>
          <AddToCart product={product} withQuantity />
        </div>
      </section>
      <section className="catalog-results" aria-labelledby="related-products">
        <h2 id="related-products">More from this store</h2>
        {related.loading && <LoadingState label="Loading more from this store" />}
        {!!related.error && <LoadError error={related.error} detail="We could not load more products from this store." onRetry={related.reload} />}
        {others && (others.length > 0
          ? <div className="product-grid">{others.map(item => <ProductCard key={item.id} product={item} />)}</div>
          : <EmptyState message="There are no other products from this store." actionLabel="View store" onAction={() => void navigate(storePath)} />)}
      </section>
    </>
  )
}
