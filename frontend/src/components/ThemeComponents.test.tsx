// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { sampleProducts, sampleStore } from '../sample/sample-data'
import { productThumb } from '../theme/stitch.js'
import { DataTable } from './DataTable'
import { ProductCard } from './ProductCard'
import { SiteHeader } from './SiteHeader'
import { EmptyState, ErrorState, LoadingState } from './States'

afterEach(cleanup)

it('draws a picture for a product of an unknown type in every category', () => {
  for (const category of ['Apparel', 'Baby', 'Beauty', 'Books', 'Electronics', 'Footwear', 'Garden', 'Grocery', 'Home',
    'Jewelry', 'Sports', 'Toys']) {
    expect(productThumb({ id: 1, title: 'Something new', category }).paths, category).not.toHaveLength(0)
  }
})

it('shows the site links and supplied cart count, and submits the search', () => {
  function Location() { return <output>{useLocation().pathname + useLocation().search}</output> }
  render(
    <MemoryRouter>
      <SiteHeader cartCount={3} />
      <Location />
    </MemoryRouter>,
  )

  expect(screen.getByRole('link', { name: 'ShopSphere' }).getAttribute('href')).toBe('/')
  expect(screen.queryByRole('link', { name: 'Products' })).toBeNull()
  expect(screen.getByRole('button', { name: 'All categories' }).getAttribute('aria-haspopup')).toBe('dialog')
  expect(screen.queryByRole('button', { name: 'Search' })).toBeNull()
  expect(screen.getByRole('link', { name: 'Stores' }).getAttribute('href')).toBe('/stores')
  expect(screen.getByText('Cart (3)')).toBeTruthy()
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '  mug  ' } })
  fireEvent.submit(screen.getByRole('search'))
  expect(screen.getByText('/search?q=mug')).toBeTruthy()
})

it('renders the product and uses the supplied store currency', () => {
  const product = { ...sampleProducts[0], currency: 'EUR' }
  const add = vi.fn()
  const { container } = render(
    <MemoryRouter><ProductCard product={product} onAddToCart={add} /></MemoryRouter>,
  )

  expect(screen.getByRole('heading', { name: 'Ceramic Mug' })).toBeTruthy()
  expect(screen.getByRole('link', { name: sampleStore.name }).getAttribute('href')).toBe('/stores/olive-and-loom')
  expect(screen.getByRole('link', { name: 'Ceramic Mug' }).getAttribute('href')).toBe('/products/1')
  expect(screen.getByText('€48.00')).toBeTruthy()
  expect(container.querySelector('svg[aria-hidden="true"] path')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /add to cart/i }))
  expect(add).toHaveBeenCalledWith(product)
})

it('replaces the add-to-cart action with Sold out at zero stock', () => {
  render(<MemoryRouter><ProductCard product={sampleProducts[1]} /></MemoryRouter>)

  expect(screen.getByText('Sold out')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /add to cart/i })).toBeNull()
})

it('associates table headers and caption and aligns numeric cells', () => {
  render(
    <DataTable
      caption="Orders"
      rows={[{ id: 'SS-1', items: 2 }]}
      rowKey={row => row.id}
      columns={[
        { id: 'order', heading: 'Order', cell: row => row.id },
        { id: 'items', heading: 'Items', cell: row => row.items, numeric: true },
      ]}
    />,
  )

  expect(screen.getByRole('table', { name: 'Orders' })).toBeTruthy()
  expect(screen.getByRole('region', { name: 'Orders' }).tabIndex).toBe(0)
  expect(screen.getAllByRole('columnheader').map(header => header.getAttribute('scope'))).toEqual(['col', 'col'])
  expect(screen.getByRole('columnheader', { name: 'Items' }).classList.contains('end')).toBe(true)
  expect(screen.getByRole('cell', { name: '2' }).classList.contains('end')).toBe(true)
})

it('announces loading and renders the stitched borders without a product', () => {
  const { container } = render(<LoadingState />)

  expect(screen.getByRole('status').textContent).toBe('Loading products')
  expect(container.querySelectorAll('svg path')).toHaveLength(2)
  expect(screen.queryByRole('img')).toBeNull()
})

it('renders the empty state and invokes its action', () => {
  const action = vi.fn()
  render(<EmptyState message="Your cart is empty." actionLabel="Browse products" onAction={action} />)

  expect(screen.getByRole('status').textContent).toBe('Your cart is empty.')
  fireEvent.click(screen.getByRole('button', { name: 'Browse products' }))
  expect(action).toHaveBeenCalledOnce()
})

it('announces the error and supports optional retry', () => {
  const retry = vi.fn()
  const error = { title: 'Orders unavailable', detail: 'We could not load the orders.' }
  const { rerender } = render(<ErrorState {...error} onRetry={retry} />)

  expect(screen.getByRole('heading', { name: error.title })).toBeTruthy()
  expect(screen.getByRole('alert').textContent).toContain(error.detail)
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(retry).toHaveBeenCalledOnce()
  rerender(<ErrorState {...error} />)
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
})
