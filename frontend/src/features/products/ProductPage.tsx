import { Link, useNavigate, useParams } from 'react-router'
import type { ProductDetail, ProductPage as ProductPageResponse } from '../../api/types'
import { useLoad } from '../../api/useLoad'
import { usePageTitle } from '../../app/usePageTitle'
import { AddToCart } from '../../components/AddToCart'
import { ProductCard, stockText } from '../../components/ProductCard'
import { ProductPhoto } from '../../components/ProductPhoto'
import { EmptyState, LoadError, LoadingShelves, NotFound } from '../../components/States'
import { money } from '../../money'
import { photoOf, typeOf } from '../../photos/photos'
import { sectionPath } from '../../wall/sections'

export function ProductPage() {
  const { productId } = useParams<'productId'>()
  const validId = !!productId && /^[1-9][0-9]*$/.test(productId)
  const product = useLoad<ProductDetail>(validId ? `/products/${productId}` : null)
  usePageTitle(product.data?.title ?? (!validId ? 'Page not found' : 'Product'))
  return (
    <div className="page-content page-sections">
      {!validId ? <NotFound /> : product.loading ? <LoadingProduct />
        : product.data ? <ProductDetails product={product.data} />
          : <LoadError error={product.error} detail="We could not load this product." onRetry={product.reload} />}
    </div>
  )
}

function LoadingProduct() {
  return (
    <div className="loading-state product-detail" role="status">
      <span className="visually-hidden">Loading product</span>
      <div className="product-stage" aria-hidden="true"><span className="shelf" /></div>
      <div className="product-detail-copy" aria-hidden="true"><div className="loading-line" /><div className="loading-line loading-line-short" /></div>
    </div>
  )
}

function ProductDetails({ product }: { product: ProductDetail }) {
  const { id, title, category, price, currency, storeSlug, storeName, sku, stockQty } = product
  const photo = photoOf(product)
  const storePath = `/stores/${encodeURIComponent(storeSlug)}` as const
  const related = useLoad<ProductPageResponse>(`${storePath}/products?sort=newest&limit=7`)
  const others = related.data?.items.filter(item => item.id !== id).slice(0, 6)
  const navigate = useNavigate()

  const type = typeOf(title)
  return (
    <>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/products">All products</Link>
        <Link to={sectionPath(category)}>{category}</Link>
        <span>{type ?? 'Product'}</span>
      </nav>
      <section className="product-detail" aria-labelledby="product-title">
        <div className="product-stage">
          <ProductPhoto photo={photo} alt={type} large />
          {photo && <p className="photo-note">{photo.generated
            ? 'Computer-generated picture of this type of product, not the exact item.'
            : 'The photo shows this type of product, not the exact item.'}</p>}
        </div>
        <div className="product-detail-copy panel">
          <h1 id="product-title">{title}</h1>
          <p className="price number">{money(price, currency)}</p>
          <p className={stockQty > 5 ? 'product-stock' : 'product-stock is-low'}>{stockText(stockQty)}</p>
          <AddToCart product={product} withQuantity />
          {type && <Link className={stockQty ? 'button button-quiet see-type' : 'button see-type'}
            to={`/search?${new URLSearchParams({ q: type, category })}`}>See all in {type}</Link>}
          <dl className="product-facts">
            <dt>Sold by</dt><dd><Link to={storePath}>{storeName}</Link></dd>
            <dt>Product code</dt><dd>{sku}</dd>
          </dl>
        </div>
      </section>
      <section className="catalog-results" aria-labelledby="related-products">
        <h2 id="related-products">More from this store</h2>
        {related.loading && <LoadingShelves label="Loading more from this store" count={6} />}
        {!!related.error && <LoadError error={related.error} detail="We could not load more products from this store." onRetry={related.reload} />}
        {others && (others.length > 0
          ? <div className="product-grid">{others.map(item => <ProductCard key={item.id} product={item} showStore={false} />)}</div>
          : <EmptyState message="There are no other products from this store." actionLabel="View store" onAction={() => void navigate(storePath)} />)}
      </section>
    </>
  )
}
