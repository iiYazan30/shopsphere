// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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

it('shows the storefront band and sample components without fetching', () => {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  renderRoute('/theme')

  expect(screen.getByRole('heading', { name: 'Olive & Loom' })).toBeTruthy()
  expect(screen.getByText('4 products')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Browse products' }).getAttribute('href')).toBe('#products')
  expect(document.querySelectorAll('svg > defs')).toHaveLength(1)
  expect(screen.getByRole('table', { name: 'Latest orders' })).toBeTruthy()
  expect(screen.getByText('Loading products')).toBeTruthy()
  expect(screen.getByText('Sold out')).toBeTruthy()
  expect(screen.getAllByRole('alert')).toHaveLength(2)

  fireEvent.click(screen.getByRole('button', { name: 'Add to cart: Ceramic Mug' }))
  expect(screen.getByText('Cart (1)')).toBeTruthy()
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'missing' } })
  fireEvent.submit(screen.getByRole('search'))
  expect(screen.queryByRole('heading', { name: 'Ceramic Mug' })).toBeNull()
  expect(fetchMock).not.toHaveBeenCalled()
})
