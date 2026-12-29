import { useEffect, useRef, useState } from 'react'
import { apiFetch, type ApiPath } from './client'
import type { ProductPage } from './types'

type Page<T> = { items: T[]; nextCursor: string | null }
type Result<T> = Page<T> & { path: ApiPath; loading: boolean; error?: unknown }

export function useKeyset<T>(
  path: ApiPath,
  readPage: (path: ApiPath, signal: AbortSignal) => Promise<Page<T>>,
  cursorParam = 'cursor',
) {
  const [result, setResult] = useState<Result<T>>()
  const controller = useRef<AbortController | null>(null)
  const inFlight = useRef(false)
  const current = result?.path === path ? result : undefined

  useEffect(() => {
    const request = new AbortController()
    controller.current = request
    inFlight.current = true
    setResult({ path, items: [], nextCursor: null, loading: true })
    void readPage(path, request.signal).then(
      page => { if (!request.signal.aborted) setResult({ path, ...page, loading: false }) },
      error => { if (!request.signal.aborted) setResult({ path, items: [], nextCursor: null, loading: false, error }) },
    ).finally(() => { if (!request.signal.aborted) inFlight.current = false })
    return () => request.abort()
  }, [path, readPage])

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
        setResult({ path, items: [...current.items, ...page.items], nextCursor: page.nextCursor, loading: false })
      }
    } catch (error) {
      if (!request.signal.aborted) setResult({ ...current, loading: false, error })
    } finally {
      if (!request.signal.aborted) inFlight.current = false
    }
  }

  return {
    items: current?.items ?? [],
    error: current?.error,
    loading: current?.loading ?? true,
    hasMore: current?.nextCursor != null,
    loadMore,
  }
}

export function readProductPage(path: ApiPath, signal: AbortSignal) {
  return apiFetch<ProductPage>(path, { signal })
}
