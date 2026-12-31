// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import type { Cart, CartItem, OrderDetail, Product, User } from '../api/types'
import { AppRoutes } from './AppRoutes'

const customer: User = { id: 1, email: 'rana@example.com', fullName: 'Rana Khalil', role: 'customer' }
const store = { id: 14, name: 'Olive & Loom', slug: 'olive-and-loom', currency: 'USD' }
const otherStore = { ...store, id: 15, name: 'Clay Market', slug: 'clay-market' }
const mug: Product = {
  id: 1, title: 'Ceramic Mug', category: 'Home', price: 10, currency: store.currency,
  storeId: store.id, storeName: store.name, storeSlug: store.slug, stockQty: 4,
}
const item = (quantity: number, extra?: Partial<CartItem>): CartItem => ({
  productId: mug.id, title: mug.title, category: mug.category, unitPrice: mug.price, quantity,
  lineTotal: mug.price * quantity, stockQty: mug.stockQty, available: true, ...extra,
})
function cart(items: CartItem[], seller = store): Cart {
  const subtotal = items.reduce((sum, row) => sum + (row.available ? row.lineTotal ?? 0 : 0), 0)
  const shippingFee = subtotal ? 4.99 : 0
  return {
    store: items.length ? seller : null, items, itemCount: items.reduce((count, row) => count + row.quantity, 0),
    subtotal, shippingFee, total: Number((subtotal + shippingFee).toFixed(2)),
  }
}
const order: OrderDetail = {
  order: {
    id: 42, orderNumber: 'SS-42', status: 'pending', currency: 'USD', total: 22.99, itemCount: 2,
    storeName: store.name, storeSlug: store.slug, createdAt: '2026-12-29T17:30:00',
    subtotal: 20, shippingFee: 4.99, discount: 2, shippingCity: 'Hebron', shippingCountry: 'PS',
  },
  items: [{ productId: mug.id, title: mug.title, quantity: 2, unitPrice: mug.price, lineTotal: 20 }],
  payments: [{ provider: 'cod', status: 'authorized', amount: 22.99, createdAt: '2026-12-29T17:30:00' }],
}

// jsdom exposes the dialog element without the browser's modal methods.
Object.defineProperties(HTMLDialogElement.prototype, {
  showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true } },
  close: { configurable: true, value(this: HTMLDialogElement) {
    this.open = false
    if (this.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
  } },
})

process.env.TZ = 'Asia/Hebron'

afterEach(() => {
  cleanup()
  document.cookie = 'XSRF-TOKEN=; Max-Age=0; path=/'
  vi.unstubAllGlobals()
})

function problem(status: number, detail: string) {
  return Response.json({ detail }, { status })
}

type Reply = (url: URL, request?: RequestInit) => Response | Promise<Response> | undefined

