import { afterEach, expect, it, vi } from 'vitest'
import { ApiError, apiFetch } from './client'

afterEach(() => vi.unstubAllGlobals())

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
