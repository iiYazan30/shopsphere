import { useParams } from 'react-router'
import { useLoad } from '../../api/useLoad'
import type { StoreDetail } from '../../api/types'
import { usePageTitle } from '../../app/usePageTitle'
import { LoadError, LoadingState } from '../../components/States'
import { StoreBand } from '../../components/StoreBand'
import { ProductCatalog } from '../products/ProductsPage'

export function StorePage() {
  const { slug } = useParams<'slug'>()
  const path = `/stores/${encodeURIComponent(slug ?? '')}` as const
  const store = useLoad<StoreDetail>(path)
  usePageTitle(store.data?.name ?? 'Store')

  if (!store.data) {
    return (
      <div className="page-content">
        {store.loading ? <LoadingState label="Loading store" />
          : <LoadError error={store.error} detail="We could not load this store." onRetry={store.reload} />}
      </div>
    )
  }

  const { products } = store.data
  return (
    <>
      <StoreBand store={store.data} description={`${products.toLocaleString('en')} ${products === 1 ? 'product' : 'products'}`}
        productsHref="#products" />
      <ProductCatalog endpoint={`${path}/products`} inStore />
    </>
  )
}
