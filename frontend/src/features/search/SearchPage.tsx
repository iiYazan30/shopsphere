import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ApiError, apiFetch, type ApiPath } from '../../api/client'
import { useKeyset } from '../../api/useKeyset'
import { useLoad } from '../../api/useLoad'
import type { Category, Product } from '../../api/types'
import { usePageTitle } from '../../app/usePageTitle'
import { ProductCard } from '../../components/ProductCard'
import { ErrorState, LoadError, LoadingState } from '../../components/States'

type Facets = {
  total: number
  categories: Category[]
  currencies: { code: string; products: number }[]
}
type SearchResponse = Facets & { items: Product[]; nextCursor: string | null }

const filters = ['category', 'storeId', 'currency', 'minPrice', 'maxPrice', 'inStock', 'sort'] as const

async function readSearchPage(path: ApiPath, signal: AbortSignal) {
  const { items, nextCursor, ...meta } = await apiFetch<SearchResponse>(path, { signal })
  return { items, nextCursor, meta }
}

export function SearchPage() {
  const [params] = useSearchParams()
  const query = params.get('q')?.trim() ?? ''
  const heading = query ? `Results for "${query}"` : 'Search products'
  usePageTitle(heading)

  return (
    <section className="page-content search-page" aria-labelledby="search-heading">
      <h1 id="search-heading">{heading}</h1>
      {query ? <SearchResults query={query} /> : <SearchPrompt />}
    </section>
  )
}

function SearchPrompt() {
  const categories = useLoad<Category[]>('/categories')
  return (
    <>
      <p>Enter a product, category or store name in the search box above.</p>
      {categories.loading && <LoadingState label="Loading categories" />}
      {!!categories.error && <LoadError error={categories.error} detail="We could not load categories." onRetry={categories.reload} />}
      {categories.data && (
        <nav className="category-links" aria-label="Product categories">
          {categories.data.map(({ name, products }) => (
            <Link key={name} to={`/products?${new URLSearchParams({ category: name })}`}>{name} ({products})</Link>
          ))}
        </nav>
      )}
    </>
  )
}

function SearchResults({ query }: { query: string }) {
  const [params, setParams] = useSearchParams()
  const category = params.get('category') ?? ''
  const currency = params.get('currency') ?? ''
  const inStock = params.get('inStock') ?? ''
  const priceSort = params.get('sort')
  const sort = currency && (priceSort === 'price_asc' || priceSort === 'price_desc') ? priceSort : 'relevance'
  const min = currency ? params.get('minPrice') ?? '' : ''
  const max = currency ? params.get('maxPrice') ?? '' : ''
  const [minDraft, setMinDraft] = useState(min)
  const [maxDraft, setMaxDraft] = useState(max)

  useEffect(() => {
    setMinDraft(min)
    setMaxDraft(max)
  }, [currency, min, max])

  const request = new URLSearchParams({ q: query, limit: '24' })
  const storeId = params.get('storeId') ?? ''
  for (const [name, value] of Object.entries({
    category, currency, storeId, minPrice: min, maxPrice: max, inStock, sort: sort === 'relevance' ? '' : sort,
  })) {
    if (value) request.set(name, value)
  }
  const results = useKeyset(`/search?${request}`, readSearchPage, 'cursor', { keepPrevious: true })
  const { categories: facets = [], currencies = [], total } = results.meta ?? {}
  const categories = category && !facets.some(item => item.name === category)
    ? [...facets, { name: category, products: 0 }]
    : facets
  const hasFilters = filters.some(name => params.has(name))

  function change(values: Partial<Record<typeof filters[number], string>>) {
    const next = new URLSearchParams(params)
    for (const [name, value] of Object.entries(values)) {
      if (value) next.set(name, value)
      else next.delete(name)
    }
    return next
  }

  function applyPrices(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (currency) setParams(change({ minPrice: minDraft, maxPrice: maxDraft }))
  }

  return (
    <>
      <p role="status">
        {!results.loading && total !== undefined && (total === 1 ? '1 result' : `${total.toLocaleString()} results`)}
      </p>
      <nav className="category-links" aria-label="Product categories">
        <Link preventScrollReset to={{ search: change({ category: '' }).toString() }} aria-current={!category ? 'true' : undefined}>All</Link>
        {categories.map(({ name, products }) => (
          <Link key={name} preventScrollReset to={{ search: change({ category: name }).toString() }}
            aria-current={category === name ? 'true' : undefined}>{name} ({products})</Link>
        ))}
      </nav>
      <div className="search-filters">
        <label>
          Currency
          <select className="field" value={currency} onChange={event => {
            const value = event.target.value
            setParams(change({ currency: value, minPrice: '', maxPrice: '', sort: value && sort !== 'relevance' ? sort : '' }))
          }}>
            <option value="">All currencies</option>
            {currency && !currencies.some(item => item.code === currency) && <option value={currency}>{currency}</option>}
            {currencies.map(({ code, products }) => <option key={code} value={code}>{code} ({products})</option>)}
          </select>
        </label>
        <form className="search-prices" onSubmit={applyPrices}>
          <label>Min price<input className="field" type="number" min="0" step="0.01" disabled={!currency}
            value={minDraft} onChange={event => setMinDraft(event.target.value)} /></label>
          <label>Max price<input className="field" type="number" min={minDraft || '0'} step="0.01" disabled={!currency}
            value={maxDraft} onChange={event => setMaxDraft(event.target.value)} /></label>
          <button className="button" type="submit" disabled={!currency}>Apply prices</button>
        </form>
        <label className="search-stock">
          <input type="checkbox" checked={inStock === 'true'}
            onChange={event => setParams(change({ inStock: event.target.checked ? 'true' : '' }))} />
          In stock only
        </label>
        <label>
          Sort by
          <select className="field" value={sort} aria-describedby={!currency ? 'search-price-hint' : undefined}
            onChange={event => setParams(change({ sort: event.target.value === 'relevance' ? '' : event.target.value }))}>
            <option value="relevance">Relevance</option>
            {currency && <>
              <option value="price_asc">Price, low to high</option>
              <option value="price_desc">Price, high to low</option>
            </>}
          </select>
        </label>
        <button className="button button-outline" type="button" aria-disabled={!hasFilters}
          onClick={() => { if (hasFilters) setParams({ q: query }) }}>Clear filters</button>
      </div>
      {!currency && <p className="muted" id="search-price-hint">Choose a currency to compare prices.</p>}
      <div className="catalog-results">
        {results.items.length > 0 && (
          <div className="product-grid">
            {results.items.map(product => <ProductCard key={product.id} product={product} />)}
          </div>
        )}
        {results.loading && <LoadingState label={results.hasMore ? 'Loading more products' : 'Loading search results'} />}
        {!!results.error && <ErrorState detail={results.error instanceof ApiError && results.error.status === 503
          ? results.error.message : 'We could not load search results.'} onRetry={results.loadMore} />}
        {!results.loading && !results.error && !results.items.length && !results.hasMore && (
          <div className="content-state">
            <p>No products match your search.</p>
            <Link className="button" to="/products">Browse products</Link>
          </div>
        )}
        {results.hasMore && !results.error &&
          <button className="button" type="button" disabled={results.loading} onClick={results.loadMore}>Show more</button>}
      </div>
    </>
  )
}
