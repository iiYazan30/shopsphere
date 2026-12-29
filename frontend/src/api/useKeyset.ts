import { useEffect, useRef, useState } from 'react'
import { apiFetch, type ApiPath } from './client'
import type { ProductPage } from './types'

type Page<T, M> = { items: T[]; nextCursor: string | null; meta?: M }
type Result<T, M> = Page<T, M> & { path: ApiPath; loading: boolean; error?: unknown }

export function useKeyset<T, M = undefined>(
  path: ApiPath,
  readPage: (path: ApiPath, signal: AbortSignal) => Promise<Page<T, M>>,
  cursorParam = 'cursor',
  { keepPrevious = false } = {},
) {
  const [result, setResult] = useState<Result<T, M>>()
  const controller = useRef<AbortController | null>(null)
  const inFlight = useRef(false)
  const current = result?.path === path ? result : undefined
  const sameList = (previous: Result<T, M> | undefined) =>
    keepPrevious && previous?.path.split('?')[0] === path.split('?')[0]

  useEffect(() => {
    const request = new AbortController()
    controller.current = request
    inFlight.current = true
    setResult(previous => ({
      path, items: previous && sameList(previous) ? previous.items : [],
      nextCursor: null, meta: sameList(previous) ? previous?.meta : undefined, loading: true,
    }))
    void readPage(path, request.signal).then(
      page => { if (!request.signal.aborted) setResult({ path, ...page, loading: false }) },
      error => { if (!request.signal.aborted) setResult(previous => ({ ...previous, path, items: [], nextCursor: null, loading: false, error })) },
    ).finally(() => { if (!request.signal.aborted) inFlight.current = false })
    return () => request.abort()
  }, [path, readPage, keepPrevious])

  async function loadMore() {
    const request = controller.current
    if (!current || !request || request.signal.aborted || inFlight.current) return
    const cursor = current.nextCursor
    const nextPath: ApiPath = cursor === null
      ? path
      : `${path}${path.includes('?') ? '&' : '?'}${cursorParam}=${encodeURIComponent(cursor)}`
    inFlight.current = true
    setResult({ ...current, loading: true, error: undefined })
    try {
      const page = await readPage(nextPath, request.signal)
      if (!request.signal.aborted) {
        setResult(previous => ({ ...page, path, items: [...(previous?.items ?? []), ...page.items], loading: false }))
      }
    } catch (error) {
      if (!request.signal.aborted) setResult(previous => previous && { ...previous, loading: false, error })
    } finally {
      if (!request.signal.aborted) inFlight.current = false
    }
  }

  function updateItem(matches: (item: T) => boolean, item: T) {
    setResult(previous => previous?.path === path
      ? { ...previous, items: previous.items.map(row => matches(row) ? item : row) }
      : previous)
  }

  return {
    items: (current ?? (sameList(result) ? result : undefined))?.items ?? [],
    meta: (current ?? (sameList(result) ? result : undefined))?.meta,
    error: current?.error,
    loading: current?.loading ?? true,
    hasMore: current?.nextCursor != null,
    loadMore,
    updateItem,
  }
}

export function readProductPage(path: ApiPath, signal: AbortSignal) {
  return apiFetch<ProductPage>(path, { signal })
}
