// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { sampleProducts } from '../sample/sample-data'
import { findOnWall } from '../wall/sections'
import { SearchBox } from './SearchBox'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function Location() {
  const { pathname, search } = useLocation()
  return <span data-testid="url">{pathname}{search}</span>
}

function setup(path = '/') {
  vi.useFakeTimers()
  const fetch = vi.fn(async (_path: string, _init: RequestInit) => Response.json({ items: [], total: 1 }))
  vi.stubGlobal('fetch', fetch)
  const onMatch = vi.fn()
  render(
    <MemoryRouter initialEntries={[path]}>
      <SearchBox onMatch={onMatch} />
      <Location />
      <button>Outside</button>
    </MemoryRouter>,
  )
  const input = screen.getByRole<HTMLInputElement>('combobox')
  input.focus()
  return {
    input, fetch, onMatch,
    type: (value: string) => fireEvent.change(input, { target: { value } }),
    key: (key: string) => fireEvent.keyDown(input, { key }),
    url: () => screen.getByTestId('url').textContent,
  }
}

async function tick(ms = 180) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms) })
}

it('groups local options immediately, then adds two distinct matching stores and the current total', async () => {
  const { type, fetch, url } = setup()
  const store = (storeName: string, storeSlug: string) => ({ ...sampleProducts[0], storeName, storeSlug })
  const first = store('The Bookshop', 'bookshop')
  fetch.mockResolvedValue(Response.json({
    items: [first, first, store('Rainbow', 'rainbow'), store('Boot Shop', 'boots'), store('Books', 'books')], total: 655,
  }))
  type('b')
  expect(within(screen.getByRole('group', { name: 'Products' })).getAllByRole('option')).toHaveLength(4)
  await tick()
  expect(fetch).not.toHaveBeenCalled()
  type('bo')
  expect(screen.getAllByRole('group')).toHaveLength(2)
  expect(screen.getByText('Searching…')).toBeTruthy()
  await tick(179)
  expect(fetch).not.toHaveBeenCalled()
  await tick(1)
  expect(fetch).toHaveBeenCalledWith('/api/search?q=bo&limit=8', expect.objectContaining({ signal: expect.any(AbortSignal) }))
  const groups = screen.getAllByRole('group')
  expect(groups.map(group => group.querySelector('p')?.textContent)).toEqual(['Products', 'Categories', 'Stores'])
  expect(within(groups[0]).getAllByRole('option')).toHaveLength(3)
  expect(within(groups[1]).getAllByRole('option')).toHaveLength(1)
  expect(within(groups[2]).getAllByRole('option').map(item => item.querySelector('.suggest-text')?.textContent))
    .toEqual(['The Bookshop', 'Boot Shop'])
  expect(screen.getAllByRole('option')).toHaveLength(7)
  expect(screen.getByRole('status').textContent).toBe('7 suggestions')
  expect(screen.getByText('655 results')).toBeTruthy()
  type('boo')
  expect(screen.queryByRole('group', { name: 'Stores' })).toBeNull()
  expect(screen.queryByText('655 results')).toBeNull()
  fetch.mockResolvedValue(Response.json({ items: [first], total: 1 }))
  await tick()
  fireEvent.click(screen.getByRole('option', { name: 'The Bookshop Store' }))
  expect(url()).toBe('/stores/bookshop')
})

it('prioritizes the first word and keeps the original spelling across word and apostrophe matches', () => {
  const { type } = setup()
  type('watch')
  const [watch, smart] = screen.getAllByRole('option')
  expect(watch.querySelector('.suggest-text')?.textContent).toBe('Watch')
  expect(smart.querySelector('b')?.textContent).toBe('Smart ')
  type('PHONE c')
  const name = screen.getByRole('option', { name: 'Phone Case in Electronics' }).querySelector('.suggest-text')!
  expect(name.textContent).toBe('Phone Case')
  expect(name.querySelector('.suggest-typed')?.textContent).toBe('Phone C')
  expect(name.querySelector('b')?.textContent).toBe('ase')
  type('zaa')
  expect(screen.getByText("Za'a").parentElement?.textContent).toBe("Za'atar")
})

