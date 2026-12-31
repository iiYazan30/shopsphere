// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { AppRoutes } from '../../app/AppRoutes'
import { sampleProducts } from '../../sample/sample-data'

const detail = 'Search is not available right now. You can still browse by category.'
const [mug, nextProduct] = sampleProducts
const page = {
  items: [mug], total: 1, nextCursor: null,
  categories: [{ name: 'Home', products: 3 }, { name: 'Garden', products: 1 }],
  currencies: [{ code: 'USD', products: 3 }, { code: 'ILS', products: 1 }],
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function Location() {
  const { pathname, search } = useLocation()
  return <output aria-label="Current URL">{pathname}{search}</output>
}

function open(path: string, reply = (_params: URLSearchParams) => Response.json(page)) {
  const calls: URLSearchParams[] = []
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const url = new URL(input, 'http://localhost')
    if (url.pathname === '/api/auth/me') return Response.json({}, { status: 401 })
    if (url.pathname === '/api/categories') return Response.json(page.categories)
    if (url.pathname === '/api/search') {
      calls.push(url.searchParams)
      return reply(url.searchParams)
    }
    throw new Error(`Unexpected request: ${input}`)
  }))
  render(<MemoryRouter initialEntries={[path]}><AppRoutes /><Location /></MemoryRouter>)
  return calls
}

it('reads search parameters, shows the query in the header, and submits a new search', async () => {
  const calls = open('/search?q=clay+mug&category=Home&storeId=14&currency=USD&minPrice=5&maxPrice=20&inStock=true&sort=price_desc')
  await screen.findByText('1 result')
  expect(Object.fromEntries(calls[0])).toEqual({
    q: 'clay mug', category: 'Home', storeId: '14', currency: 'USD', minPrice: '5', maxPrice: '20',
    inStock: 'true', sort: 'price_desc', limit: '24',
  })
  expect(document.title).toContain('Results for "clay mug"')
  const input = screen.getByRole('combobox', { name: 'Search products' }) as HTMLInputElement
  expect(input.value).toBe('clay mug')
  fireEvent.change(input, { target: { value: '  plate  ' } })
  fireEvent.submit(screen.getByRole('search'))
  await screen.findByRole('heading', { name: 'Results for "plate"' })
  expect(screen.getByLabelText('Current URL').textContent).toBe('/search?q=plate')
})

it('applies filters in the URL, keeps focus, and clears currency-dependent filters', async () => {
  const calls = open('/search?q=mug')
  const minimum = screen.getByLabelText('Min price') as HTMLInputElement
  const maximum = screen.getByLabelText('Max price') as HTMLInputElement
  const currency = screen.getByLabelText('Currency')
  expect(minimum.disabled && maximum.disabled).toBe(true)
  for (const order of ['low to high', 'high to low']) {
    expect(screen.getByRole<HTMLOptionElement>('option', { name: `Price, ${order} (choose a currency)` }).disabled).toBe(true)
  }
  expect(screen.queryByRole('list', { name: 'Applied filters' })).toBeNull()
  fireEvent.click(await screen.findByRole('link', { name: 'Garden (1)' }))
  currency.focus()
  fireEvent.change(currency, { target: { value: 'USD' } })
  expect(document.activeElement).toBe(currency)
  expect(minimum.disabled || maximum.disabled).toBe(false)
  fireEvent.change(minimum, { target: { value: '7' } })
  fireEvent.change(maximum, { target: { value: '19' } })
  expect(screen.getByLabelText('Current URL').textContent).not.toContain('minPrice')
  fireEvent.click(screen.getByRole('button', { name: 'Apply prices' }))
  fireEvent.click(screen.getByRole('checkbox', { name: 'In stock only' }))
  fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'price_asc' } })
  await waitFor(() => expect(Object.fromEntries(calls.at(-1)!)).toMatchObject({
    category: 'Garden', currency: 'USD', minPrice: '7', maxPrice: '19', inStock: 'true', sort: 'price_asc',
  }))
  expect(screen.getByText('Filters (4)')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Remove filter: 7 to 19 USD' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Remove filter: USD' }))
  expect(document.activeElement?.textContent).toBe('In stock only')
  expect(minimum.disabled && maximum.disabled).toBe(true)
  await waitFor(() => expect(Object.fromEntries(calls.at(-1)!)).toEqual({
    q: 'mug', limit: '24', category: 'Garden', inStock: 'true',
  }))
  fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
  await waitFor(() => expect(Object.fromEntries(calls.at(-1)!)).toEqual({ q: 'mug', limit: '24' }))
  expect(window.scrollTo).not.toHaveBeenCalled()
})

