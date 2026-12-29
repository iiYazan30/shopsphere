// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigationType } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppRoutes } from './AppRoutes'
import { salesUnit } from '../features/merchant/SalesChart'

const storesApi = '/api/merchant/stores'
const storeApi = `${storesApi}/1`
const orderApi = `${storeApi}/orders/9`
const productsApi = `${storeApi}/products`
const productApi = `${productsApi}/3`
const store = { id: 1, tenantId: 2, name: 'Clay Market', slug: 'clay-market', currency: 'JOD', status: 'active' }
const second = { ...store, id: 2, name: 'Olive Corner', status: 'suspended' }
const product = { id: 3, title: 'Clay mug', sku: 'MUG', category: 'Home', price: 12.5, stockQty: 3, active: true }
const dashboard = {
  currency: 'JOD', from: '2026-12-01', to: '2026-12-30', revenue: 1071.25, orders: 2, averageOrder: 535.63,
  previousRevenue: 0, statuses: [{ status: 'paid', orders: 2 }], topProducts: [], lowStock: 1,
  days: [{ date: '2026-12-03', revenue: 0, orders: 0 }, { date: '2026-12-04', revenue: 1020, orders: 1 },
    { date: '2026-12-05', revenue: 51.25, orders: 1 }],
}

function order(status: string) {
  return {
    order: { id: 9, orderNumber: 'SS-9', status, channel: 'web', currency: 'JOD', subtotal: 12.5, shippingFee: 5,
      discount: 0, total: 17.5, customerName: 'Rana', shippingCity: 'Hebron', shippingCountry: 'PS',
      createdAt: '2026-12-04T08:00:00' },
    items: [{ productId: 3, title: product.title, quantity: 1, unitPrice: 12.5, lineTotal: 12.5 }],
    payments: [{ provider: 'cod', status: 'authorized', amount: 17.5, createdAt: '2026-12-04T08:00:00' }],
  }
}

function page<T>(items: T[], nextCursor: string | null = null) {
  return Response.json({ items, nextCursor })
}

function problem(status: number, detail: string, errors?: Record<string, string>) {
  return Response.json({ detail, errors }, { status })
}

function mockApi(answer?: (url: URL, init?: RequestInit) => Response | Promise<Response> | undefined, role = 'merchant') {
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    const url = new URL(path, 'http://localhost')
    const response = answer?.(url, init)
    if (response) return response
    if (url.pathname === '/api/auth/me') {
      return Response.json({ id: 1, email: 'test@example.com', fullName: 'Rana', role })
    }
    if (url.pathname === '/api/cart') return Response.json({ items: [] })
    if (url.pathname === storesApi && !init?.method) return Response.json([store, second])
    if (url.pathname === `${storeApi}/dashboard`) return Response.json(dashboard)
    if (url.pathname === productsApi && !init?.method) return page([product])
    if ([`${storeApi}/orders`, `${storesApi}/2/orders`].includes(url.pathname)) return page([])
    if (url.pathname === productApi && !init?.method) return Response.json(product)
    throw new Error(`Unexpected request to ${path}`)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function Location() {
  const { pathname, search } = useLocation()
  return <output aria-label="Location" data-navigation={useNavigationType()}>{pathname}{search}</output>
}

function open(path: string) {
  const scroll = vi.fn()
  vi.stubGlobal('scrollTo', scroll)
  render(<MemoryRouter initialEntries={[path]}><AppRoutes /><Location /></MemoryRouter>)
  return scroll
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

function click(name: string, scope = screen) {
  fireEvent.click(scope.getByRole('button', { name }))
}

Object.defineProperties(HTMLDialogElement.prototype, {
  showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true } },
  close: { configurable: true, value(this: HTMLDialogElement) { this.open = false } },
})

beforeEach(() => {
  document.cookie = 'XSRF-TOKEN=test; path=/'
})

