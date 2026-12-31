import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError, sendJson, type ApiPath } from '../../api/client'
import { useKeyset } from '../../api/useKeyset'
import { useLoad } from '../../api/useLoad'
import { usePageTitle } from '../../app/usePageTitle'
import { DataTable, type TableColumn } from '../../components/DataTable'
import { FilterSelect, ListStatus, queryPath, useListFilters } from '../../components/ListControls'
import { ProductThumb } from '../../components/ProductThumb'
import { LoadError, LoadingState } from '../../components/States'
import { money } from '../../money'
import { StatusBadge } from '../orders/OrdersPage'
import { useMerchantStore } from './MerchantFrame'
import { categories, readMerchantProducts, type MerchantProduct } from './merchantApi'
import { useFormErrors } from './useFormErrors'

export function MerchantProducts() {
  usePageTitle('Products')
  const { api, base, store } = useMerchantStore()
  const { params, setFilter } = useListFilters()
  const category = params.get('category') ?? ''
  const status = params.get('status') ?? ''
  const lowStock = params.get('lowStock') === 'true'
  const path = queryPath(`${api}/products`, { category, status, lowStock: lowStock ? 'true' : '' })
  const page = useKeyset(path, readMerchantProducts, 'cursor', { keepPrevious: true })
  const columns: TableColumn<MerchantProduct>[] = [
    { id: 'title', heading: 'Product', cell: row => <div className="order-line-product">
      <ProductThumb id={row.id} title={row.title} />
      <Link to={`${base}/products/${row.id}`}>{row.title}</Link>
    </div> },
    { id: 'sku', heading: 'SKU', cell: row => row.sku },
    { id: 'category', heading: 'Category', cell: row => row.category },
    { id: 'price', heading: 'Price', numeric: true, cell: row => money(row.price, store.currency) },
    { id: 'stock', heading: 'Stock', numeric: true, cell: row => row.stockQty },
    { id: 'status', heading: 'Status', cell: row => <StatusBadge status={row.active ? 'active' : 'hidden'} /> },
  ]

  return <>
    <h1 className="order-heading band-dark">Products</h1>
    <div className="management-filters">
      <FilterSelect label="Category" value={category} options={categories.map(value => [value, value])}
        onChange={value => setFilter('category', value)} />
      <FilterSelect label="Status" value={status} options={[[ 'active', 'Active' ], [ 'hidden', 'Hidden' ]]}
        onChange={value => setFilter('status', value)} />
      <label className="check-label"><input type="checkbox" checked={lowStock}
        onChange={event => setFilter('lowStock', event.target.checked ? 'true' : '')} /> Low stock only</label>
      <Link className="button" to={`${base}/products/new`}>Add product</Link>
    </div>
    {page.items.length > 0 && <DataTable caption="Products" columns={columns} rows={page.items} rowKey={row => row.id} />}
    <ListStatus page={page} label="products" empty="No products found." />
  </>
}

export function MerchantProductPage({ create = false }: { create?: boolean }) {
  const { api } = useMerchantStore()
  const { productId } = useParams()
  const path: ApiPath = create ? `${api}/products` : `${api}/products/${productId}`
  return <ProductEditor key={path} path={path} create={create} />
}