it('removes the range as one filter and focuses the next chip or the results', async () => {
  open('/search?q=mug&category=Home&currency=ILS&minPrice=10&maxPrice=80&sort=price_desc')
  await screen.findByText('1 result')
  const remove = (label: string) => screen.getByRole('button', { name: `Remove filter: ${label}` })
  fireEvent.click(remove('Home'))
  expect(document.activeElement).toBe(remove('ILS'))
  fireEvent.click(remove('10 to 80 ILS'))
  expect(screen.getByLabelText('Current URL').textContent).toBe('/search?q=mug&currency=ILS&sort=price_desc')
  fireEvent.click(remove('ILS'))
  expect(screen.getByLabelText('Current URL').textContent).toBe('/search?q=mug')
  expect(document.activeElement).toBe(await screen.findByText('1 result'))
})

it('closes the phone panel and focuses the results count', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  open('/search?q=mug&currency=ILS&minPrice=0')
  await screen.findByText('1 result')
  const summary = screen.getByText('Filters (2)')
  fireEvent.click(summary)
  expect(screen.getByRole('button', { name: 'Remove filter: From 0 ILS' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Show 1 result' }))
  await waitFor(() => expect(summary.closest('details')?.open).toBe(false))
  expect(document.activeElement).toBe(screen.getByText('1 result'))
})

it('appends products using the cursor and keeps the total', async () => {
  const cursor = 'opaque+cursor/='
  const calls = open('/search?q=clay', params => Response.json(params.has('cursor')
    ? { ...page, items: [nextProduct], total: 2 }
    : { ...page, total: 2, nextCursor: cursor }))
  fireEvent.click(await screen.findByRole('button', { name: 'Show more' }))
  await screen.findByRole('heading', { name: nextProduct.title })
  expect(screen.getByRole('heading', { name: mug.title })).toBeTruthy()
  expect(screen.getByText('2 results')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
  expect(calls[1].get('cursor')).toBe(cursor)
})

it('shows an empty result with filters and a link back to products', async () => {
  open('/search?q=missing&category=Home', () => Response.json({ ...page, items: [], total: 0 }))
  await screen.findByRole('heading', { name: 'No products match your search' })
  expect(screen.getByText('0 results')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Browse products' }).getAttribute('href')).toBe('/products')
  expect(screen.queryByLabelText('Sort by')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(screen.getByLabelText('Current URL').textContent).toBe('/search?q=missing')
  expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()
})

it('shows the search hint and category links when there is no query', async () => {
  const calls = open('/search')
  expect(screen.getByText(/in the search box above/)).toBeTruthy()
  expect((await screen.findByRole('link', { name: /^Home/ })).getAttribute('href')).toBe('/products?category=Home')
  expect(calls).toHaveLength(0)
})

it('uses the service-unavailable detail and retries the same search', async () => {
  let attempts = 0
  const calls = open('/search?q=mug', () => ++attempts === 1
    ? Response.json({ detail }, { status: 503 })
    : Response.json(page))
  expect((await screen.findByRole('alert')).textContent).toBe(detail)
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await screen.findByText('1 result')
  expect(calls[1].toString()).toBe(calls[0].toString())
})