afterEach(() => {
  cleanup()
  document.cookie = 'XSRF-TOKEN=; Max-Age=0; path=/'
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('replaces the merchant index with the first store overview and uses the default dashboard window', async () => {
  const fetchMock = mockApi()
  open('/merchant')
  await screen.findByRole('heading', { name: /Total sales/ })
  const location = screen.getByLabelText('Location')
  expect(location.textContent).toBe('/merchant/1')
  expect(location.dataset.navigation).toBe('REPLACE')
  expect(fetchMock).toHaveBeenCalledWith('/api/merchant/stores/1/dashboard', expect.anything())
  expect(fetchMock).toHaveBeenCalledWith('/api/merchant/stores/1/products?lowStock=true&limit=5', expect.anything())
  expect(screen.getByRole('link', { name: 'View low stock products' }).getAttribute('href')).toBe('/merchant/1/products?lowStock=true')
  expect(screen.getByRole('link', { name: 'Open another store' }).getAttribute('href')).toBe('/merchant/new')
})

it('switches stores in the same section and drops old filters', async () => {
  const fetchMock = mockApi()
  open('/merchant/1/orders?status=paid')
  await screen.findByRole('heading', { name: 'Orders' })
  fill('Store', '2')
  await screen.findByText('This store is suspended. Shoppers cannot see it.')
  expect(screen.getByLabelText('Location').textContent).toBe('/merchant/2/orders')
  expect((screen.getByLabelText('Status') as HTMLSelectElement).value).toBe('')
  expect(fetchMock).toHaveBeenCalledWith('/api/merchant/stores/2/orders', expect.anything())
})

it.each(['/merchant', '/merchant/new'])('opens a store from %s and navigates to it', async path => {
  const fetchMock = mockApi((url, init) => {
    if (url.pathname === storesApi) return Response.json(init?.method === 'POST' ? store : [])
  })
  open(path)
  await screen.findByRole('heading', { name: 'Open a store' })
  if (path === '/merchant') expect(screen.getByText('You have no stores yet.')).toBeTruthy()
  fill('Name', 'Clay Market')
  fill('Currency', 'JOD')
  click('Open a store')
  await screen.findByRole('heading', { name: /Total sales/ })
  expect(screen.getByLabelText('Location').textContent).toBe('/merchant/1')
  expect(fetchMock).toHaveBeenCalledWith(storesApi, expect.objectContaining({
    method: 'POST', body: JSON.stringify({ name: 'Clay Market', currency: 'JOD' }),
  }))
})

it('chooses the smallest round unit that fits and labels chart days for pointer and keyboard use', async () => {
  expect([600, 601, 1020, 1600, 3100, 0.6].map(peak => salesUnit([peak]))).toEqual([20, 20, 50, 100, 200, 0.02])
  mockApi()
  open('/merchant/1')
  const chart = await screen.findByRole('group', { name: 'Daily sales' })
  const [thursday, friday, saturday] = within(chart).getAllByRole('img')
  expect([...chart.querySelectorAll('[tabindex="0"]')]).toEqual([thursday])
  expect(friday.getAttribute('aria-label')).toMatch(/Dec 4, 2026:.*1,020\.000/)
  expect(saturday.getAttribute('aria-label')).toMatch(/Dec 5, 2026:.*51\.250/)
  expect(friday.querySelector('path')?.getAttribute('fill')).toBe('url(#st-rose)')
  expect(thursday.querySelector('path')?.getAttribute('fill')).toBe('url(#st-linen)')
  act(() => (thursday as unknown as SVGGElement).focus())
  fireEvent.keyDown(thursday, { key: 'ArrowRight' })
  expect(document.activeElement).toBe(friday)
  expect(screen.getByText(/Dec 4, 2026:.*1,020\.000/)).toBeTruthy()
  expect([...chart.querySelectorAll('[tabindex="0"]')]).toEqual([friday])
  fireEvent.keyDown(friday, { key: 'ArrowLeft' })
  expect(document.activeElement).toBe(thursday)
  fireEvent.mouseEnter(saturday)
  expect(screen.getByText(/Dec 5, 2026:.*51\.250/)).toBeTruthy()
  expect(screen.getByText(/Each stitch is .*50$/)).toBeTruthy()
  expect(screen.getByText('Days are in UTC.')).toBeTruthy()
})

it.each([
  ['pending', ['Mark as paid', 'Mark as fulfilled', 'Cancel order']],
  ['paid', ['Mark as fulfilled', 'Cancel order']],
  ['fulfilled', ['Mark as shipped', 'Cancel order']],
  ['shipped', ['Mark as delivered']],
  ['delivered', ['Refund order']],
  ['cancelled', []],
  ['refunded', []],
])('uses the allowed next statuses for %s orders', async (status, labels) => {
  mockApi(url => url.pathname === orderApi ? Response.json(order(status)) : undefined)
  open('/merchant/1/orders/9')
  await screen.findByRole('heading', { name: 'SS-9' })
  expect(within(screen.getByRole('main')).queryAllByRole('button').map(button => button.textContent)).toEqual(labels)
})

it('asks before cancelling, then shows a 409 detail and reloads the order', async () => {
  let reads = 0
  const fetchMock = mockApi(url => {
    if (url.pathname === orderApi) return Response.json(order(reads++ === 0 ? 'pending' : 'shipped'))
    if (url.pathname === `${orderApi}/status`) return problem(409, 'Cannot change order status from shipped to cancelled.')
  })
  open('/merchant/1/orders/9')
  await screen.findByRole('button', { name: 'Cancel order' })
  click('Cancel order')
  const dialog = screen.getByRole('dialog', { name: /products go back in stock.*payment is refunded/ })
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false)
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel order' }))
  expect((await screen.findByRole('alert')).textContent).toBe('Cannot change order status from shipped to cancelled.')
  await screen.findByRole('button', { name: 'Mark as delivered' })
  expect(reads).toBe(2)
  expect(fetchMock).toHaveBeenCalledWith(`${orderApi}/status`, expect.objectContaining({ method: 'PATCH', body: '{"status":"cancelled"}' }))
  expect(screen.queryByRole('button', { name: 'Cancel order' })).toBeNull()
})

it('replaces the order and payment with the PATCH answer after refund confirmation', async () => {
  const fetchMock = mockApi(url => {
    if (url.pathname === orderApi) return Response.json(order('delivered'))
    if (url.pathname === `${orderApi}/status`) {
      const result = order('refunded')
      result.payments[0].status = 'refunded'
      return Response.json(result)
    }
  })
  open('/merchant/1/orders/9')
  await screen.findByRole('button', { name: 'Refund order' })
  click('Refund order')
  const dialog = screen.getByRole('dialog', { name: 'The payment is refunded.' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Refund order' }))
  await screen.findByText('Cash on delivery · Refunded')
  expect(screen.queryByRole('button', { name: 'Refund order' })).toBeNull()
  expect(fetchMock.mock.calls.filter(([url]) => url === orderApi)).toHaveLength(1)
})

it('edits a product with the API body and focuses the first field error', async () => {
  let attempts = 0
  const fetchMock = mockApi((url, init) => {
    if (url.pathname !== productApi || init?.method !== 'PUT') return
    return attempts++ === 0 ? problem(400, 'Check the fields.', { title: 'Check this title.', price: 'Check this price.' })
      : Response.json({ ...product, title: 'Tall mug', price: 19.95, category: 'Garden', active: false })
  })
  open('/merchant/1/products/3')
  await screen.findByRole('heading', { name: 'Clay mug' })
  expect(screen.getByText('MUG')).toBeTruthy()
  expect(screen.queryByLabelText('SKU')).toBeNull()
  fill('Title', 'Tall mug')
  fill('Category', 'Garden')
  fill('Price', '19.95')
  fireEvent.click(screen.getByLabelText('Visible to shoppers'))
  click('Save')
  await screen.findByText('Check this title.')
  expect(screen.getByText('Check this price.')).toBeTruthy()
  expect(document.activeElement).toBe(screen.getByLabelText('Title'))
  expect(fetchMock).toHaveBeenCalledWith(productApi, expect.objectContaining({
    method: 'PUT', body: JSON.stringify({ title: 'Tall mug', category: 'Garden', price: 19.95, active: false }),
  }))
  click('Save')
  expect(await screen.findByText('Saved.')).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Tall mug' })).toBeTruthy()
  expect(screen.getByText(/19\.950/)).toBeTruthy()
})

it('creates a product and opens its edit page', async () => {
  const fetchMock = mockApi((url, init) => {
    if (url.pathname === productsApi && init?.method === 'POST') return Response.json(product, { status: 201 })
  })
  open('/merchant/1/products/new')
  await screen.findByRole('heading', { name: 'Add product' })
  fill('SKU', 'MUG')
  fill('Title', 'Clay mug')
  fill('Category', 'Home')
  fill('Price', '12.50')
  fill('Stock', '3')
  click('Add product')
  await screen.findByRole('heading', { name: 'Clay mug' })
  expect(screen.getByLabelText('Location').textContent).toBe('/merchant/1/products/3')
  expect(fetchMock).toHaveBeenCalledWith(productsApi, expect.objectContaining({
    method: 'POST', body: JSON.stringify({ title: 'Clay mug', category: 'Home', price: 12.5, sku: 'MUG', stockQty: 3 }),
  }))
})

it('adds and takes away stock using signed changes and displays the server count', async () => {
  const fetchMock = mockApi((url, init) => {
    if (url.pathname === `${productApi}/stock`) {
      const { change } = JSON.parse(String(init?.body))
      return Response.json({ ...product, stockQty: change > 0 ? 8 : 6 })
    }
  })
  open('/merchant/1/products/3')
  await screen.findByText('In stock: 3')
  fill('Quantity', '5')
  click('Add')
  await screen.findByText('In stock: 8')
  fill('Quantity', '2')
  click('Take away')
  await screen.findByText('In stock: 6')
  expect(fetchMock).toHaveBeenCalledWith(`${productApi}/stock`, expect.objectContaining({ method: 'PATCH', body: '{"change":5}' }))
  expect(fetchMock).toHaveBeenCalledWith(`${productApi}/stock`, expect.objectContaining({ method: 'PATCH', body: '{"change":-2}' }))
})

it('combines product filters in the URL and keeps focus and scroll on a query change', async () => {
  const fetchMock = mockApi(url => {
    if (url.pathname === productsApi && url.searchParams.get('lowStock') === 'true') return page([product])
    if (url.pathname === productsApi) return page([{ ...product, id: 4, title: 'Spare mug', stockQty: 30 }])
  })
  const scroll = open('/merchant/1/products?category=Home&status=active')
  await screen.findByRole('link', { name: 'Spare mug' })
  const checkbox = screen.getByLabelText('Low stock only')
  checkbox.focus()
  fireEvent.click(checkbox)
  await screen.findByRole('link', { name: 'Clay mug' })
  expect(screen.queryByRole('link', { name: 'Spare mug' })).toBeNull()
  expect(document.activeElement).toBe(checkbox)
  expect(scroll).not.toHaveBeenCalled()
  expect(screen.getByLabelText('Location').textContent).toBe('/merchant/1/products?category=Home&status=active&lowStock=true')
  expect(fetchMock).toHaveBeenCalledWith(`${productsApi}?category=Home&status=active&lowStock=true`, expect.anything())
})

it('asks before suspending, patches the same row, and keeps its action focused', async () => {
  const first = { ...store, business: 'Clay Studio', plan: 'pro' }
  const other = { ...second, business: 'Olive Shop', plan: 'basic' }
  const fetchMock = mockApi((url, init) => {
    if (url.pathname === '/api/admin/stores') return Response.json([first, other])
    if (url.pathname === '/api/admin/stores/1/status') return Response.json({ ...first, status: JSON.parse(String(init?.body)).status })
  }, 'admin')
  open('/admin?status=active')
  const suspend = await screen.findByRole('button', { name: 'Suspend' })
  const row = suspend.closest('tr')!
  fireEvent.click(suspend)
  const dialog = screen.getByRole('dialog', { name: 'Shoppers will not see Clay Market or its products until you activate it again.' })
  expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Keep store active' }))
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false)
  fireEvent.click(within(dialog).getByRole('button', { name: 'Suspend' }))
  await screen.findByText('Clay Market is suspended.')
  const activate = within(row).getByRole('button', { name: 'Activate' })
  expect(activate).toBe(suspend)
  expect(document.activeElement).toBe(activate)
  expect(within(row).getByText('Suspended')).toBeTruthy()
  fireEvent.click(activate)
  await screen.findByText('Clay Market is active.')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(suspend)
})

it('submits admin search in the URL and uses the last ID to show more', async () => {
  const first = { ...store, business: 'Clay Studio', plan: 'pro' }
  const fetchMock = mockApi(url => {
    if (url.pathname !== '/api/admin/stores') return
    if (url.searchParams.has('after')) return Response.json([{ ...first, id: 51, name: 'Clay Corner' }])
    return Response.json(Array.from({ length: 50 }, (_, i) => ({ ...first, id: i + 1, name: `Clay ${i + 1}` })))
  }, 'admin')
  open('/admin')
  await screen.findByText('Clay 1')
  fill('Search by name', 'Clay')
  expect(fetchMock.mock.calls.some(([url]) => url.includes('q='))).toBe(false)
  expect(screen.getByRole('searchbox', { name: 'Search products' })).toBeTruthy()
  fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Search' }))
  await waitFor(() => expect(screen.getByLabelText('Location').textContent).toBe('/admin?q=Clay'))
  await screen.findByText('Clay 1')
  await waitFor(() => expect((screen.getByRole('button', { name: 'Show more' }) as HTMLButtonElement).disabled).toBe(false))
  click('Show more')
  await screen.findByText('Clay Corner')
  expect(fetchMock).toHaveBeenCalledWith('/api/admin/stores?q=Clay&limit=50&after=50', expect.anything())
  expect(screen.getByText('Clay 1')).toBeTruthy()
})

it.each([
  ['admin', '/merchant/1/products', 'This page is for merchants.'],
  ['merchant', '/admin', 'This page is for the admin.'],
  ['customer', '/admin', 'This page is for the admin.'],
])('turns away the %s role at %s before loading management data', async (role, path, message) => {
  const fetchMock = mockApi(undefined, role)
  open(path)
  await screen.findByText(message)
  expect(fetchMock.mock.calls.some(([url]) => url.startsWith(storesApi) || url.startsWith('/api/admin'))).toBe(false)
})
