import { Link } from 'react-router'
import { useLoad } from '../../api/useLoad'
import { usePageTitle } from '../../app/usePageTitle'
import { LoadError, LoadingState } from '../../components/States'
import { money } from '../../money'
import { ProductThumb } from '../../components/ProductThumb'
import { DashboardOrdersTable } from '../orders/DashboardOrdersTable'
import { statusWords } from '../orders/OrdersPage'
import { useMerchantStore } from './MerchantFrame'
import { type Dashboard, type MerchantOrderRow, type MerchantProduct } from './merchantApi'
import { SalesChart } from './SalesChart'

const percent = new Intl.NumberFormat('en', { style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 1 })

function SalesMoney({ amount, currency }: { amount: number; currency: string }) {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).formatToParts(amount)
    .map((part, index) => part.type === 'currency'
      ? <span key={index} className="currency">{part.value}</span>
      : part.value)
}

export function MerchantOverview() {
  const { api, base, store } = useMerchantStore()
  const dashboard = useLoad<Dashboard>(`${api}/dashboard`)
  const low = useLoad<{ items: MerchantProduct[] }>(`${api}/products?lowStock=true&limit=5`)
  const latest = useLoad<{ items: MerchantOrderRow[] }>(`${api}/orders?limit=10`)
  usePageTitle(`${store.name} overview`)

  const data = dashboard.data
  const statuses = data?.statuses ?? []
  const max = Math.max(1, ...statuses.map(row => row.orders))
  return <>
    <section className="order-heading band-dark sales-band" aria-labelledby="sales-heading">
      <h1 id="sales-heading">Total sales · Last 30 days</h1>
      {data && <>
        <p className="figure-hero number"><SalesMoney amount={data.revenue} currency={data.currency} /></p>
        <dl className="sales-figures">
          <div><dt>Orders</dt><dd className="figure number">{data.orders.toLocaleString('en')}</dd></div>
          <div><dt>Average order</dt><dd className="figure number"><SalesMoney amount={data.averageOrder} currency={data.currency} /></dd></div>
          <div><dt>Change against the 30 days before</dt><dd>{data.previousRevenue === 0
            ? 'No sales in the 30 days before'
            : <span className="figure number">{percent.format((data.revenue - data.previousRevenue) / data.previousRevenue)}</span>}</dd></div>
        </dl>
        {data.days.some(day => day.revenue > 0)
          ? <SalesChart key={store.id} days={data.days} currency={data.currency} />
          : <p>There were no sales in the last 30 days.</p>}
        <p className="sales-note">Days are in UTC.</p>
      </>}
    </section>
    {dashboard.loading && <LoadingState label="Loading overview" />}
    {!!dashboard.error && <LoadError error={dashboard.error} detail="We could not load the overview." onRetry={dashboard.reload} />}
    <div className="dashboard-columns">
      {!dashboard.error && <section>
        <h2>Orders by status</h2>
        {data && (statuses.length ? <ul className="dashboard-list">
          {statuses.map(row => <li key={row.status} className="dashboard-status">
            <span>{statusWords(row.status)}</span>
            <span className="status-track" aria-hidden="true"><span
              className={row.status === 'cancelled' || row.status === 'refunded' ? 'status-bar status-bar-red' : 'status-bar'}
              style={{ width: `${100 * row.orders / max}%` }} /></span>
            <span className="number">{row.orders.toLocaleString('en')}</span>
          </li>)}
        </ul> : <p>No orders in the last 30 days.</p>)}
      </section>}
      {!dashboard.error && <section>
        <h2>Best sellers</h2>
        {data && (data.topProducts.length ? <ul className="dashboard-list">
          {data.topProducts.map(product => <li key={product.productId}>
            <div className="order-line-product">
              <ProductThumb id={product.productId} title={product.title} category={product.category} />
              <Link to={`${base}/products/${product.productId}`}>{product.title}</Link>
            </div>
            <span className="number">{money(product.revenue, data.currency)}</span>
          </li>)}
        </ul> : <p>No best sellers in the last 30 days.</p>)}
      </section>}
      <section>
        <h2>Running low</h2>
        {data && <p>{data.lowStock} {data.lowStock === 1 ? 'product' : 'products'} running low.</p>}
        {low.loading && <LoadingState label="Loading low stock products" />}
        {!!low.error && <LoadError error={low.error} detail="We could not load low stock products." onRetry={low.reload} />}
        {!!low.data?.items.length && <ul className="dashboard-list">
          {low.data.items.slice(0, 5).map(product => <li key={product.id}>
            <div className="order-line-product">
              <ProductThumb id={product.id} title={product.title} category={product.category} />
              <Link to={`${base}/products/${product.id}`}>{product.title}</Link>
            </div>
            <span className="number">{product.stockQty} left</span>
          </li>)}
        </ul>}
        <Link to={`${base}/products?lowStock=true`}>View low stock products</Link>
      </section>
    </div>
    <section className="dashboard-latest">
      <h2>Latest orders</h2>
      {latest.loading && <LoadingState label="Loading latest orders" />}
      {!!latest.error && <LoadError error={latest.error} detail="We could not load the latest orders." onRetry={latest.reload} />}
      {latest.data && (latest.data.items.length
        ? <DashboardOrdersTable caption="Latest orders" rows={latest.data.items.slice(0, 10)} ordersPath={`${base}/orders`} />
        : <p>No orders yet.</p>)}
      <Link to={`${base}/orders`}>View all orders</Link>
    </section>
  </>
}
