// @vitest-environment jsdom
import { existsSync } from 'node:fs'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { sampleProducts, sampleStore } from '../sample/sample-data'
import { photoOf, typeOf, typesOf } from '../photos/photos'
import photos from '../photos/photos.json'
import { DataTable } from './DataTable'
import { ProductCard } from './ProductCard'
import { SiteHeader } from './SiteHeader'
import { EmptyState, ErrorState, LoadingShelves } from './States'

afterEach(cleanup)

it('has a picture file in both sizes for each of the 69 types', () => {
  expect(Object.values(typesOf).flat().sort()).toEqual(Object.keys(photos).sort())
  expect(Object.keys(photos)).toHaveLength(69)
  for (const { name } of Object.values(photos).flat()) {
    for (const size of ['card', 'large']) expect(existsSync(`public/photos/${size}/${name}.webp`), name).toBe(true)
  }
})

it('gives a product the photo of its own type, always the same one', () => {
  expect(typeOf('Eco Cotton Baby Blanket')).toBe('Baby Blanket')
  expect(typeOf('Travel Silk Blanket')).toBe('Blanket')
  expect(typeOf('Something new')).toBeUndefined()
  const lamp = { id: 60_001, title: 'Eco Brass Lamp' }
  expect(photoOf(lamp)?.name).toMatch(/^lamp-/)
  expect(photoOf(lamp)).toBe(photoOf({ ...lamp, title: 'Limited Oak Lamp' }))
  expect(new Set([1, 2, 3].map(id => photoOf({ ...lamp, id })?.name)).size).toBe(3)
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
  const wall = screen.getByRole('link', { name: 'Shop wall' })
  expect(wall.getAttribute('href')).toBe('/')
  expect(wall.getAttribute('aria-current')).toBe('page')
  const products = screen.getByRole('link', { name: 'All products' })
  expect(products.getAttribute('href')).toBe('/products')
  expect(products.getAttribute('aria-current')).toBeNull()
  expect(screen.getByRole('button', { name: 'Search the shop' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'All stores' }).getAttribute('href')).toBe('/stores')
  expect(screen.getByText('Cart (3)')).toBeTruthy()
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '  mug  ' } })
  fireEvent.submit(screen.getByRole('search'))
  expect(screen.getByText('/search?q=mug')).toBeTruthy()
})

it('renders the product and uses the supplied store currency', () => {
  const product = { ...sampleProducts[0], currency: 'EUR' }
  const { container } = render(
    <MemoryRouter><ProductCard product={product} /></MemoryRouter>,
  )

  expect(screen.getByRole('heading', { name: 'Ceramic Mug' })).toBeTruthy()
  expect(screen.getByRole('link', { name: sampleStore.name }).getAttribute('href')).toBe('/stores/olive-and-loom')
  expect(screen.getByRole('link', { name: 'Ceramic Mug' }).getAttribute('href')).toBe('/products/1')
  expect(screen.getByText('€48.00')).toBeTruthy()
  expect(screen.getByText('In stock')).toBeTruthy()
  const image = container.querySelector('img')
  expect(image?.getAttribute('src')).toMatch(/^\/photos\/card\/mug-\d\.webp$/)
  expect([image?.getAttribute('loading'), image?.getAttribute('width'), image?.getAttribute('height')]).toEqual(['lazy', '440', '440'])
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

it('announces loading and keeps the place of the products', () => {
  const { container } = render(<LoadingShelves count={6} />)

  expect(screen.getByRole('status').textContent).toBe('Loading products')
  expect(container.querySelectorAll('.shelf')).toHaveLength(6)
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