function ProductEditor({ path, create }: { path: ApiPath; create: boolean }) {
  const { base, store } = useMerchantStore()
  const navigate = useNavigate()
  const { data, loading, error, reload, replaceData } = useLoad<MerchantProduct>(create ? null : path)
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState(false)
  const fields = useFormErrors()
  const stockFields = useFormErrors()
  const heading = create ? 'Add product' : data?.title ?? 'Product'
  usePageTitle(heading)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    const price = String(form.get('price')).trim()
    fields.clear()
    setSaved(false)
    if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(price) || Number(price) < 0.01 || Number(price) >= 100_000_000) {
      fields.setErrors({ price: 'Enter a price from 0.01 to 99999999.99 with up to two decimal places.' })
      return
    }

    const product = { title: String(form.get('title')).trim(), category: form.get('category'), price: Number(price) }
    const body = create
      ? { ...product, sku: String(form.get('sku')).trim(), stockQty: Number(form.get('stockQty')) }
      : { ...product, active: form.has('active') }
    setPending(true)
    try {
      const updated = await sendJson<MerchantProduct>(create ? 'POST' : 'PUT', path, body)
      if (create) void navigate(`${base}/products/${updated.id}`, { replace: true })
      else {
        replaceData(updated)
        setSaved(true)
      }
    } catch (failure) {
      fields.report(failure)
    } finally {
      setPending(false)
    }
  }

  async function changeStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    const amount = Number(new FormData(form).get('change'))
    stockFields.clear()
    if (!Number.isInteger(amount) || amount < 1 || amount > 1_000_000) {
      stockFields.setErrors({ change: 'Enter a whole number from 1 to 1000000.' })
      return
    }
    setPending(true)
    try {
      replaceData(await sendJson<MerchantProduct>('PATCH', `${path}/stock`, { change: button?.value === 'take' ? -amount : amount }))
      form.reset()
    } catch (failure) {
      stockFields.report(failure)
    } finally {
      setPending(false)
    }
  }

  return <>
    {!(error instanceof ApiError && error.status === 404) && <h1 className="order-heading band-dark">{heading}</h1>}
    {loading && <LoadingState label="Loading product" />}
    {!!error && <LoadError error={error} detail="We could not load this product." onRetry={reload} />}
    {(data || create) && <div className="editor-column">
      {data && <p className="muted">{data.sku}</p>}
      {fields.alert}
      <form className="account-form editor" ref={fields.form} onSubmit={save} onChange={() => setSaved(false)}>
        {create && <div className="account-field">
          <label htmlFor={fields.field('sku').id}>SKU</label>
          <input className="field" {...fields.field('sku')} required maxLength={40} />
          {fields.message('sku')}
        </div>}
        <div className="account-field">
          <label htmlFor={fields.field('title').id}>Title</label>
          <input className="field" {...fields.field('title')} defaultValue={data?.title} required maxLength={200} />
          {fields.message('title')}
        </div>
        <div className="account-field">
          <label htmlFor={fields.field('category').id}>Category</label>
          <select className="field" {...fields.field('category')} defaultValue={data?.category ?? ''} required>
            <option value="" disabled>Choose a category</option>
            {categories.map(category => <option key={category}>{category}</option>)}
          </select>
          {fields.message('category')}
        </div>
        <div className="account-field">
          <label htmlFor={fields.field('price').id}>Price</label>
          <input className="field" {...fields.field('price')} inputMode="decimal" defaultValue={data?.price.toFixed(2)} required />
          {fields.message('price')}
          {data && store.currency === 'JOD' && <p className="muted">{money(data.price, store.currency)}</p>}
        </div>
        {create ? <div className="account-field">
          <label htmlFor={fields.field('stockQty').id}>Stock</label>
          <input className="field" {...fields.field('stockQty')} type="number" min={0} max={1_000_000} step={1} required />
          {fields.message('stockQty')}
        </div> : <div>
          <label className="check-label"><input type="checkbox" {...fields.field('active')} defaultChecked={data?.active} /> Visible to shoppers</label>
          {fields.message('active')}
        </div>}
        <button className="button" type="submit" disabled={pending}>{create ? 'Add product' : 'Save'}</button>
        {saved && <p role="status">Saved.</p>}
      </form>
    </div>}
    {data && <section aria-labelledby="stock-heading" className="stock-section">
      <h2 id="stock-heading">Stock</h2>
      <p role="status">In stock: {data.stockQty}</p>
      {stockFields.alert}
      <form className="account-form" ref={stockFields.form} onSubmit={changeStock}>
        <div className="account-field">
          <label htmlFor={stockFields.field('change').id}>Quantity</label>
          <input className="field" {...stockFields.field('change')} type="number" min={1} max={1_000_000} step={1} required />
          {stockFields.message('change')}
        </div>
        <div className="management-actions">
          <button className="button" type="submit" value="add" disabled={pending}>Add</button>
          <button className="button button-outline" type="submit" value="take" disabled={pending}>Take away</button>
        </div>
      </form>
    </section>}
  </>
}
