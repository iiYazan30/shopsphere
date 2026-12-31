import { useEffect, useState, type FormEvent } from 'react'
import { apiFetch, sendJson, type ApiPath } from '../../api/client'
import { useKeyset } from '../../api/useKeyset'
import { usePageTitle } from '../../app/usePageTitle'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { DataTable, type TableColumn } from '../../components/DataTable'
import { FilterSelect, ListStatus, queryPath, useListFilters } from '../../components/ListControls'
import { StatusBadge, statusWords } from '../orders/OrdersPage'

type StoreRow = {
  id: number
  name: string
  slug: string
  business: string
  plan: string
  currency: string
  status: 'active' | 'suspended'
}

const pageSize = 50
async function readStores(path: ApiPath, signal: AbortSignal) {
  const items = await apiFetch<StoreRow[]>(path, { signal })
  return { items, nextCursor: items.length === pageSize ? String(items[items.length - 1].id) : null }
}

export function AdminPage() {
  usePageTitle('Stores')
  const { params, setFilter } = useListFilters()
  const q = params.get('q') ?? ''
  const status = params.get('status') ?? ''
  const path = queryPath('/admin/stores', { q, status, limit: String(pageSize) })
  const page = useKeyset(path, readStores, 'after', { keepPrevious: true })
  const [search, setSearch] = useState(q)
  const [confirm, setConfirm] = useState<StoreRow>()
  const [pending, setPending] = useState<number>()
  const [announcement, setAnnouncement] = useState('')
  const [error, setError] = useState('')
  useEffect(() => setSearch(q), [q])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFilter('q', search.trim())
  }

  async function changeStatus(row: StoreRow) {
    if (pending !== undefined) return
    setPending(row.id)
    setAnnouncement('')
    setError('')
    try {
      const updated = await sendJson<StoreRow>('PATCH', `/admin/stores/${row.id}/status`, {
        status: row.status === 'active' ? 'suspended' : 'active',
      })
      page.updateItem(item => item.id === updated.id, updated)
      setAnnouncement(`${updated.name} is ${updated.status}.`)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'We could not update this store.')
    } finally {
      setPending(undefined)
    }
  }

  const columns: TableColumn<StoreRow>[] = [
    { id: 'store', heading: 'Store', cell: row => row.name },
    { id: 'business', heading: 'Business', cell: row => row.business },
    { id: 'plan', heading: 'Plan', cell: row => statusWords(row.plan) },
    { id: 'currency', heading: 'Currency', cell: row => row.currency },
    { id: 'status', heading: 'Status', cell: row => <StatusBadge status={row.status} /> },
    { id: 'action', heading: 'Action', cell: row => <button className="button button-outline" type="button"
      aria-disabled={pending !== undefined || page.loading} onClick={event => {
        if (pending !== undefined || page.loading) return
        event.currentTarget.focus({ preventScroll: true })
        if (row.status === 'active') setConfirm(row)
        else void changeStatus(row)
      }}>{row.status === 'active' ? 'Suspend' : 'Activate'}</button> },
  ]

  return <div className="page-content order-page management-page">
    <h1 className="order-heading band-dark">Stores</h1>
    <div className="management-filters">
      <form role="search" className="management-filters" onSubmit={submit}>
        <label className="list-field">Search by name
          <input className="field" type="search" value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <button className="button" type="submit">Search</button>
      </form>
      <FilterSelect label="Status" value={status} options={[[ 'active', 'Active' ], [ 'suspended', 'Suspended' ]]}
        onChange={value => setFilter('status', value)} />
    </div>
    <p role="status" className="visually-hidden">{announcement}</p>
    {error && <p role="alert" className="problem">{error}</p>}
    {page.items.length > 0 && <DataTable caption="Stores" columns={columns} rows={page.items} rowKey={row => row.id} />}
    <ListStatus page={page} label="stores" empty="No stores found." />
    <ConfirmDialog message={confirm && `Shoppers will not see ${confirm.name} or its products until you activate it again.`}
      danger confirmLabel="Suspend" cancelLabel="Keep store active" onAnswer={yes => {
        setConfirm(undefined)
        if (yes && confirm) void changeStatus(confirm)
      }} />
  </div>
}
