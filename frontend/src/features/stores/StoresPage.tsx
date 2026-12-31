import { useId } from 'react'
import { Link } from 'react-router'
import { apiFetch, type ApiPath } from '../../api/client'
import { useKeyset } from '../../api/useKeyset'
import type { StoreCard } from '../../api/types'
import { usePageTitle } from '../../app/usePageTitle'
import { ProductPhoto } from '../../components/ProductPhoto'
import { EmptyState, LoadError, LoadingShelves } from '../../components/States'
import { photoOf } from '../../photos/photos'

const limit = 24

async function readStores(path: ApiPath, signal: AbortSignal) {
  const items = await apiFetch<StoreCard[]>(path, { signal })
  return { items, nextCursor: items.length === limit ? String(items[items.length - 1].id) : null }
}

function StoreLink({ store }: { store: StoreCard }) {
  const nameId = useId(), emptyId = useId()
  return (
    <Link className="store-link" aria-labelledby={nameId} aria-describedby={store.newest?.length === 0 ? emptyId : undefined} to={`/stores/${encodeURIComponent(store.slug)}`}>
      {store.newest && <span className="store-shelf">
        {store.newest.length ? store.newest.map(product => <ProductPhoto key={product.id} photo={photoOf(product)} />)
          : <span className="shelf"><span className="shelf-space shelf-note" id={emptyId}>No products yet</span></span>}
      </span>}
      <span className="section-name" id={nameId}>{store.name}</span>
      <span className="section-note">Prices in {store.currency}</span>
    </Link>
  )
}

export function StoresPage() {
  usePageTitle('Stores')
  const stores = useKeyset(`/stores?limit=${limit}`, readStores, 'after')
  return (
    <div className="page-content catalog-results">
      <header className="catalog-heading">
        <h1>Stores</h1>
        <p className="muted">Each shelf shows the store's newest products.</p>
      </header>
      {stores.items.length > 0 && <div className="store-grid">{stores.items.map(store => <StoreLink key={store.id} store={store} />)}</div>}
      {stores.loading && <LoadingShelves label={stores.items.length ? 'Loading more stores' : 'Loading stores'} count={6} />}
      {!!stores.error && <LoadError error={stores.error}
        detail={stores.items.length ? 'We could not load more stores.' : 'We could not load stores.'} onRetry={stores.loadMore} />}
      {!stores.loading && !stores.error && !stores.items.length && (
        <EmptyState message="There are no stores to show." actionLabel="Check again" onAction={stores.loadMore} />
      )}
      {stores.hasMore && !stores.error && (
        <button className="button button-outline show-more" type="button" aria-disabled={stores.loading} aria-busy={stores.loading} onClick={stores.loadMore}>Show more</button>
      )}
    </div>
  )
}
