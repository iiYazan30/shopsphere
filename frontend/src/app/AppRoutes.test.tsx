// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { findOnWall, sectionPath } from '../wall/sections'
import { AppRoutes } from './AppRoutes'
import { apiFetch } from '../api/client'
import { sampleProducts, sampleStore } from '../sample/sample-data'

const customer = { id: 1, email: 'customer@example.com', fullName: 'Rana Khalil', role: 'customer' }
const merchant = { ...customer, role: 'merchant' }
const categories = [{ name: 'Home', products: 57_000 }, { name: 'Garden', products: 12 }]
const [mug, planter, scarf] = sampleProducts
const storePath = `/stores/${sampleStore.slug}`

afterEach(() => {
  cleanup()
  document.cookie = 'XSRF-TOKEN=; Max-Age=0; path=/'
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function mockApi(answer?: (url: URL, init?: RequestInit) => Response | Promise<Response> | undefined) {
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    const url = new URL(path, 'http://localhost')
    const response = answer?.(url, init)
    if (response) return response
    switch (url.pathname) {
      case '/api/auth/me': return problem(401, 'Sign in first.')
      case '/api/categories': return Response.json(categories)
      case `/api/stores/${sampleStore.slug}`: return Response.json({ ...sampleStore, products: 2 })
      case `/api/stores/${sampleStore.slug}/products`: return productPage([mug])
      case '/api/stores': return Response.json([sampleStore])
      case '/api/products': return productPage([mug])
      default: throw new Error(`Unexpected request to ${path}`)
    }
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function problem(status: number, detail: string, errors?: Record<string, string>) {
  return Response.json({ detail, errors }, { status })
}

function productPage(items: typeof sampleProducts, nextCursor: string | null = null) {
  return Response.json({ items, nextCursor })
}

function Location() {
  const { pathname, search } = useLocation()
  return <output aria-label="Location">{pathname}{search}</output>
}

function renderRoute(path: string) {
  const scrollTo = vi.fn()
  vi.stubGlobal('scrollTo', scrollTo)
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
      <Location />
    </MemoryRouter>,
  )
  return scrollTo
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

async function signIn() {
  await screen.findByLabelText('Email')
  fill('Email', customer.email)
  fill('Password', 'mypassword')
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

it('shows twelve shelf links without loading the catalog', async () => {
  const fetchMock = mockApi()
  renderRoute('/')

  const wall = screen.getByRole('region', { name: 'What are you looking for?' })
  const names = ['Apparel', 'Footwear', 'Books', 'Jewelry', 'Electronics', 'Beauty',
    'Grocery', 'Garden', 'Home', 'Sports', 'Toys', 'Baby']
  const links = within(wall).getAllByRole('link')
  expect(links.map(link => link.textContent)).toEqual(names)
  expect(links.map(link => link.getAttribute('href'))).toEqual(names.map(name => '/products?category=' + name))
  await screen.findByRole('link', { name: 'Sign in' })
  expect(fetchMock.mock.calls.map(([path]) => path)).toEqual(['/api/auth/me'])
  expect(screen.getByRole('link', { name: 'All products' }).getAttribute('href')).toBe('/products')
  expect(screen.getByRole('searchbox', { name: 'Search products' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Cart (0)' }).getAttribute('href')).toBe('/cart')
  expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toBeTruthy()
})

it('matches categories first, then item prefixes and individual words', () => {
  expect(findOnWall(' a ')).toBeNull()
  expect(findOnWall('missing')).toBeNull()
  expect(findOnWall(' Ho ')).toMatchObject({ section: { slug: 'home' } })
  expect(findOnWall('Ho')?.item).toBeUndefined()
  expect(findOnWall('cream')).toMatchObject({ section: { slug: 'beauty' }, item: 'Hand cream' })
  expect(findOnWall('smart w')?.item).toBe('Smart watch')
  expect(findOnWall('za’atar')?.item).toBe('Zaatar')
  expect(sectionPath('Home & garden')).toBe('/products?category=Home%20%26%20garden')
})

it('lights the matching shelf and submits a product search from the keyboard', async () => {
  mockApi(url => url.pathname === '/api/search'
    ? Response.json({ items: [], total: 0, categories: [], currencies: [], nextCursor: null }) : undefined)
  renderRoute('/')
  const input = screen.getByRole<HTMLInputElement>('searchbox')
  const hint = within(screen.getByRole('search')).getByRole('status')
  expect(input.getAttribute('aria-describedby')).toBe(hint.id)
  fill('Search products', 'home')
  expect(hint.textContent).toBe('Home. Press Enter to search all products.')
  fireEvent.keyDown(input, { key: 'Escape' })
  expect(input.value).toBe('')
  expect(hint.textContent).toBe('')
  expect(document.querySelector('.is-match')).toBeNull()
  fill('Search products', 'vase')
  expect(hint.textContent).toBe('Vase: in Home. Press Enter to search all products.')
  expect([...document.querySelectorAll('.wall-spot.is-match')]).toEqual([screen.getByRole('link', { name: 'Home' })])
  // jsdom does not perform the browser's implicit form submission on Enter.
  fireEvent.keyDown(input, { key: 'Enter' })
  act(() => input.form!.requestSubmit())
  await waitFor(() => expect(screen.getByLabelText('Location').textContent).toBe('/search?q=vase'))
  fill('Search products', 'mug')
  expect(screen.getByRole('search').querySelector('.search-hint')?.textContent).toBe('')
})

it('loads counts on demand, retries, keeps the list and closes on navigation', async () => {
  let calls = 0
  mockApi(url => {
    if (url.pathname === '/api/categories' && ++calls === 1) return problem(503, 'Busy')
  })
  renderRoute('/')
  const trigger = screen.getByRole('button', { name: 'All categories' })
  const dialog = document.querySelector<HTMLDialogElement>('.category-dialog')!
  dialog.showModal = () => { dialog.open = true }
  dialog.close = () => { dialog.open = false }
  expect(calls).toBe(0)
  fireEvent.click(trigger)
  expect(await within(dialog).findByRole('alert')).toBeTruthy()
  fireEvent.click(within(dialog).getByText('Try again'))
  const home = await within(dialog).findByRole('link', { name: 'Home 57,000 products' })
  expect(home.getAttribute('href')).toBe('/products?category=Home')
  expect(within(dialog).getByRole('link', { name: 'Garden 12 products' })).toBeTruthy()
  fireEvent.click(within(dialog).getByText('Close'))
  expect(document.activeElement).toBe(trigger)
  fireEvent.click(trigger)
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(dialog.open).toBe(false)
  expect(document.activeElement).toBe(trigger)
  fireEvent.click(trigger)
  fireEvent.click(dialog)
  expect(dialog.open).toBe(false)
  fireEvent.click(trigger)
  expect(calls).toBe(2)
  fireEvent.click(home)
  expect(dialog.open).toBe(false)
  await screen.findByRole('heading', { level: 1, name: 'Home' })
})

it('leaves Ctrl-click alone and restores the shelf on Back without animations', async () => {
  function Back() {
    const navigate = useNavigate()
    return <button onClick={() => void navigate(-1)}>Back</button>
  }
  mockApi()
  const scroll = vi.fn()
  vi.stubGlobal('scrollTo', scroll)
  vi.stubGlobal('scrollY', 318)
  render(<StrictMode><MemoryRouter><AppRoutes /><Back /></MemoryRouter></StrictMode>)
  const shelf = screen.getByRole('link', { name: 'Home' })
  // Observe default prevention after React Router, then suppress jsdom's own navigation.
  const observe = vi.fn((event: MouseEvent) => {
    expect(event.defaultPrevented).toBe(false)
    event.preventDefault()
  })
  document.addEventListener('click', observe, { once: true })
  fireEvent.click(shelf, { ctrlKey: true })
  expect(observe).toHaveBeenCalledOnce()
  fireEvent.click(shelf)
  await screen.findByRole('heading', { level: 1, name: 'Home' })
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  const returned = await screen.findByRole('link', { name: 'Home' })
  expect(document.activeElement).toBe(returned)
  expect(scroll).toHaveBeenLastCalledWith(0, 318)
})

it('ignores the blank image and uses the selected photos for the shelf lights', async () => {
  mockApi()
  renderRoute('/')
  const stage = document.querySelector<HTMLElement>('.wall-stage')!
  const bay = stage.querySelector<HTMLElement>('.wall-bay')!
  const whole = stage.querySelector<HTMLImageElement>('.wall-whole img')!
  const first = bay.querySelector('img')!
  const src = vi.spyOn(whole, 'currentSrc', 'get').mockReturnValue(whole.src)
  fireEvent.load(whole)
  expect(stage.style.getPropertyValue('--photo-wide')).toBe('')
  src.mockReturnValue('http://localhost/wall.ABC.avif?cache=1')
  fireEvent.load(whole)
  expect(stage.style.getPropertyValue('--photo-wide')).toBe('url("http://localhost/wall.ABC.avif?cache=1")')
  vi.spyOn(first, 'currentSrc', 'get').mockReturnValue('http://localhost/bay.webp#photo')
  fireEvent.load(first)
  expect(bay.style.getPropertyValue('--photo-bay')).toBe('url("http://localhost/bay.webp#photo")')
  await screen.findByRole('link', { name: 'Sign in' })
})

it('unlocks after cancellation and navigates only once the next walk finishes', async () => {
  mockApi()
  renderRoute('/')
  const stage = document.querySelector<HTMLElement>('.wall-stage')!
  let finish!: () => void
  const finished = new Promise<void>(resolve => { finish = resolve })
  const animate = vi.fn()
    .mockImplementationOnce(() => ({ finished: Promise.reject(new DOMException('Cancelled', 'AbortError')), cancel: vi.fn() }))
    .mockReturnValueOnce({ finished, cancel: vi.fn() })
  stage.animate = animate
  const shelf = screen.getByRole('link', { name: 'Home' })
  fireEvent.click(shelf)
  fireEvent.click(screen.getByRole('link', { name: 'Garden' }))
  expect(animate).toHaveBeenCalledOnce()
  expect(stage.closest('.is-walking')).toBeTruthy()
  await waitFor(() => expect(stage.closest('.is-walking')).toBeNull())
  fireEvent.click(shelf, { detail: 0 })
  expect(screen.getByLabelText('Location').textContent).toBe('/')
  await act(async () => finish())
  await screen.findByRole('heading', { level: 1, name: 'Home' })
  expect(screen.getByLabelText('Location').textContent).toBe('/products?category=Home')
})

it('signs in and follows a safe next path', async () => {
  document.cookie = 'XSRF-TOKEN=login-token; path=/'
  const fetchMock = mockApi(url => url.pathname === '/api/auth/login' ? Response.json(customer) : undefined)
  const scrollTo = renderRoute('/signin?next=%2Fproducts%3Fcategory%3DHome')
  expect(scrollTo).not.toHaveBeenCalled()
  await signIn()

  const login = fetchMock.mock.calls.find(([path]) => path === '/api/auth/login')?.[1]
  expect(login?.method).toBe('POST')
  expect(new Headers(login?.headers).get('X-XSRF-TOKEN')).toBe('login-token')
  expect(JSON.parse(String(login?.body))).toEqual({ email: customer.email, password: 'mypassword' })
  expect(await screen.findByRole('heading', { level: 1, name: 'Home' })).toBeTruthy()
  expect(screen.getByText(customer.fullName)).toBeTruthy()
  expect(screen.getByLabelText('Location').textContent).toBe('/products?category=Home')
  expect(document.title).toBe('Home · ShopSphere')
  expect(document.activeElement).toBe(screen.getByRole('main'))
  expect(scrollTo).toHaveBeenCalledOnce()
})

it('shows the API message above the sign-in form when the password is wrong', async () => {
  document.cookie = 'XSRF-TOKEN=token; path=/'
  mockApi(url => url.pathname === '/api/auth/login' ? problem(401, 'Email or password is incorrect.') : undefined)
  renderRoute('/signin')
  await signIn()

  expect((await screen.findByRole('alert')).textContent).toBe('Email or password is incorrect.')
  expect(screen.getByLabelText('Location').textContent).toBe('/signin')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Sign in' }).disabled).toBe(false)
})

it.each(['//example.org', '/\\example.org', '/\t/example.org', 'https://example.org'])('ignores unsafe next %j', async next => {
  document.cookie = 'XSRF-TOKEN=token; path=/'
  mockApi(url => url.pathname === '/api/auth/login' ? Response.json(merchant) : undefined)
  renderRoute(`/signin?next=${encodeURIComponent(next)}`)
  await signIn()
  expect(await screen.findByRole('heading', { level: 1, name: 'My stores' })).toBeTruthy()
  expect(screen.getByLabelText('Location').textContent).toBe('/merchant')
})

it('shows merchant registration field errors and focuses the first invalid field', async () => {
  document.cookie = 'XSRF-TOKEN=token; path=/'
  const fetchMock = mockApi(url => url.pathname === '/api/auth/register-merchant'
    ? problem(400, 'Some fields are not valid.', { fullName: 'Use your full name', countryCode: 'Country is unavailable' })
    : undefined)
  renderRoute('/register')
  await screen.findByLabelText('Full name')
  fill('Full name', 'Rana')
  fill('Email', 'rana@example.com')
  fill('Password', 'mypassword')
  fireEvent.click(screen.getByLabelText('Open a store'))
  fill('Business name', 'Olive Market')
  fill('Country', 'PS')
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

  expect(await screen.findByText('Use your full name')).toBeTruthy()
  expect(screen.getByLabelText('Full name').getAttribute('aria-describedby')).toBe('fullName-error')
  expect(screen.getByLabelText('Country').getAttribute('aria-describedby')).toBe('countryCode-error')
  expect(document.activeElement).toBe(screen.getByLabelText('Full name'))
  const registration = fetchMock.mock.calls.find(([path]) => path === '/api/auth/register-merchant')?.[1]
  expect(JSON.parse(String(registration?.body))).toMatchObject({ countryCode: 'PS', businessName: 'Olive Market' })
})

it('requests the products while the store is still loading', async () => {
  let finishStore!: (response: Response) => void
  const pending = new Promise<Response>(resolve => { finishStore = resolve })
  const fetchMock = mockApi(url => url.pathname === `/api${storePath}` ? pending : undefined)
  renderRoute(storePath)

  expect(fetchMock).toHaveBeenCalledWith(`/api${storePath}`, expect.anything())
  expect(fetchMock).toHaveBeenCalledWith(`/api${storePath}/products?sort=newest&limit=24`, expect.anything())
  expect(screen.getByText('Loading store').closest('.loading-state')?.getAttribute('role')).toBe('status')
  expect(screen.queryByRole('heading', { name: 'Products' })).toBeNull()

  finishStore(Response.json({ ...sampleStore, products: 1 }))
  expect(await screen.findByRole('heading', { name: sampleStore.name })).toBeTruthy()
  expect(await screen.findByRole('link', { name: mug.title })).toBeTruthy()
})

it('retries the store and catalog together after a failure', async () => {
  let failed = true
  mockApi(url => failed && url.pathname.startsWith(`/api${storePath}`) ? problem(503, 'Busy') : undefined)
  renderRoute(storePath)
  expect((await screen.findByRole('alert')).textContent).toBe('We could not load this store.')
  expect(screen.queryByText('We could not load products.')).toBeNull()
  failed = false
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('heading', { name: sampleStore.name })).toBeTruthy()
  expect(await screen.findByRole('link', { name: mug.title })).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('reads category and sort from the URL and keeps focus on query-only changes', async () => {
  const fetchMock = mockApi()
  const scrollTo = renderRoute(`${storePath}?category=Home&sort=price_asc`)
  await screen.findByRole('link', { name: mug.title })
  const filters = screen.getByRole('navigation', { name: 'Product categories' })
  expect(within(filters).getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBe('true')
  expect(fetchMock).toHaveBeenCalledWith(`/api${storePath}/products?sort=price_asc&limit=24&category=Home`, expect.anything())

  const sort = screen.getByLabelText('Sort by')
  sort.focus()
  fireEvent.change(sort, { target: { value: 'price_desc' } })
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(`/api${storePath}/products?sort=price_desc&limit=24&category=Home`, expect.anything()))
  expect(screen.getByLabelText('Location').textContent).toBe(`${storePath}?category=Home&sort=price_desc`)
  expect(document.activeElement).toBe(sort)
  expect(scrollTo).not.toHaveBeenCalled()
})

it('appends products using the cursor and retries a failed next page', async () => {
  let nextCalls = 0
  const fetchMock = mockApi(url => {
    if (url.pathname !== `/api${storePath}/products`) return
    if (!url.searchParams.has('cursor')) return productPage([mug], '48.00_1')
    return ++nextCalls === 1 ? problem(503, 'Busy') : productPage([planter])
  })
  renderRoute(`${storePath}?sort=price_asc`)
  fireEvent.click(await screen.findByRole('button', { name: 'Show more' }))
  expect(await screen.findByText('We could not load more products.')).toBeTruthy()
  expect(screen.getByRole('link', { name: mug.title })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

  expect(await screen.findByRole('link', { name: planter.title })).toBeTruthy()
  expect(screen.getByRole('link', { name: mug.title })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
  expect(fetchMock.mock.calls.filter(([path]) => path === `/api${storePath}/products?sort=price_asc&limit=24&cursor=48.00_1`)).toHaveLength(2)
})

it('leads from a category to its types and shows its count', async () => {
  mockApi()
  renderRoute('/products?category=Home')
  const types = screen.getByRole('navigation', { name: 'Types in Home' })
  expect(within(types).getAllByRole('link')).toHaveLength(7)
  expect(within(types).getByRole('link', { name: 'Mug' }).getAttribute('href')).toBe('/search?q=Mug&category=Home')
  expect(await screen.findByText('57,000 products, newest first')).toBeTruthy()
})

it('shows the categories when the address names none that exists', async () => {
  mockApi()
  renderRoute('/products?category=constructor')
  expect(await screen.findByRole('heading', { name: 'constructor' })).toBeTruthy()
})

it('does not sort by price across stores with different currencies', async () => {
  const fetchMock = mockApi()
  renderRoute('/products?sort=price_asc')
  await screen.findByRole('link', { name: mug.title })
  expect(screen.queryByLabelText('Sort by')).toBeNull()
  expect(fetchMock).toHaveBeenCalledWith('/api/products?sort=newest&limit=24', expect.anything())
})

it('ignores a late answer from the previous category', async () => {
  let finishOld!: (response: Response) => void
  const old = new Promise<Response>(resolve => { finishOld = resolve })
  const fetchMock = mockApi(url => {
    if (url.pathname !== '/api/products') return
    return url.searchParams.get('category') === 'Home' ? old : productPage([planter])
  })
  renderRoute('/products?category=Home')
  fireEvent.click(await screen.findByRole('link', { name: 'Garden' }))
  await screen.findByRole('link', { name: planter.title })

  const initial = fetchMock.mock.calls.find(([path]) => path.includes('category=Home'))
  expect(initial?.[1]?.signal?.aborted).toBe(true)
  await act(async () => finishOld(productPage([mug])))
  expect(screen.queryByRole('link', { name: mug.title })).toBeNull()
  expect(screen.getByRole('link', { name: planter.title })).toBeTruthy()
})

it('uses the last store id for the next page', async () => {
  const stores = Array.from({ length: 24 }, (_, index) => ({ ...sampleStore, id: index + 10, slug: `store-${index}`, name: `Store ${index}` }))
  const fetchMock = mockApi(url => url.pathname === '/api/stores'
    ? Response.json(url.searchParams.has('after') ? [{ ...sampleStore, newest: [mug, scarf] }] : stores)
    : undefined)
  renderRoute('/stores')
  fireEvent.click(await screen.findByRole('button', { name: 'Show more' }))
  const link = await screen.findByRole('link', { name: sampleStore.name })
  expect([...link.querySelectorAll('img')].map(image => image.src.match(/card\/([a-z]+)/)?.[1])).toEqual(['mug', 'scarf'])
  expect(screen.getByRole('link', { name: 'Store 0' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
  expect(fetchMock).toHaveBeenCalledWith('/api/stores?limit=24&after=33', expect.anything())
})

it('shows a sold-out product with links and excludes it from the other products', async () => {
  mockApi(url => {
    if (url.pathname === '/api/products/2') return Response.json({ ...planter, sku: 'SKU-2' })
    if (url.pathname.endsWith('/products')) return productPage([planter, mug, scarf])
  })
  renderRoute('/products/2')

  expect(await screen.findByRole('heading', { level: 1, name: planter.title })).toBeTruthy()
  expect(screen.getByText('Sold out')).toBeTruthy()
  expect(screen.getByText('SKU-2')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Garden' }).getAttribute('href')).toBe('/products?category=Garden')
  const related = screen.getByRole('region', { name: 'More from this store' })
  expect(await within(related).findByRole('link', { name: mug.title })).toBeTruthy()
  expect(within(related).queryByRole('link', { name: planter.title })).toBeNull()
})

it.each(['/products/999', '/stores/missing', '/unknown'])('shows page not found for %s', async path => {
  mockApi(url => url.pathname === '/api/products/999' || url.pathname.startsWith('/api/stores/missing')
    ? problem(404, 'Missing') : undefined)
  renderRoute(path)
  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeTruthy()
  expect(screen.getAllByRole('heading')).toHaveLength(1)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('link', { name: 'Browse products' }).getAttribute('href')).toBe('/products')
})

it('redirects a guest away from the merchant page', async () => {
  mockApi()
  renderRoute('/merchant')
  await screen.findByRole('heading', { level: 1, name: 'Sign in' })
  expect(screen.getByLabelText('Location').textContent).toBe('/signin?next=%2Fmerchant')
})

it('denies the merchant page to a customer', async () => {
  mockApi(url => url.pathname === '/api/auth/me' ? Response.json(customer) : undefined)
  renderRoute('/merchant')
  expect(await screen.findByText('This page is for merchants.')).toBeTruthy()
  expect(screen.getByLabelText('Location').textContent).toBe('/merchant')
})

it('shows the merchant page to merchants and ends the session on a later 401', async () => {
  mockApi(url => {
    if (url.pathname === '/api/auth/me') return Response.json(merchant)
    if (url.pathname === '/api/merchant/stores') return Response.json([])
    if (url.pathname === '/api/private') return problem(401, 'Session ended.')
  })
  renderRoute('/merchant')
  expect(await screen.findByText('You have no stores yet.')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'My stores' }).getAttribute('href')).toBe('/merchant')
  await act(async () => { await expect(apiFetch('/private')).rejects.toMatchObject({ status: 401 }) })
  expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeTruthy()
  expect(screen.getByLabelText('Location').textContent).toBe('/signin?next=%2Fmerchant')
})
