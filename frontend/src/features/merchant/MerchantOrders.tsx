import { useState } from 'react'
import { useParams } from 'react-router'
import { ApiError, sendJson, type ApiPath } from '../../api/client'
import { useKeyset } from '../../api/useKeyset'
import { useLoad } from '../../api/useLoad'
import { usePageTitle } from '../../app/usePageTitle'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { FilterSelect, ListStatus, queryPath, useListFilters } from '../../components/ListControls'
import { LoadError, LoadingState } from '../../components/States'
import { DashboardOrdersTable } from '../orders/DashboardOrdersTable'
import { OrderDetails, statusWords } from '../orders/OrdersPage'
import { useMerchantStore } from './MerchantFrame'
import { orderStatuses, readMerchantOrders, type MerchantOrder, type OrderStatus } from './merchantApi'

export function MerchantOrders() {
  usePageTitle('Orders')
  const { api, base } = useMerchantStore()
  const { params, setFilter } = useListFilters()
  const status = params.get('status') ?? ''
  const page = useKeyset(queryPath(`${api}/orders`, { status }), readMerchantOrders, 'cursor', { keepPrevious: true })

  return <>
    <h1 className="order-heading band-dark">Orders</h1>
    <FilterSelect label="Status" value={status} options={orderStatuses.map(value => [value, statusWords(value)])}
      onChange={value => setFilter('status', value)} />
    {page.items.length > 0 && <DashboardOrdersTable caption="Orders" rows={page.items} ordersPath={`${base}/orders`} />}
    <ListStatus page={page} label="orders" empty="No orders found." />
  </>
}

const nextStatuses: Partial<Record<string, readonly OrderStatus[]>> = {
  pending: ['paid', 'fulfilled', 'cancelled'],
  paid: ['fulfilled', 'cancelled'],
  fulfilled: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: ['refunded'],
}

const actions: Partial<Record<OrderStatus, string>> = {
  paid: 'Mark as paid',
  fulfilled: 'Mark as fulfilled',
  shipped: 'Mark as shipped',
  delivered: 'Mark as delivered',
  cancelled: 'Cancel order',
  refunded: 'Refund order',
}

export function MerchantOrderPage() {
  const { api } = useMerchantStore()
  const { orderId } = useParams()
  const path: ApiPath = `${api}/orders/${orderId}`
  return <OrderEditor key={path} path={path} />
}

function OrderEditor({ path }: { path: ApiPath }) {
  const { store, base } = useMerchantStore()
  const { data, error, loading, reload, replaceData } = useLoad<MerchantOrder>(path)
  const [pending, setPending] = useState(false)
  const [confirm, setConfirm] = useState<'cancelled' | 'refunded'>()
  const [problem, setProblem] = useState('')
  usePageTitle(data?.order.orderNumber ?? 'Order')

  const notFound = error instanceof ApiError && error.status === 404

  async function changeStatus(status: OrderStatus) {
    if (pending) return
    setPending(true)
    setProblem('')
    try {
      replaceData(await sendJson<MerchantOrder>('PATCH', `${path}/status`, { status }))
    } catch (failure) {
      setProblem(failure instanceof Error ? failure.message : 'We could not update this order.')
      if (failure instanceof ApiError && failure.status === 409) reload()
    } finally {
      setPending(false)
    }
  }

  return <>
    {data ? <OrderDetails data={data} store={store.name} productPath={id => `${base}/products/${id}`}
      facts={<><dt>Customer</dt><dd>{data.order.customerName}</dd>
        <dt>Channel</dt><dd>{statusWords(data.order.channel)}</dd></>} />
      : !notFound && <h1 className="order-heading band-dark">Order</h1>}
    {problem && <p role="alert" className="problem">{problem}</p>}
    {loading && <LoadingState label="Loading order" />}
    {!!error && <LoadError error={error} detail="We could not load this order." onRetry={reload} />}
    {data && <div className="management-actions">
      {nextStatuses[data.order.status]?.map(status => <button className={status === 'cancelled' || status === 'refunded' ? 'button button-outline' : 'button'} key={status} type="button" disabled={pending}
        onClick={() => {
          if (status === 'cancelled' || status === 'refunded') setConfirm(status)
          else void changeStatus(status)
        }}>{actions[status]}</button>)}
    </div>}
    <ConfirmDialog danger message={confirm === 'cancelled'
      ? 'The products go back in stock. Any captured payment is refunded.'
      : confirm === 'refunded' ? 'The payment is refunded.' : undefined}
      confirmLabel={confirm ? actions[confirm]! : ''} cancelLabel="Keep order"
      onAnswer={yes => {
        setConfirm(undefined)
        if (yes && confirm) void changeStatus(confirm)
      }} />
  </>
}
