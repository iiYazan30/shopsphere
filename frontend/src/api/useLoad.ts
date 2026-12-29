import { useEffect, useState } from 'react'
import { apiFetch, type ApiPath } from './client'

export function useLoad<T>(path: ApiPath | null) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ path: ApiPath; attempt: number; data?: T; error?: unknown }>()

  useEffect(() => {
    setResult(undefined)
    if (!path) return
    const controller = new AbortController()
    void apiFetch<T>(path, { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setResult({ path, attempt, data }) },
      error => { if (!controller.signal.aborted) setResult({ path, attempt, error }) },
    )
    return () => controller.abort()
  }, [path, attempt])

  const current = result?.path === path && result.attempt === attempt ? result : undefined
  function replaceData(data: T) {
    setResult(previous => previous?.path === path && previous.attempt === attempt
      ? { ...previous, data, error: undefined }
      : previous)
  }

  return { data: current?.data, error: current?.error, loading: path !== null && !current,
    reload: () => setAttempt(value => value + 1), replaceData }
}
