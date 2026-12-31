import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ApiError, apiFetch, type ApiPath } from '../../api/client'
import { useKeyset } from '../../api/useKeyset'
import { useLoad } from '../../api/useLoad'
import type { Category, Product } from '../../api/types'
import { usePageTitle } from '../../app/usePageTitle'
import { ProductCard } from '../../components/ProductCard'
import { SectionShelf } from '../../components/SectionShelf'
import { ErrorState, LoadingShelves } from '../../components/States'
import { typesOf } from '../../photos/photos'
import { sectionPath } from '../../wall/sections'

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
      <p>Enter a product, category or store name in the search box above, or open a shelf.</p>
      <SectionShelf label="Product categories" sections={Object.keys(typesOf).map(name => ({
        name, type: typesOf[name][0], to: sectionPath(name),
        note: categories.data?.find(item => item.name === name)?.products.toLocaleString('en') ?? '\u00a0',
      }))} />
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
  const wide = useWideScreen()
  const panel = useRef<HTMLDetailsElement>(null)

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
  const status = useRef<HTMLParagraphElement>(null)
  const applied = useRef<HTMLUListElement>(null)
  const focusIndex = useRef<number | null>(null)
  const empty = !results.loading && !results.error && !results.items.length && !results.hasMore
  const count = total === undefined ? '' : total === 1 ? '1 result' : `${total.toLocaleString('en')} results`
  const price = min && max ? `${min} to ${max}` : min ? `From ${min}` : max ? `Up to ${max}` : ''
  const chips = [
    { key: 'category', label: category, remove: { category: '' } },
    { key: 'stock', label: inStock === 'true' ? 'In stock only' : '', remove: { inStock: '' } },
    { key: 'currency', label: currency, remove: { currency: '', minPrice: '', maxPrice: '', sort: '' } },
    { key: 'store', label: storeId && (results.items[0]?.storeName ?? 'One store'), remove: { storeId: '' } },
    { key: 'price', label: price && `${price} ${currency}`, remove: { minPrice: '', maxPrice: '' } },
  ].filter(chip => chip.label)

  useEffect(() => {
    if (focusIndex.current === null) return
    const buttons = applied.current?.querySelectorAll<HTMLButtonElement>('.chip')
    const next = buttons?.[focusIndex.current] ?? buttons?.[buttons.length - 1]
    const target = next ?? status.current
    target?.focus()
    focusIndex.current = null
  }, [params])

  function clearFilters() {
    setParams({ q: query })
    status.current?.focus()
  }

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

  const filterCount = chips.length
  const priceHint = currency ? '' : ' (choose a currency)'

  return (
    <div className="search-layout">
      <details className="search-panel" ref={panel} open={wide}>
        <summary><span>Filters{filterCount > 0 && ` (${filterCount})`}</span></summary>
        <div className="search-filters">
          <nav className="search-categories" aria-label="Product categories">
            <h2>Category</h2>
            <Link preventScrollReset to={{ search: change({ category: '' }).toString() }} aria-current={!category ? 'true' : undefined}>All</Link>
            {categories.map(({ name, products }) => (
              <Link key={name} preventScrollReset to={{ search: change({ category: name }).toString() }}
                aria-current={category === name ? 'true' : undefined}>{name} <span className="number">({products})</span></Link>
            ))}
          </nav>
          <label className="search-stock">
            <input type="checkbox" checked={inStock === 'true'}
              onChange={event => setParams(change({ inStock: event.target.checked ? 'true' : '' }))} />
            In stock only
          </label>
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
          {!currency && <p className="muted" id="search-price-hint">Choose a currency to filter or sort by price.</p>}
          <form className="search-prices" onSubmit={applyPrices}>
            <label>Min price<input className="field" type="number" min="0" step="0.01" disabled={!currency}
              value={minDraft} onChange={event => setMinDraft(event.target.value)} /></label>
            <label>Max price<input className="field" type="number" min={minDraft || '0'} step="0.01" disabled={!currency}
              value={maxDraft} onChange={event => setMaxDraft(event.target.value)} /></label>
            <button className="button button-outline" type="submit" disabled={!currency}>Apply prices</button>
          </form>
          <button className="button show-results" type="button" onClick={() => {
            if (panel.current) panel.current.open = false
            status.current?.focus()
          }}>
            {results.loading || !count ? 'Show results' : `Show ${count}`}
          </button>
        </div>
      </details>
      <div className="catalog-results">
        <div className="search-bar">
          <p role="status" ref={status} tabIndex={-1}>
            {results.loading ? !!results.items.length && !results.hasMore && 'Updating results'
              : count}
          </p>
          {!empty && <label>
            Sort by
            <select className="field" value={sort} aria-describedby={!currency ? 'search-price-hint' : undefined}
              onChange={event => setParams(change({ sort: event.target.value === 'relevance' ? '' : event.target.value }))}>
              <option value="relevance">Relevance</option>
              <option value="price_asc" disabled={!currency}>Price, low to high{priceHint}</option>
              <option value="price_desc" disabled={!currency}>Price, high to low{priceHint}</option>
            </select>
          </label>}
        </div>
        {filterCount > 0 && (
          <ul className="applied-filters" aria-label="Applied filters" ref={applied}>
            {chips.map(({ key, label, remove }, index) => (
              <li key={key}>
                <button className="chip" type="button" aria-label={`Remove filter: ${label}`} onClick={() => {
                  focusIndex.current = index
                  setParams(change(remove))
                }}>
                  {label}<span className="chip-x" aria-hidden="true" />
                </button>
              </li>
            ))}
            <li><button className="button button-quiet" type="button" onClick={clearFilters}>Clear all</button></li>
          </ul>
        )}
        {results.items.length > 0 && (
          <div className="product-grid">
            {results.items.map(product => <ProductCard key={product.id} product={product} />)}
          </div>
        )}
        {results.loading && (!results.items.length || results.hasMore) &&
          <LoadingShelves label={results.hasMore ? 'Loading more products' : 'Loading search results'} count={results.hasMore ? 4 : 24} />}
        {!!results.error && <ErrorState detail={results.error instanceof ApiError && results.error.status === 503
          ? results.error.message : 'We could not load search results.'} onRetry={results.loadMore} />}
        {empty && (
          <div className="content-state empty-shelf">
            <h2>No products match your search</h2>
            <p>Check the spelling, or try a more general word.</p>
            {filterCount > 0 && <button className="button" type="button" onClick={clearFilters}>Clear filters</button>}
            <Link className={filterCount ? 'button button-outline' : 'button'} to="/products">Browse products</Link>
          </div>
        )}
        {results.hasMore && !results.error &&
          <button className="button button-outline show-more" type="button" aria-disabled={results.loading} onClick={results.loadMore}>Show more</button>}
      </div>
    </div>
  )
}

/** Wide screens show the filters beside the results; narrow ones fold them. */
function useWideScreen() {
  const query = '(min-width: 900px)'
  const [wide, setWide] = useState(() => window.matchMedia?.(query).matches ?? true)
  useEffect(() => {
    const media = window.matchMedia?.(query)
    if (!media) return
    const update = () => setWide(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return wide
}
