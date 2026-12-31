import { Link, useParams, useSearchParams } from 'react-router'
import type { ReactNode } from 'react'
import { apiFetch, type ApiPath } from '../../api/client'
import type { OrderDetail, OrderPage, OrderRow } from '../../api/types'
import { useKeyset } from '../../api/useKeyset'
import { useLoad } from '../../api/useLoad'
import { usePageTitle } from '../../app/usePageTitle'
import { DataTable, type TableColumn } from '../../components/DataTable'
import { OrderTotals } from '../../components/OrderTotals'
import { ProductThumb } from '../../components/ProductThumb'
import { LoadError, LoadingState, NotFound } from '../../components/States'
import { money } from '../../money'
import { countries } from '../account/countries'

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' })

export function OrderDate({ value }: { value: string }) {
  // The database keeps UTC; the page shows the reader's own clock.
  const date = new Date(`${value}Z`)
  return <time dateTime={value}>{Number.isNaN(date.getTime()) ? value : dateFormat.format(date)}</time>
}

export function statusWords(status: string) {
  const words = status.replaceAll('_', ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

const tones: Record<string, string> = {
  pending: 'wait', delivered: 'good', active: 'good', cancelled: 'stop', refunded: 'stop', suspended: 'stop', hidden: 'wait',
}

/** The word says the state; the dot's colour only helps to find it. */
export function StatusBadge({ status }: { status: string }) {
  return <span className="status" data-tone={tones[status]}>{statusWords(status)}</span>
}

function paymentStatus(provider: string, status: string) {
  if (provider === 'cod' && status === 'authorized') return 'Pay on delivery'
  if (status === 'captured') return 'Paid'
  if (status === 'failed') return 'Not paid'
  return statusWords(status)
}

function storePath(slug: string) {
  return `/stores/${encodeURIComponent(slug)}`
}

const columns: TableColumn<OrderRow>[] = [
  { id: 'number', heading: 'Order number', cell: row => <Link className="order-link" to={`/orders/${row.id}`}>{row.orderNumber}</Link> },
  { id: 'date', heading: 'Date', cell: row => <OrderDate value={row.createdAt} /> },
  { id: 'store', heading: 'Store', cell: row => row.storeName },
  { id: 'status', heading: 'Status', cell: row => <StatusBadge status={row.status} /> },
  { id: 'items', heading: 'Products', numeric: true, cell: row => row.itemCount },
  { id: 'total', heading: 'Total', numeric: true, cell: row => money(row.total, row.currency) },
]

function readOrders(path: ApiPath, signal: AbortSignal) {
  return apiFetch<OrderPage>(path, { signal })
}

export function OrdersPage() {
  usePageTitle('My orders')
  const { items, error, loading, hasMore, loadMore } = useKeyset('/my/orders', readOrders)
  return <div className="page-content order-page">
    <h1 className="order-heading band-dark">My orders</h1>
    {items.length > 0 && <DataTable caption="Orders" columns={columns} rows={items} rowKey={row => row.id} />}
    {!items.length && loading && <LoadingState label="Loading orders" />}
    {!!error && <LoadError error={error} detail="We could not load your orders." onRetry={() => void loadMore()} />}
    {!loading && !error && !items.length && <div className="content-state empty-shelf">
      <p role="status">You have no orders yet.</p>
      <Link className="button" to="/products">Browse products</Link>
    </div>}
    {hasMore && !error && <button className="button button-outline show-more" type="button" disabled={loading}
      onClick={() => void loadMore()}>Show more</button>}
  </div>
}

export function OrderDetailPage() {
  const { orderId } = useParams<'orderId'>()
  const [params] = useSearchParams()
  const valid = !!orderId && /^[1-9][0-9]*$/.test(orderId)
  const { data, error, loading, reload } = useLoad<OrderDetail>(valid ? `/my/orders/${orderId}` : null)
  usePageTitle(data?.order.orderNumber ?? 'Order')
  return <div className="page-content order-page">
    {!valid ? <NotFound /> : loading ? <LoadingState label="Loading order" />
      : data ? <OrderDetails data={data} placed={params.get('placed') === '1'}
        store={<Link className="order-link" to={storePath(data.order.storeSlug)}>{data.order.storeName}</Link>} />
        : <LoadError error={error} detail="We could not load this order." onRetry={reload} />}
  </div>
}

type OrderParts = Omit<OrderDetail, 'order'> & {
  order: Omit<OrderDetail['order'], 'itemCount' | 'storeName' | 'storeSlug'>
}

export function OrderDetails({ data, placed, store, facts, productPath = id => `/products/${id}` }: {
  data: OrderParts; placed?: boolean; store: ReactNode; facts?: ReactNode; productPath?: (id: number) => string
}) {
  const { order, items, payments } = data
  const country = countries.find(([code]) => code === order.shippingCountry)?.[1] ?? order.shippingCountry
  return <>
    <h1 className="order-heading band-dark">{order.orderNumber}</h1>
    {placed && <p className="order-placed" role="status"><span className="icon-check" aria-hidden="true" />Thank you. Your order is placed.</p>}
    <div className="cart-layout"><div className="order-main">
    <dl className="order-facts">
      <dt>Status</dt><dd><StatusBadge status={order.status} /></dd>
      <dt>Date</dt><dd><OrderDate value={order.createdAt} /></dd>
      <dt>Store</dt><dd>{store}</dd>
      {facts}
      <dt>Shipping address</dt><dd>{order.shippingCity}, {country}</dd>
    </dl>
    <ul className="order-lines" aria-label="Order items">
      {items.map(item => <li className="order-line" key={item.productId}>
        <div className="order-line-product">
          <ProductThumb id={item.productId} title={item.title} />
          <div>
            <Link className="order-link" to={productPath(item.productId)}>{item.title}</Link>
            <p className="number">{item.quantity} × {money(item.unitPrice, order.currency)}</p>
          </div>
        </div>
        <p className="number">{money(item.lineTotal, order.currency)}</p>
      </li>)}
    </ul>
    </div><div className="order-side panel">
    <section className="order-summary" aria-label="Order totals">
      <OrderTotals {...order} />
    </section>
    <section aria-labelledby="order-payment">
      <h2 id="order-payment">Payment</h2>
      {payments.length ? <ul className="payment-list">
        {payments.map((payment, index) => <li key={index}>
          {payment.provider === 'cod' ? 'Cash on delivery' : payment.provider === 'card' ? 'Card' : statusWords(payment.provider)}
          {' · '}{paymentStatus(payment.provider, payment.status)}
        </li>)}
      </ul> : <p>Payment details are unavailable.</p>}
    </section>
    </div></div>
  </>
}
