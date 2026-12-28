import { useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router'
import { DataTable, type TableColumn } from '../../components/DataTable'
import { ProductCard } from '../../components/ProductCard'
import { EmptyState, ErrorState, LoadingState } from '../../components/States'
import { sampleCategories, sampleOrders, sampleProducts, sampleStates, sampleStore } from '../../sample/sample-data'

const orderMoney = new Intl.NumberFormat('en', { style: 'currency', currency: sampleStore.currency })
const columns: TableColumn<(typeof sampleOrders)[number]>[] = [
  { id: 'order', heading: 'Order', cell: order => order.id },
  { id: 'customer', heading: 'Customer', cell: order => order.customer },
  { id: 'status', heading: 'Status', cell: order => order.status },
  { id: 'items', heading: 'Items', cell: order => order.items, numeric: true },
  { id: 'total', heading: 'Total', cell: order => orderMoney.format(order.total), numeric: true },
]

export function ThemePage() {
  const addToCart = useOutletContext<() => void>()
  const [params, setParams] = useSearchParams()
  const [sort, setSort] = useState('featured')
  const [retried, setRetried] = useState(false)
  const category = params.get('category')
  const query = (params.get('q') ?? '').toLowerCase()
  const products = sampleProducts.filter(product =>
    (!category || product.category === category) && product.title.toLowerCase().includes(query),
  )

  if (sort === 'price-asc') products.sort((a, b) => a.price - b.price)
  if (sort === 'price-desc') products.sort((a, b) => b.price - a.price)

  function browseProducts() {
    setParams({})
    document.getElementById('products')?.focus()
  }

  return (
    <div className="theme-preview">
      <section aria-labelledby="products">
        <nav className="category-links" aria-label="Product categories">
          {sampleCategories.map(name => (
            <Link key={name} to={`?category=${encodeURIComponent(name)}`} aria-current={name === category ? 'true' : undefined}>
              {name}
            </Link>
          ))}
        </nav>
        <div className="catalog-heading">
          <h2 id="products" tabIndex={-1}>Products</h2>
          <label>
            Sort by
            <select className="field" value={sort} onChange={event => setSort(event.target.value)}>
              <option value="featured">Featured</option>
              <option value="price-asc">Price, low to high</option>
              <option value="price-desc">Price, high to low</option>
            </select>
          </label>
        </div>
        {products.length ? (
          <div className="product-grid">
            {products.map(product => (
              <ProductCard key={product.id} product={product} store={sampleStore} onAddToCart={addToCart} />
            ))}
          </div>
        ) : <EmptyState message={sampleStates.empty} actionLabel="Show all products" onAction={browseProducts} />}
      </section>
      <section className="theme-states" aria-labelledby="states-heading">
        <h2 id="states-heading">Shop states</h2>
        <LoadingState />
        <EmptyState message={sampleStates.empty} actionLabel="Show all products" onAction={browseProducts} />
        {retried ? <p role="status">Sample orders loaded.</p> : (
          <ErrorState {...sampleStates.error} onRetry={() => setRetried(true)} />
        )}
        <ErrorState {...sampleStates.errorWithoutRetry} />
      </section>
      <DataTable caption="Latest orders" columns={columns} rows={sampleOrders} rowKey={order => order.id} />
    </div>
  )
}
