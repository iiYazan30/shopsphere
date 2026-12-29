import { Link, useNavigate } from 'react-router'
import type { Category, ProductPage, Store } from '../../api/types'
import { useLoad } from '../../api/useLoad'
import { usePageTitle } from '../../app/usePageTitle'
import { ProductCard } from '../../components/ProductCard'
import { EmptyState, LoadError, LoadingState } from '../../components/States'
import { StoreBand } from '../../components/StoreBand'
import { StoreGrid } from '../stores/StoresPage'

const marketplace = { id: 1, name: 'ShopSphere' }

export function HomePage() {
  usePageTitle('Home')
  const categories = useLoad<Category[]>('/categories')
  const products = useLoad<ProductPage>('/products?sort=newest&limit=8')
  const stores = useLoad<Store[]>('/stores?limit=8')
  const navigate = useNavigate()
  const total = categories.data?.reduce((sum, category) => sum + category.products, 0)

  return (
    <>
      <StoreBand store={marketplace} description={total === undefined ? undefined
        : `${total.toLocaleString('en')} ${total === 1 ? 'product' : 'products'} from independent stores`}
        productsHref="/products" />
      <div className="page-content page-sections">
        {categories.loading && <LoadingState label="Loading categories" />}
        {!!categories.error && <LoadError error={categories.error} detail="We could not load categories." onRetry={categories.reload} />}
        {categories.data && (categories.data.length > 0 ? (
          <nav className="category-links" aria-label="Product categories">
            {categories.data.map(({ name }) => (
              <Link key={name} to={`/products?category=${encodeURIComponent(name)}`}>{name}</Link>
            ))}
          </nav>
        ) : <EmptyState message="There are no categories to show." actionLabel="Check again" onAction={categories.reload} />)}
        <section className="catalog-results" aria-labelledby="new-products">
          <h2 id="new-products">New products</h2>
          {products.loading && <LoadingState />}
          {!!products.error && <LoadError error={products.error} detail="We could not load new products." onRetry={products.reload} />}
          {products.data && (products.data.items.length > 0
            ? <div className="product-grid">{products.data.items.map(product => <ProductCard key={product.id} product={product} />)}</div>
            : <EmptyState message="There are no new products to show." actionLabel="Browse products" onAction={() => void navigate('/products')} />)}
        </section>
        <section className="catalog-results" aria-labelledby="home-stores">
          <div className="section-heading">
            <h2 id="home-stores">Stores</h2>
            <Link to="/stores">View all stores</Link>
          </div>
          {stores.loading && <LoadingState label="Loading stores" />}
          {!!stores.error && <LoadError error={stores.error} detail="We could not load stores." onRetry={stores.reload} />}
          {stores.data && (stores.data.length > 0 ? <StoreGrid stores={stores.data} />
            : <EmptyState message="There are no stores to show." actionLabel="Check again" onAction={stores.reload} />)}
        </section>
      </div>
    </>
  )
}
