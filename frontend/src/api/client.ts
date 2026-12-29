import type { ProblemDetail } from './types'

export type ApiPath = `/${string}`
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
export const sessionEnded = new EventTarget()

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly problem: ProblemDetail | undefined,
  ) {
    super(problem?.detail ?? problem?.title ?? `HTTP ${status}`)
    this.name = 'ApiError'
  }
}

function csrfToken() {
  const cookie = document.cookie.split('; ').find(value => value.startsWith('XSRF-TOKEN='))
  return cookie && decodeURIComponent(cookie.slice('XSRF-TOKEN='.length))
}

export async function apiFetch<T>(path: ApiPath, init?: RequestInit): Promise<T> {
  if (init?.method && init.method.toUpperCase() !== 'GET') {
    let token = csrfToken()
    if (!token) {
      try {
        await apiFetch('/auth/me', { signal: init.signal })
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 401)) throw error
      }
      token = csrfToken()
    }
    const headers = new Headers(init.headers)
    if (token) headers.set('X-XSRF-TOKEN', token)
    init = { ...init, headers }
  }

  const response = await fetch(`/api${path}`, init)
  if (response.status === 401 && !init?.signal?.aborted) {
    sessionEnded.dispatchEvent(new Event('session-ended'))
  }

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => undefined)
    const problem = body && typeof body === 'object' && !Array.isArray(body)
      ? body as ProblemDetail
      : undefined
    throw new ApiError(response.status, problem)
  }

  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export function sendJson<T>(method: Method, path: ApiPath, body?: object, extraHeaders?: HeadersInit) {
  const headers = new Headers(extraHeaders)
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  return apiFetch<T>(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
}
