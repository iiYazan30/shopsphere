import { useParams } from 'react-router'
import { useLoad } from '../../api/useLoad'
import type { StoreDetail } from '../../api/types'
import { usePageTitle } from '../../app/usePageTitle'
import { LoadError } from '../../components/States'
import { StoreCatalog } from '../products/ProductsPage'

export function StorePage() {
  const { slug } = useParams<'slug'>()
  const path = `/stores/${encodeURIComponent(slug ?? '')}` as const
  const store = useLoad<StoreDetail>(path)
  usePageTitle(store.data?.name ?? 'Store')

  if (!store.loading && !store.data) {
    return (
      <div className="page-content">
        <LoadError error={store.error} detail="We could not load this store." onRetry={store.reload} />
      </div>
    )
  }

  const products = store.data?.products ?? 0
  return (
    <div className="store-page">
      {store.data ? (
        <header className="band-dark store-band">
          <h1 className="store-name">{store.data.name}</h1>
          <p>{products.toLocaleString('en')} {products === 1 ? 'product' : 'products'}, prices in {store.data.currency}</p>
        </header>
      ) : (
        <div className="band-dark store-band loading-state" role="status">
          <span className="visually-hidden">Loading store</span>
          <div className="store-name" aria-hidden="true" />
          <div className="loading-line loading-line-short" aria-hidden="true" />
        </div>
      )}
      <div hidden={store.loading}>
        <StoreCatalog endpoint={`${path}/products`} />
      </div>
    </div>
  )
}
