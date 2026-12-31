// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Link, MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import type { Product } from '../api/types'
import { CartProvider } from '../app/cart'
import { SessionProvider } from '../app/session'
import { AddToCart } from './AddToCart'

const mug: Product = {
  id: 1, title: 'Ceramic Mug', category: 'Home', price: 10, currency: 'USD', stockQty: 4,
  storeId: 14, storeName: 'Olive & Loom', storeSlug: 'olive-and-loom',
}
const plate = { ...mug, id: 2, title: 'Plate', price: 12 }

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function openProducts() {
  const items = new Map<number, number>()
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    if (path === '/api/auth/me') return Response.json({ id: 1, role: 'customer' })
    if (init?.method === 'PUT') {
      items.set(Number(path.split('/').pop()), JSON.parse(String(init.body)).quantity)
    }
    return Response.json({
      store: items.size ? { id: mug.storeId, currency: mug.currency } : null,
      items: Array.from(items, ([productId, quantity]) => ({ productId, quantity, available: true })),
      subtotal: (items.get(1) ?? 0) * mug.price + (items.get(2) ?? 0) * plate.price,
    })
  })
  render(<MemoryRouter initialEntries={['/products']}>
    <SessionProvider>
      <CartProvider>
        <main>
        <AddToCart product={mug} withQuantity />
        <AddToCart product={plate} />
        <Link to="?page=2">Next</Link>
        <Link to="#products">Shelf</Link>
        </main>
      </CartProvider>
    </SessionProvider>
  </MemoryRouter>)
  const add = screen.getByRole('button', { name: 'Add to cart: Ceramic Mug' }) as HTMLButtonElement
  await waitFor(() => expect(add.disabled).toBe(false))
  // The button can be enabled a moment before the cart's own effects have run.
  await act(async () => {})
  return add
}

function notice() {
  return screen.getByRole('complementary', { name: 'Added to cart' })
}

it('resets the button after 1.6 seconds and keeps the notice until the shopper closes it', async () => {
  const add = await openProducts()
  expect(add.dataset.state).toBe('idle')
  add.focus()
  vi.useFakeTimers()
  fireEvent.click(add)
  expect(add.dataset.state).toBe('sending')
  expect(add.getAttribute('aria-busy')).toBe('true')
  expect(add.textContent).toBe('Adding…')
  await act(async () => {})
  expect(add.dataset.state).toBe('added')
  expect(add.textContent).toBe('Added')
  expect(document.activeElement).toBe(add)
  expect(within(notice()).getByText('1 in your cart · $10.00 each')).toBeTruthy()
  act(() => { vi.advanceTimersByTime(1599) })
  expect(add.dataset.state).toBe('added')
  act(() => { vi.advanceTimersByTime(1) })
  expect(add.dataset.state).toBe('idle')
  expect(add.textContent).toBe('Add to cart')
  act(() => { vi.advanceTimersByTime(60000) })
  fireEvent.click(within(notice()).getByRole('button', { name: 'Close' }))
  expect(screen.queryByLabelText('Added to cart')).toBeNull()
  expect(screen.getByText('1 in your cart.')).toBeTruthy()
})

it('updates the same notice with the latest product and subtotal and dismisses on Escape', async () => {
  fireEvent.click(await openProducts())
  await screen.findByText(mug.title)
  const card = screen.getByRole('button', { name: 'Add to cart: Plate' })
  fireEvent.click(card)
  expect(card.dataset.state).toBe('sending')
  await screen.findByText('Subtotal, 2 items')
  expect(card.dataset.state).toBe('added')
  expect(within(notice()).getByText(plate.title)).toBeTruthy()
  expect(within(notice()).getByText('$22.00')).toBeTruthy()
  expect(screen.queryByText(mug.title)).toBeNull()
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByLabelText('Added to cart')).toBeNull()
  expect(card.textContent).toBe('1')
})

it('stands after its button for the keyboard and gives focus back', async () => {
  const add = await openProducts()
  add.focus()
  fireEvent.click(add)
  await screen.findByLabelText('Added to cart')
  const close = within(notice()).getByRole('button', { name: 'Close' })
  fireEvent.keyDown(add, { key: 'Tab' })
  expect(document.activeElement).toBe(close)
  fireEvent.keyDown(close, { key: 'Tab', shiftKey: true })
  expect(document.activeElement).toBe(add)
  fireEvent.keyDown(add, { key: 'Tab' })
  fireEvent.click(close)
  expect(document.activeElement).toBe(add)
  expect(screen.queryByLabelText('Added to cart')).toBeNull()
})

it.each(['Next', 'View cart', 'Checkout'])('closes on navigation via %s', async name => {
  fireEvent.click(await openProducts())
  await screen.findByLabelText('Added to cart')
  fireEvent.click(screen.getByText('Shelf'))
  expect(notice()).toBeTruthy()
  const links = name === 'Next' ? screen : within(notice())
  fireEvent.click(links.getByRole('link', { name }))
  await waitFor(() => expect(screen.queryByLabelText('Added to cart')).toBeNull())
})
