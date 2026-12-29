import { useMemo } from 'react'
import { Link } from 'react-router'
import { apiFetch, type ApiPath } from '../../api/client'
import { useKeyset } from '../../api/useKeyset'
import type { Store } from '../../api/types'
import { usePageTitle } from '../../app/usePageTitle'
import { EmptyState, LoadError, LoadingState } from '../../components/States'
import { Stitched } from '../../theme/Stitched.jsx'
import { storePattern } from '../../theme/stitch.js'

const limit = 24

async function readStores(path: ApiPath, signal: AbortSignal) {
  const items = await apiFetch<Store[]>(path, { signal })
  return { items, nextCursor: items.length === limit ? String(items[items.length - 1].id) : null }
}

export function StoreGrid({ stores }: { stores: Store[] }) {
  return <div className="product-grid">{stores.map(store => <StoreLink key={store.id} store={store} />)}</div>
}

function StoreLink({ store }: { store: Store }) {
  const art = useMemo(() => storePattern(store.id), [store.id])
  return (
    <Link className="store-link" to={`/stores/${encodeURIComponent(store.slug)}`}>
      <Stitched art={art} cover className="store-art" />
      <span>{store.name}</span>
    </Link>
  )
}

export function StoresPage() {
  usePageTitle('Stores')
  const stores = useKeyset(`/stores?limit=${limit}`, readStores, 'after')
  return (
    <div className="page-content catalog-results">
      <h1>Stores</h1>
      {stores.items.length > 0 && <StoreGrid stores={stores.items} />}
      {stores.loading && <LoadingState label={stores.items.length ? 'Loading more stores' : 'Loading stores'} />}
      {!!stores.error && <LoadError error={stores.error}
        detail={stores.items.length ? 'We could not load more stores.' : 'We could not load stores.'} onRetry={stores.loadMore} />}
      {!stores.loading && !stores.error && !stores.items.length && (
        <EmptyState message="There are no stores to show." actionLabel="Check again" onAction={stores.loadMore} />
      )}
      {stores.hasMore && !stores.error && (
        <button className="button" type="button" disabled={stores.loading} onClick={stores.loadMore}>Show more</button>
      )}
    </div>
  )
}
