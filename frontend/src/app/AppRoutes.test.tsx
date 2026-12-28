// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { AppRoutes } from './AppRoutes'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderRoute(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

it('shows the home page and reports a successful ping', async () => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ status: 'ok' }))
  vi.stubGlobal('fetch', fetchMock)
  renderRoute('/')

  expect(screen.getByRole('heading', { name: 'ShopSphere' })).toBeTruthy()
  expect(screen.getByRole('status').textContent).toBe('Checking backend connection…')
  expect(await screen.findByText('Backend is available.')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledWith('/api/ping', expect.anything())
})

it('reports an unavailable backend when the ping fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Connection failed')))
  renderRoute('/')

  expect(await screen.findByText('Backend is unavailable.')).toBeTruthy()
})

it('shows a not-found page for an unknown path', () => {
  renderRoute('/unknown')

  expect(screen.getByRole('main')).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy()
})
