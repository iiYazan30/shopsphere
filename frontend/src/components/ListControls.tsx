import { useSearchParams } from 'react-router'
import { type ApiPath } from '../api/client'
import { LoadError, LoadingState } from './States'

export function useListFilters() {
  const [params, setParams] = useSearchParams()

  function setFilter(name: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { preventScrollReset: true })
  }

  return { params, setFilter }
}

export function queryPath(path: ApiPath, filters: Record<string, string>): ApiPath {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value))
  return query.size ? `${path}?${query}` : path
}

export function FilterSelect({ label, value, options, onChange }: {
  label: string
  value: string
  options: readonly (readonly [value: string, label: string])[]
  onChange: (value: string) => void
}) {
  return <label className="list-field">{label}
    <select className="field" value={value} onChange={event => onChange(event.target.value)}>
      <option value="">All</option>
      {options.map(([key, title]) => <option key={key} value={key}>{title}</option>)}
    </select>
  </label>
}

export function ListStatus({ page, label, empty }: {
  page: { items: unknown[]; loading: boolean; error: unknown; hasMore: boolean; loadMore: () => Promise<void> }
  label: string
  empty: string
}) {
  return <>
    {!page.items.length && page.loading && <LoadingState label={`Loading ${label}`} />}
    {!!page.error && <LoadError error={page.error} detail={`We could not load ${label}.`} onRetry={() => void page.loadMore()} />}
    {!page.items.length && !page.loading && !page.error && <p role="status">{empty}</p>}
    {page.hasMore && !page.error && <button className="button button-outline show-more" type="button" disabled={page.loading}
      onClick={() => void page.loadMore()}>Show more</button>}
  </>
}
