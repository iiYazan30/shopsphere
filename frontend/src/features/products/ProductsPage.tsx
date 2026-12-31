import { useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useKeyset, readProductPage } from '../../api/useKeyset'
import { useLoad } from '../../api/useLoad'
import type { ApiPath } from '../../api/client'
import type { Category } from '../../api/types'
import { usePageTitle } from '../../app/usePageTitle'
import { ProductCard } from '../../components/ProductCard'
import { SectionShelf } from '../../components/SectionShelf'
import { EmptyState, LoadError, LoadingShelves } from '../../components/States'
import { typesOf } from '../../photos/photos'
import { sectionPath } from '../../wall/sections'

const sorts = {
  newest: 'Newest',
  price_asc: 'Price, low to high',
  price_desc: 'Price, high to low',
}
const categoryNames = Object.keys(typesOf)

export function ProductsPage() {
  const [params] = useSearchParams()
  const category = params.get('category') || ''
  usePageTitle(category || 'All products')
  // The page is complete without the counts, so nothing waits for them.
  const categories = useLoad<Category[]>('/categories')
  const count = (name: string) => categories.data?.find(item => item.name === name)?.products.toLocaleString('en')
  const total = category ? count(category)
    : categories.data?.reduce((sum, item) => sum + item.products, 0).toLocaleString('en')
  const types = Object.hasOwn(typesOf, category) ? typesOf[category] : undefined

  return (
    <div className="page-content">
      {category && <CategoryLinks category={category} to={name => name ? sectionPath(name) : '/products'} />}
      <header className="catalog-heading">
        <h1 id="products" tabIndex={-1}>{category || 'All products'}</h1>
        <p className="muted number">{total ? `${total} products, newest first` : 'Newest first'}</p>
      </header>
      {types ? <SectionShelf label={`Types in ${category}`} sections={types.map(type => ({
        name: type, type, to: `/search?${new URLSearchParams({ q: type, category })}`,
      }))} /> : <SectionShelf label="Product categories" sections={categoryNames.map(name => ({
        name, type: typesOf[name][0], to: sectionPath(name), note: count(name) ?? '\u00a0',
      }))} />}
      <ProductList endpoint="/products" category={category} sort="newest" />
    </div>
  )
}

function CategoryLinks({ category, to }: { category: string; to: (name: string) => string }) {
  const nav = useRef<HTMLElement>(null)
  // On a phone the open category can be off the side of the row.
  useEffect(() => {
    const row = nav.current!, link = row.querySelector('[aria-current]')
    if (!link) return
    const { left, width } = link.getBoundingClientRect(), box = row.getBoundingClientRect()
    row.scrollLeft += left - box.left - (box.width - width) / 2
  }, [category])
  return (
    <nav className="category-links" aria-label="Product categories" ref={nav}>
      {['', ...categoryNames].map(name => (
        <Link key={name} to={to(name)} aria-current={category === name ? 'true' : undefined}>{name || 'All'}</Link>
      ))}
    </nav>
  )
}

/** Sorting by price is offered inside one store only: across stores the prices are in different currencies. */
export function StoreCatalog({ endpoint }: { endpoint: ApiPath }) {
  const [params, setParams] = useSearchParams()
  const category = params.get('category') || ''
  const sortValue = params.get('sort')
  const sort = sortValue === 'price_asc' || sortValue === 'price_desc' ? sortValue : 'newest'

  function filter(name: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    return next
  }

  return (
    <section className="page-content" aria-labelledby="products">
      <CategoryLinks category={category} to={name => `?${filter('category', name)}`} />
      <div className="catalog-heading">
        <h2 id="products" tabIndex={-1}>{category || 'All products'}</h2>
        <label>
          Sort by
          <select className="field" value={sort} onChange={event => setParams(filter('sort', event.target.value))}>
            {Object.entries(sorts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      <ProductList endpoint={endpoint} category={category} sort={sort} showStore={false}
        onShowAll={() => setParams(filter('category', ''))} />
    </section>
  )
}

function ProductList({ endpoint, category, sort, showStore, onShowAll }: {
  endpoint: ApiPath; category: string; sort: string; showStore?: boolean; onShowAll?: () => void
}) {
  const [, setParams] = useSearchParams()
  const request = new URLSearchParams({ sort, limit: '24' })
  if (category) request.set('category', category)
  const { items, loading, error, hasMore, loadMore } = useKeyset(`${endpoint}?${request}`, readProductPage)
  return (
    <div className="catalog-results">
      {items.length > 0 && (
        <div className="product-grid">
          {items.map(product => <ProductCard key={product.id} product={product} showStore={showStore} />)}
        </div>
      )}
      {loading && <LoadingShelves label={items.length ? 'Loading more products' : 'Loading products'} count={items.length ? 6 : 24} />}
      {!!error && <LoadError error={error}
        detail={items.length ? 'We could not load more products.' : 'We could not load products.'} onRetry={loadMore} />}
      {!loading && !error && !items.length && (
        <EmptyState message="There are no products to show." actionLabel={category ? 'Show all products' : 'Check again'}
          onAction={() => category ? (onShowAll ? onShowAll() : setParams({})) : void loadMore()} />
      )}
      {hasMore && !error && <button className="button button-outline show-more" type="button" aria-disabled={loading} aria-busy={loading} onClick={loadMore}>Show more</button>}
    </div>
  )
}
