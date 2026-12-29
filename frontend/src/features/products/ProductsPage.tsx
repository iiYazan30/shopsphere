import { Link, useSearchParams } from 'react-router'
import { useKeyset, readProductPage } from '../../api/useKeyset'
import { useLoad } from '../../api/useLoad'
import type { ApiPath } from '../../api/client'
import type { Category } from '../../api/types'
import { usePageTitle } from '../../app/usePageTitle'
import { ProductCard } from '../../components/ProductCard'
import { EmptyState, LoadError, LoadingState } from '../../components/States'

const sorts = {
  newest: 'Newest',
  price_asc: 'Price, low to high',
  price_desc: 'Price, high to low',
}

export function ProductsPage() {
  const [params] = useSearchParams()
  usePageTitle(params.get('category') || 'All products')
  return <ProductCatalog endpoint="/products" />
}

/** Sorting by price is offered inside one store only: across stores the prices are in different currencies. */
export function ProductCatalog({ endpoint, inStore = false }: { endpoint: ApiPath; inStore?: boolean }) {
  const [params, setParams] = useSearchParams()
  const category = params.get('category') || ''
  const sortValue = params.get('sort')
  const sort = inStore && (sortValue === 'price_asc' || sortValue === 'price_desc') ? sortValue : 'newest'
  const categories = useLoad<Category[]>('/categories')
  const request = new URLSearchParams({ sort, limit: '24' })
  if (category) request.set('category', category)
  const products = useKeyset(`${endpoint}?${request}`, readProductPage)

  function filter(name: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    return next
  }

  const heading = category || (inStore ? 'Products' : 'All products')
  const Heading = inStore ? 'h2' : 'h1'
  return (
    <section className="page-content" aria-labelledby="products">
      {categories.loading && <LoadingState label="Loading categories" />}
      {!!categories.error && <LoadError error={categories.error} detail="We could not load categories." onRetry={categories.reload} />}
      {categories.data && (
        <nav className="category-links" aria-label="Product categories">
          {['', ...categories.data.map(item => item.name)].map(name => (
            <Link key={name} to={{ search: filter('category', name).toString() }}
              aria-current={category === name ? 'true' : undefined}>{name || 'All'}</Link>
          ))}
        </nav>
      )}
      <div className="catalog-heading">
        <Heading id="products" tabIndex={-1}>{heading}</Heading>
        {inStore && (
          <label>
            Sort by
            <select className="field" value={sort} onChange={event => setParams(filter('sort', event.target.value))}>
              {Object.entries(sorts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="catalog-results">
        {products.items.length > 0 && (
          <div className="product-grid">
            {products.items.map(product => <ProductCard key={product.id} product={product} />)}
          </div>
        )}
        {products.loading && <LoadingState label={products.items.length ? 'Loading more products' : 'Loading products'} />}
        {!!products.error && <LoadError error={products.error}
          detail={products.items.length ? 'We could not load more products.' : 'We could not load products.'}
          onRetry={products.loadMore} />}
        {!products.loading && !products.error && !products.items.length && (
          <EmptyState message="There are no products to show." actionLabel={category ? 'Show all products' : 'Check again'}
            onAction={() => category ? setParams(filter('category', '')) : void products.loadMore()} />
        )}
        {products.hasMore && !products.error && (
          <button className="button" type="button" disabled={products.loading} onClick={products.loadMore}>Show more</button>
        )}
      </div>
    </section>
  )
}