it('wraps, keeps DOM focus, restores text editing and opens the active product', () => {
  const { input, type, key, onMatch, url } = setup()
  type('phone c')
  expect(onMatch).toHaveBeenLastCalledWith(findOnWall('phone c'))
  const [product, all] = screen.getAllByRole('option')
  key('ArrowDown')
  expect(input.getAttribute('aria-activedescendant')).toBe(product.id)
  expect(onMatch).toHaveBeenLastCalledWith(findOnWall('Electronics'))
  fireEvent.pointerOver(all)
  expect(product.getAttribute('aria-selected')).toBe('true')
  key('ArrowUp')
  expect(all.getAttribute('aria-selected')).toBe('true')
  key('ArrowDown')
  expect(document.activeElement).toBe(input)
  for (const arrow of ['Home', 'End', 'ArrowRight', 'ArrowLeft']) {
    expect(key(arrow)).toBe(true)
    expect(input.hasAttribute('aria-activedescendant')).toBe(false)
    key('ArrowDown')
  }
  key('Enter')
  expect(url()).toBe('/search?q=Phone+Case&category=Electronics')
  expect(screen.getByRole<HTMLInputElement>('combobox').value).toBe('Phone Case')
  expect(screen.queryByRole('listbox')).toBeNull()
})

it('clears selection on typing, closes then clears with Escape, and submits plain text', () => {
  const { input, type, key, onMatch, url } = setup()
  type('ho')
  key('ArrowDown')
  type('home')
  expect(input.hasAttribute('aria-activedescendant')).toBe(false)
  key('Escape')
  expect(input.value).toBe('home')
  expect(screen.queryByRole('status')).toBeNull()
  key('ArrowDown')
  expect(screen.getAllByRole('option')[0].getAttribute('aria-selected')).toBe('true')
  expect(onMatch).toHaveBeenLastCalledWith(findOnWall('Home'))
  key('Escape')
  key('Escape')
  expect(input.value).toBe('')
  expect(onMatch).toHaveBeenLastCalledWith(null)
  type('  red mug  ')
  key('Enter')
  expect(url()).toBe('/search?q=red+mug')
})

it('opens on click, closes on Tab or outside interaction, and lets a pointer choose a category', () => {
  const { input, key, url } = setup('/search?q=home')
  expect(screen.queryByRole('listbox')).toBeNull()
  fireEvent.click(input)
  key('Tab')
  expect(screen.queryByRole('listbox')).toBeNull()
  fireEvent.click(input)
  fireEvent.click(document.body)
  expect(screen.queryByRole('listbox')).toBeNull()
  fireEvent.click(input)
  act(() => screen.getByText('Outside').focus())
  expect(screen.queryByRole('listbox')).toBeNull()
  input.focus()
  fireEvent.click(input)
  const home = screen.getByRole('option', { name: 'Home Category' })
  expect(fireEvent.pointerDown(home)).toBe(false)
  expect(document.activeElement).toBe(input)
  fireEvent.click(home)
  expect(url()).toBe('/products?category=Home')
  expect(screen.getByRole<HTMLInputElement>('combobox').value).toBe('')
})

it('aborts superseded work, ignores late answers and aborts on submit', async () => {
  const { fetch, type, input } = setup()
  let finish: (response: Response) => void
  fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  type('ab')
  await tick()
  type('cd')
  expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true)
  await tick()
  await act(async () => finish(Response.json({ items: [], total: 35 })))
  expect(screen.getByText('1 result')).toBeTruthy()
  type('ef')
  expect(screen.queryByText('1 result')).toBeNull()
  await tick()
  fireEvent.submit(input.form!)
  expect(fetch.mock.calls[2][1].signal?.aborted).toBe(true)
  expect(screen.queryByRole('listbox')).toBeNull()
})

it('offers browsing only when local and live matches are both empty', async () => {
  const { fetch, type, url } = setup()
  fetch.mockImplementation(async () => Response.json({ items: [], total: 0 }))
  type('mug')
  await tick()
  expect(screen.getByText('0 results')).toBeTruthy()
  type('zzzz')
  await tick()
  expect(screen.getAllByRole('option')).toHaveLength(1)
  expect(screen.getByRole('status').textContent).toBe('No products match “zzzz”. Check the spelling, or browse the shop.')
  fireEvent.click(screen.getByRole('option', { name: 'Browse all products' }))
  expect(url()).toBe('/products')
})

it('keeps local options and omits the count after a failed lookup', async () => {
  const { fetch, type, key, url } = setup()
  fetch.mockRejectedValue(new Error('Offline'))
  type('mug')
  await tick()
  expect(screen.getByRole('option', { name: 'Mug in Home' })).toBeTruthy()
  expect(screen.getByRole('option', { name: 'Search all products for “mug”' }).querySelector('.suggest-note')?.textContent).toBe('')
  key('ArrowUp')
  key('Enter')
  expect(url()).toBe('/search?q=mug')
})
