import { useParams } from 'react-router'
import { useLoad } from '../../api/useLoad'
import type { StoreDetail } from '../../api/types'
import { usePageTitle } from '../../app/usePageTitle'
import { LoadError } from '../../components/States'
import { StoreBand } from '../../components/StoreBand'
import { ProductCatalog } from '../products/ProductsPage'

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
        <StoreBand store={store.data} description={`${products.toLocaleString('en')} ${products === 1 ? 'product' : 'products'}`}
          productsHref="#products" />
      ) : (
        <div className="band-dark store-band loading-state" role="status">
          <span className="visually-hidden">Loading store</span>
          <div className="store-band-copy" aria-hidden="true">
            <div className="store-name" />
            <div className="loading-line loading-line-short" />
            <div className="loading-line" />
          </div>
          <div className="store-band-art" />
        </div>
      )}
      <div hidden={store.loading}>
        <ProductCatalog endpoint={`${path}/products`} inStore />
      </div>
    </div>
  )
}
