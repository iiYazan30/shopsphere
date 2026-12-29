import { useState, type FormEvent } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate, useOutletContext, useParams } from 'react-router'
import { sendJson, type ApiPath } from '../../api/client'
import { useLoad } from '../../api/useLoad'
import { usePageTitle } from '../../app/usePageTitle'
import { LoadError, LoadingState, NotFound } from '../../components/States'
import { currencies, merchantStores, type MerchantStore } from './merchantApi'
import { useFormErrors } from './useFormErrors'

type Stores = { stores: MerchantStore[]; addStore: (store: MerchantStore) => void }

export function MerchantStores() {
  const { data, error, loading, reload, replaceData } = useLoad<MerchantStore[]>(merchantStores)
  return <div className="page-content order-page management-page">
    {loading ? <><h1 className="order-heading band-dark">My stores</h1><LoadingState label="Loading stores" /></>
      : data ? <Outlet context={{ stores: data, addStore: (store: MerchantStore) => replaceData([...data, store]) } satisfies Stores} />
        : <><h1 className="order-heading band-dark">My stores</h1><LoadError error={error} detail="We could not load your stores." onRetry={reload} /></>}
  </div>
}

export function MerchantIndex() {
  const { stores } = useOutletContext<Stores>()
  return stores.length ? <Navigate to={`/merchant/${stores[0].id}`} replace /> : <OpenStore first />
}

export function OpenStore({ first = false }: { first?: boolean }) {
  const { addStore } = useOutletContext<Stores>()
  const navigate = useNavigate()
  const fields = useFormErrors()
  const [pending, setPending] = useState(false)
  usePageTitle('Open a store')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    fields.clear()
    setPending(true)
    try {
      const store = await sendJson<MerchantStore>('POST', merchantStores, {
        name: String(form.get('name')).trim(), currency: form.get('currency'),
      })
      addStore(store)
      void navigate(`/merchant/${store.id}`, { replace: true })
    } catch (error) {
      fields.report(error)
    } finally {
      setPending(false)
    }
  }

  return <>
    <h1 className="order-heading band-dark">Open a store</h1>
    {first && <p role="status">You have no stores yet.</p>}
    {fields.alert}
    <form className="account-form" ref={fields.form} onSubmit={submit}>
      <div className="account-field">
        <label htmlFor={fields.field('name').id}>Name</label>
        <input className="field" {...fields.field('name')} required maxLength={100} />
        {fields.message('name')}
      </div>
      <div className="account-field">
        <label htmlFor={fields.field('currency').id}>Currency</label>
        <select className="field" {...fields.field('currency')} defaultValue="" required>
          <option value="" disabled>Choose a currency</option>
          {currencies.map(currency => <option key={currency}>{currency}</option>)}
        </select>
        {fields.message('currency')}
      </div>
      <button className="button" type="submit" disabled={pending}>Open a store</button>
    </form>
  </>
}

type StoreFrame = { store: MerchantStore; base: string; api: ApiPath }

export function useMerchantStore() {
  return useOutletContext<StoreFrame>()
}

export function MerchantFrame() {
  const { stores } = useOutletContext<Stores>()
  const { storeId } = useParams()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const store = stores.find(item => String(item.id) === storeId)
  if (!store) return <NotFound />

  const base = `/merchant/${store.id}`
  const section = pathname.split('/')[3]
  const suffix = section === 'products' || section === 'orders' ? `/${section}` : ''
  return <>
    <div className="merchant-toolbar">
      <nav aria-label="Merchant">
        <NavLink to={base} end>Overview</NavLink>
        <NavLink to={`${base}/orders`}>Orders</NavLink>
        <NavLink to={`${base}/products`}>Products</NavLink>
      </nav>
      {stores.length >= 2 ? <label className="list-field">Store
        <select className="field" value={store.id} onChange={event => void navigate(`/merchant/${event.target.value}${suffix}`)}>
          {stores.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label> : <p>{store.name}</p>}
      <Link to="/merchant/new">Open another store</Link>
    </div>
    {store.status === 'suspended' && <p role="status">This store is suspended. Shoppers cannot see it.</p>}
    <Outlet context={{ store, base, api: `${merchantStores}/${store.id}` } satisfies StoreFrame} />
  </>
}