function mockApi({ user = customer, initialCart = cart([]), reply }: {
  user?: User | null; initialCart?: Cart; reply?: Reply
} = {}) {
  document.cookie = 'XSRF-TOKEN=test-token; path=/'
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    const url = new URL(path, 'http://localhost')
    const response = reply?.(url, init)
    if (response) return response
    switch (url.pathname) {
      case '/api/auth/me': return user ? Response.json(user) : problem(401, 'Sign in first.')
      case '/api/auth/register': return Response.json(customer)
      case '/api/auth/logout': return new Response(null, { status: 204 })
      case '/api/cart': return Response.json(initialCart)
      case '/api/categories': return Response.json([{ name: 'Home', products: 1 }])
      case '/api/products': return Response.json({ items: [mug], nextCursor: null })
      case '/api/products/1': return Response.json({ ...mug, sku: 'MUG' })
      case '/api/stores/olive-and-loom/products': return Response.json({ items: [], nextCursor: null })
      case '/api/my/orders/42': return Response.json(order)
      default: throw new Error(`Unexpected request to ${path}`)
    }
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function CurrentLocation() {
  const { pathname, search, hash } = useLocation()
  return <output aria-label="Location">{pathname}{search}{hash}</output>
}

function open(path: string) {
  vi.stubGlobal('scrollTo', vi.fn())
  render(<MemoryRouter initialEntries={[path]}><AppRoutes /><CurrentLocation /></MemoryRouter>)
}

function button(name: string | RegExp) {
  return screen.getByRole('button', { name }) as HTMLButtonElement
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

it('sends guest add to sign-in and registers back to the same catalog URL', async () => {
  mockApi({ user: null })
  const current = '/products?category=Home#products'
  open(current)
  const add = await screen.findByRole('button', { name: /add to cart/i })
  await waitFor(() => expect((add as HTMLButtonElement).disabled).toBe(false))
  expect(screen.getByRole('link', { name: 'Cart (0)' }).getAttribute('href')).toBe('/cart')
  fireEvent.click(add)
  const register = await screen.findByRole('link', { name: 'Register' })
  expect(screen.getByLabelText('Location').textContent).toBe(`/signin?next=${encodeURIComponent(current)}`)
  expect(register.getAttribute('href')).toBe(`/register?next=${encodeURIComponent(current)}`)
  fireEvent.click(register)
  await screen.findByLabelText('Full name')
  fill('Full name', customer.fullName)
  fill('Email', customer.email)
  fill('Password', 'a-long-password')
  fireEvent.click(button('Create account'))
  await waitFor(() => expect(screen.getByLabelText('Location').textContent).toBe(current))
})

it('adds the requested quantity to the existing cart and stops at stock', async () => {
  const quantities: number[] = []
  mockApi({ initialCart: cart([item(2)]), reply(url, init) {
    if (url.pathname !== '/api/cart/items/1') return
    const { quantity } = JSON.parse(String(init?.body))
    quantities.push(quantity)
    return Response.json(cart([item(quantity)]))
  } })
  open('/products/1')
  await screen.findByRole('link', { name: 'Cart (2)' })
  const quantity = await screen.findByRole('spinbutton', { name: 'Quantity' })
  expect(quantity.getAttribute('max')).toBe('2')
  expect(button('Decrease quantity').disabled).toBe(true)
  fireEvent.click(button('Increase quantity'))
  expect((quantity as HTMLInputElement).value).toBe('2')
  expect(button('Increase quantity').disabled).toBe(true)
  fireEvent.click(button('Decrease quantity'))
  expect((quantity as HTMLInputElement).value).toBe('1')
  fill('Quantity', '3')
  fireEvent.click(button(/^Add/))
  expect(quantities).toEqual([])
  fill('Quantity', '2')
  fireEvent.click(button(/^Add/))
  expect((await screen.findByText('Added. 4 in your cart.')).className).toBe('visually-hidden')
  await waitFor(() => expect((quantity as HTMLInputElement).value).toBe('1'))
  expect(screen.getByText('4 in your cart.').querySelector('a')?.getAttribute('href')).toBe('/cart')
  fireEvent.click(button('Close'))
  expect(screen.getByRole('link', { name: 'Cart (4)' }).getAttribute('aria-live')).toBe('polite')
  fireEvent.click(button(/^Add/))
  expect((await screen.findByText(/already have the maximum/)).className).toBe('add-feedback')
  expect(screen.queryByLabelText('Added to cart')).toBeNull()
  expect(quantities).toEqual([4])
})

it('keeps or replaces a different store cart and restores focus on dismissal', async () => {
  const saved = cart([item(3, { productId: 2 })], otherStore)
  const fetchMock = mockApi({ initialCart: saved, reply(url) {
    if (url.pathname === '/api/cart/items/1' && url.searchParams.get('replace') === 'true') {
      return Response.json(cart([item(1)]))
    }
  } })
  open('/products')
  await screen.findByRole('link', { name: 'Cart (3)' })
  const add = await screen.findByRole('button', { name: /add to cart/i })
  add.focus()
  fireEvent.click(add)
  const dialog = await screen.findByRole('dialog', { name: /Your cart has items from Clay Market/ })
  expect((dialog as HTMLDialogElement).open).toBe(true)
  fireEvent.click(within(dialog).getByRole('button', { name: 'Keep my cart' }))
  await waitFor(() => expect(document.activeElement).toBe(add))
  expect(screen.queryByLabelText('Added to cart')).toBeNull()
  expect(fetchMock.mock.calls.filter(([path]) => path.includes('/cart/items'))).toHaveLength(0)
  fireEvent.click(add)
  await screen.findByRole('dialog')
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  await waitFor(() => expect((add as HTMLButtonElement).disabled).toBe(false))
  expect((dialog as HTMLDialogElement).open).toBe(false)
  fireEvent.click(add)
  fireEvent.click(await screen.findByRole('button', { name: 'Start a new cart' }))
  await screen.findByText('Added. 1 in your cart.')
  expect(add.querySelector('.in-cart')?.textContent).toBe('1')
  expect(await screen.findByRole('link', { name: 'Cart (1)' })).toBeTruthy()
})

it('uses the latest store for a store conflict and shows unrelated conflict details', async () => {
  let reads = 0
  let writes = 0
  mockApi({ reply(url) {
    if (url.pathname === '/api/cart') return Response.json(++reads === 1 ? cart([]) : cart([item(2, { productId: 2 })], otherStore))
    if (url.pathname === '/api/cart/items/1') return ++writes === 1
      ? problem(409, 'The cart holds items from another store.')
      : problem(409, 'Only 1 left in stock.')
  } })
  open('/products')
  const add = await screen.findByRole('button', { name: /add to cart/i })
  await waitFor(() => expect((add as HTMLButtonElement).disabled).toBe(false))
  fireEvent.click(add)
  await screen.findByRole('dialog', { name: /Clay Market/ })
  fireEvent.click(button('Start a new cart'))
  expect(await screen.findByText('Only 1 left in stock.')).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('updates a quantity by Enter, blocks checkout for unavailable lines, and removes them', async () => {
  const missing = item(3, { productId: 2, title: 'Oak Planter', stockQty: 2, available: false })
  const fetchMock = mockApi({ initialCart: cart([item(1), missing]), reply(url, init) {
    if (url.pathname === '/api/cart/items/1') return Response.json(cart([item(2), missing]))
    if (url.pathname === '/api/cart/items/2' && init?.method === 'DELETE') return Response.json(cart([item(2)]))
  } })
  open('/cart')
  await screen.findByText('Only 2 left')
  expect(screen.getByRole('link', { name: 'Keep shopping in this store' }).getAttribute('href')).toBe('/stores/olive-and-loom')
  expect(screen.getByRole('link', { name: 'Cart (1)' })).toBeTruthy()
  expect(button('Go to checkout').disabled).toBe(true)
  expect(button('Decrease quantity for Ceramic Mug').disabled).toBe(true)
  const input = screen.getByLabelText('Quantity for Ceramic Mug')
  fill('Quantity for Ceramic Mug', '2')
  fireEvent.keyDown(input, { key: 'Enter' })
  await screen.findByRole('link', { name: 'Cart (2)' })
  expect(fetchMock.mock.calls.find(([path]) => path === '/api/cart/items/1')?.[1]?.body).toBe('{"quantity":2}')
  fireEvent.click(button('Remove Oak Planter'))
  await waitFor(() => expect(button('Go to checkout').disabled).toBe(false))
  expect(screen.queryByText('Only 2 left')).toBeNull()
})

it('sends two quick quantity changes in sequence and keeps the final answer', async () => {
  let release: ((response: Response) => void) | undefined
  const quantities: number[] = []
  mockApi({ initialCart: cart([item(1)]), reply(url, init) {
    if (url.pathname !== '/api/cart/items/1') return
    const { quantity } = JSON.parse(String(init?.body))
    quantities.push(quantity)
    if (quantities.length === 1) return new Promise<Response>(resolve => { release = resolve })
    return Response.json(cart([item(quantity)]))
  } })
  open('/cart')
  const plus = await screen.findByRole('button', { name: /increase quantity/i })
  fireEvent.click(plus)
  fireEvent.click(plus)
  await waitFor(() => expect(quantities).toEqual([2]))
  await act(async () => release?.(Response.json(cart([item(2)]))))
  await screen.findByRole('link', { name: 'Cart (3)' })
  expect(quantities).toEqual([2, 3])
  expect((screen.getByLabelText('Quantity for Ceramic Mug') as HTMLInputElement).value).toBe('3')
})

it('retries checkout with the same key after network and server errors and a new key after a conflict', async () => {
  const keys: (string | null)[] = []
  const bodies: unknown[] = []
  let failRequest: (error: Error) => void
  let reads = 0
  mockApi({ reply(url, init) {
    if (url.pathname === '/api/cart') {
      reads += 1
      return Response.json(cart(keys.length === 4 ? [] : [item(2)]))
    }
    if (url.pathname !== '/api/checkout') return
    const headers = new Headers(init?.headers)
    expect(headers.get('X-XSRF-TOKEN')).toBe('test-token')
    keys.push(headers.get('Idempotency-Key'))
    bodies.push(JSON.parse(String(init?.body)))
    if (keys.length === 1) return new Promise<Response>((_, reject) => { failRequest = reject })
    if (keys.length === 2) return problem(503, 'Try again later.')
    if (keys.length === 3) return problem(409, 'The price changed.')
    return Response.json({ id: 42, orderNumber: 'SS-42', status: 'pending', currency: 'USD', total: 24.99 }, { status: 201 })
  } })
  open('/checkout')
  await screen.findByLabelText('City')
  const summary = within(screen.getByRole('region', { name: 'Order summary' }))
  expect(summary.getByText(mug.title)).toBeTruthy()
  expect(summary.getByText('2 × $10.00')).toBeTruthy()
  expect(summary.getByRole('link', { name: 'Change items' }).getAttribute('href')).toBe('/cart')
  fill('City', 'Hebron')
  fill('Country', 'PS')
  fireEvent.click(screen.getByLabelText('Cash on delivery'))
  fireEvent.click(button(/place order/i))
  expect(button('Placing your order…').getAttribute('aria-busy')).toBe('true')
  await waitFor(() => expect(keys).toHaveLength(1))
  await act(async () => failRequest(new TypeError('Network error')))
  await screen.findByText(/could not confirm your order/)
  fireEvent.click(button(/place order/i))
  await screen.findByText('Try again later.')
  fireEvent.click(button(/place order/i))
  await screen.findByText('The price changed.')
  await waitFor(() => expect(button(/place order/i).disabled).toBe(false))
  expect(reads).toBe(2)
  expect(screen.getByLabelText('Location').textContent).toBe('/checkout')
  fireEvent.click(button(/place order/i))
  await screen.findByText('Thank you. Your order is placed.')
  expect(screen.getByLabelText('Location').textContent).toBe('/orders/42?placed=1')
  expect(screen.getByRole('link', { name: 'Cart (0)' })).toBeTruthy()
  expect(keys[0]).toMatch(/^[\da-f-]{36}$/)
  expect(keys.slice(0, 3)).toEqual([keys[0], keys[0], keys[0]])
  expect(keys[3]).not.toBe(keys[0])
  expect(bodies).toEqual(Array(4).fill({ paymentMethod: 'cod', expectedTotal: 24.99, city: 'Hebron', countryCode: 'PS' }))
})

it('paginates orders and displays local dates, shipping, and payment in plain words', async () => {
  const payments = [
    ...order.payments,
    ...['captured', 'refunded', 'failed'].map(status => ({ ...order.payments[0], provider: 'card', status })),
  ]
  mockApi({ reply(url) {
    if (url.pathname === '/api/my/orders/42') return Response.json({ ...order, payments })
    if (url.pathname === '/api/my/orders') return Response.json(url.searchParams.has('cursor')
      ? { items: [{ ...order.order, id: 41, orderNumber: 'SS-41', status: 'delivered' }], nextCursor: null }
      : { items: [order.order], nextCursor: '42' })
  } })
  open('/orders')
  await screen.findByRole('table', { name: 'Orders' })
  expect(screen.getByRole('cell', { name: 'Pending' })).toBeTruthy()
  expect(screen.getByText(/7:30 PM/).getAttribute('datetime')).toBe('2026-12-29T17:30:00')
  fireEvent.click(button('Show more'))
  await screen.findByRole('link', { name: 'SS-41' })
  fireEvent.click(screen.getByRole('link', { name: 'SS-42' }))
  await screen.findByRole('heading', { name: 'SS-42' })
  expect(screen.getByText('Hebron, Palestine')).toBeTruthy()
  expect(screen.getByText('Discount')).toBeTruthy()
  expect(screen.getByText(/Cash on delivery.*Pay on delivery/)).toBeTruthy()
  expect(screen.getByText(/Card.*Paid/)).toBeTruthy()
  expect(screen.getByText(/Card.*Refunded/)).toBeTruthy()
  expect(screen.getByText(/Card.*Not paid/)).toBeTruthy()
})

it('hides cart actions and orders from merchants and rejects direct cart access', async () => {
  const fetchMock = mockApi({ user: { ...customer, role: 'merchant' } })
  open('/products')
  await screen.findByRole('heading', { name: mug.title })
  await screen.findByRole('link', { name: 'My stores' })
  expect(screen.queryByRole('link', { name: /Cart \(/ })).toBeNull()
  expect(screen.queryByRole('link', { name: 'My orders' })).toBeNull()
  expect(screen.queryByRole('button', { name: /add to cart/i })).toBeNull()
  cleanup()
  open('/cart')
  expect(await screen.findByText('The cart is for customers.')).toBeTruthy()
  expect(fetchMock.mock.calls.some(([path]) => path === '/api/cart')).toBe(false)
})

it('clears the cart on sign-out even when a cart response arrives late', async () => {
  let release: ((response: Response) => void) | undefined
  mockApi({ reply(url) {
    if (url.pathname === '/api/cart') return new Promise<Response>(resolve => { release = resolve })
  } })
  open('/products')
  await screen.findByRole('button', { name: 'Sign out' })
  await waitFor(() => expect(release).toBeTypeOf('function'))
  fireEvent.click(button('Sign out'))
  await screen.findByRole('link', { name: 'Sign in' })
  await act(async () => release?.(Response.json(cart([item(2)]))))
  expect(screen.getByRole('link', { name: 'Cart (0)' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: 'My orders' })).toBeNull()
})

it('shows not found when the order API returns 404', async () => {
  mockApi({ reply(url) {
    if (url.pathname === '/api/my/orders/99') return problem(404, 'The requested resource was not found.')
  } })
  open('/orders/99')
  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeTruthy()
})
