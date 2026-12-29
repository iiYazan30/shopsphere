// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { ApiError, apiFetch, sendJson } from './client'

afterEach(() => {
  document.cookie = 'XSRF-TOKEN=; Max-Age=0; path=/'
  vi.unstubAllGlobals()
})

it('requests an API path and returns parsed JSON', async () => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ status: 'ok' }))
  vi.stubGlobal('fetch', fetchMock)

  await expect(apiFetch<{ status: string }>('/ping')).resolves.toEqual({ status: 'ok' })
  expect(fetchMock).toHaveBeenCalledWith('/api/ping', undefined)
})

it('keeps the HTTP status and the complete problem body on ApiError', async () => {
  const problem = {
    type: 'about:blank',
    title: 'Not Found',
    status: 404,
    detail: 'The store does not exist.',
    instance: '/api/stores/missing',
    store: 'missing',
  }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(problem, {
    status: 404,
    headers: { 'Content-Type': 'application/problem+json' },
  })))

  const request = apiFetch('/stores/missing')
  await expect(request).rejects.toBeInstanceOf(ApiError)
  await expect(request).rejects.toMatchObject({ status: 404, problem })
})

it('gets a token from an unauthenticated session check and handles the empty logout response', async () => {
  const fetchMock = vi.fn().mockImplementationOnce(() => {
    document.cookie = 'XSRF-TOKEN=new%20token; path=/'
    return Promise.resolve(Response.json({ detail: 'Sign in first.' }, { status: 401 }))
  }).mockResolvedValueOnce(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetchMock)

  await expect(sendJson<void>('POST', '/auth/logout')).resolves.toBeUndefined()
  expect(fetchMock.mock.calls.map(([path]) => path)).toEqual(['/api/auth/me', '/api/auth/logout'])
  const logout = fetchMock.mock.calls[1][1] as RequestInit
  expect(new Headers(logout.headers).get('X-XSRF-TOKEN')).toBe('new token')
})
