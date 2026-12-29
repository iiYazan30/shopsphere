// PLAYWRIGHT_DIR=... node evidence/22-speed/states.mjs [screenshot folder]
// Opens every page at phone and desktop width four times: normal, API held back, API answering "nothing", API failing.
// Checks: no sideways scroll, no control under 44 px, no console error, and a visible loading, empty and error state
// whose "Try again" brings the page back. The failures are made in the browser: the servers are not touched.
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {parseEnv} from 'node:util'
const {chromium} = createRequire(resolve(process.env.PLAYWRIGHT_DIR, 'package.json'))('playwright-core')
const {DEMO_PASSWORD} = parseEnv(readFileSync(new URL('../../.env', import.meta.url), 'utf8'))
const base = 'http://localhost:5173', shots = process.argv[2]
const deadline = setTimeout(() => { console.log('FAIL  time limit of 4 minutes'); process.exit(1) }, 240000)
const browser = await chromium.launch({channel: 'msedge'})
const states = {}
for (const role of ['customer', 'merchant1', 'admin']) {
  const page = await browser.newPage()
  await page.goto(base + '/signin')
  await page.getByLabel('Email').fill(role + '@demo.test')
  await page.getByLabel('Password').fill(DEMO_PASSWORD)
  await page.getByRole('button', {name: 'Sign in', exact: true}).click()
  await page.locator('.account-name').waitFor({state: 'attached'})
  states[role] = await page.context().storageState()
  if (role === 'customer') {
    const ids = await page.evaluate(async () => {
      const get = path => fetch('/api' + path).then(r => r.json())
      const store = (await get('/stores?limit=1'))[0]
      const item = (await get(`/stores/${store.slug}/products`)).items.find(p => p.stockQty >= 5)
      await fetch('/api/cart/items/' + item.id + '?replace=true', {method: 'PUT', body: '{"quantity":1}', headers: {
        'Content-Type': 'application/json', 'X-XSRF-TOKEN': decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]+)/)[1])}})
      return {slug: store.slug, product: item.id, order: (await get('/my/orders')).items[0].id}
    })
    Object.assign(states, ids)
  }
}
const order = await (await browser.newContext({storageState: states.merchant1})).request.get(base + '/api/merchant/stores/1/orders?limit=1')
const shopOrder = (await order.json()).items[0].id
const pages = [
  ['home', '/'], ['stores', '/stores'], ['store', '/stores/' + states.slug], ['products', '/products'],
  ['product', '/products/' + states.product], ['search', '/search?q=bag'], ['sign in', '/signin'], ['register', '/register'],
  ['cart', '/cart', 'customer'], ['checkout', '/checkout', 'customer'], ['my orders', '/orders', 'customer'],
  ['my order', '/orders/' + states.order, 'customer'], ['overview', '/merchant/1', 'merchant1'],
  ['merchant orders', '/merchant/1/orders', 'merchant1'], ['merchant order', '/merchant/1/orders/' + shopOrder, 'merchant1'],
  ['merchant products', '/merchant/1/products', 'merchant1'], ['merchant product', '/merchant/1/products/' + states.product, 'merchant1'],
  ['new product', '/merchant/1/products/new', 'merchant1'], ['new store', '/merchant/new', 'merchant1'], ['admin', '/admin', 'admin'],
]
const plain = ['sign in', 'register', 'new product', 'new store'] // forms: nothing of their own to load
const single = ['product', 'my order', 'merchant order', 'merchant product'] // one row: it exists or it is a 404
const keep = /\/api\/(auth\/me|merchant\/stores)$/ // signing in and the merchant's own store list still work
function nothing(url) { // what the API answers when there is no data
  const path = url.pathname
  if (/\/dashboard$/.test(path)) return {currency: 'ILS', from: '2026-12-01', to: '2026-12-02', revenue: 0, orders: 0, averageOrder: 0,
    previousRevenue: 0, days: [{date: '2026-12-01', orders: 0, revenue: 0}, {date: '2026-12-02', orders: 0, revenue: 0}], statuses: [], topProducts: [], lowStock: 0}
  if (path === '/api/cart') return {store: null, items: [], subtotal: 0, shipping: 0, tax: 0, total: 0}
  if (path === '/api/search') return {items: [], nextCursor: null, total: 0, categories: [], currencies: []}
  if (/\/(categories|stores)$/.test(path)) return []
  if (/\/stores\/[^/]+$/.test(path)) return {id: 1, name: 'Empty store', slug: 'x', currency: 'ILS', products: 0}
  return {items: [], nextCursor: null}
}
let bad = 0
const report = (ok, ...text) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', ...text) }
const look = page => page.evaluate(() => ({
  scroll: document.documentElement.scrollWidth - innerWidth,
  small: [...document.querySelectorAll('a,button,input:not([type=checkbox],[type=radio]),select')].filter(e => {
    const b = e.getBoundingClientRect(); return b.width && b.height < 43.5 && !e.closest('.skip-link')
  }).map(e => (e.textContent || e.name) + ' ' + Math.round(e.getBoundingClientRect().height)).slice(0, 4),
  loading: document.querySelectorAll('.loading-state').length, alerts: document.querySelectorAll('[role=alert]').length,
  retry: [...document.querySelectorAll('button')].filter(b => b.textContent === 'Try again').length,
  text: document.querySelector('main').innerText.replace(/\s+/g, ' ').trim(),
}))
async function check(width, [name, path, role]) {
  const context = await browser.newContext({storageState: role && states[role], viewport: {width, height: width < 600 ? 844 : 900},
    isMobile: width < 600, hasTouch: width < 600, deviceScaleFactor: shots ? 2 : 1})
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  let mode = 'normal', errors = [], held = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => m.type() === 'error' && !(m.text().includes('401') && !role) && mode !== 'failing' && errors.push(m.text().slice(0, 120)))
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url())
    if (mode === 'normal' || keep.test(url.pathname)) return route.continue()
    if (mode === 'held') return void held.push(route)
    if (mode === 'failing') return route.fulfill({status: 500, contentType: 'application/problem+json', body: '{"title":"Internal Server Error"}'})
    return route.fulfill({json: nothing(url)})
  })
  const settle = () => page.waitForFunction(() => !document.querySelector('.loading-state') && document.querySelector('main').innerText.trim())
  const shot = kind => shots && page.screenshot({path: `${shots}/${name.replaceAll(' ', '-')}-${kind}-${width}.png`, fullPage: true})
  const fits = r => r.scroll <= 0 && !r.small.length
  try {
    await page.goto(base + path, {waitUntil: 'networkidle'}); await settle()
    let r = await look(page)
    report(fits(r) && !r.alerts && !errors.length, width, name, 'normal', fits(r) ? '' : JSON.stringify([r.scroll, r.small]), errors.join(' | '))
    await shot('normal')
    if (!plain.includes(name)) {
      errors = []; mode = 'held'
      await page.reload({waitUntil: 'domcontentloaded'}); await page.locator('.loading-state').first().waitFor({state: 'attached'})
      r = await look(page); report(r.loading && fits(r) && !errors.length, width, name, 'loading', r.loading + ' blocks', errors.join(' | '))
      await shot('loading')
      mode = 'normal'; for (const route of held.splice(0)) await route.abort().catch(() => {})
      mode = 'failing'; errors = []
      await page.goto(base + path, {waitUntil: 'networkidle'}); await settle()
      r = await look(page); report(r.alerts && r.retry && fits(r) && !errors.length, width, name, 'error', `${r.alerts} alerts, ${r.retry} retry`, r.retry ? '' : r.text.slice(0, 100), errors.join(' | '))
      await shot('error')
      mode = 'normal'
      while (await page.getByRole('button', {name: 'Try again'}).count()) {
        const left = await page.getByRole('button', {name: 'Try again'}).count()
        await page.getByRole('button', {name: 'Try again'}).first().click()
        await page.waitForFunction(n => [...document.querySelectorAll('button')].filter(b => b.textContent === 'Try again').length < n, left)
      }
      await page.waitForLoadState('networkidle'); await settle()
      r = await look(page); report(!r.alerts, width, name, 'try again', r.alerts ? r.text.slice(0, 100) : '')
      if (!single.includes(name)) {
        mode = 'empty'; errors = []
        await page.goto(base + path, {waitUntil: 'networkidle'}); await settle()
        r = await look(page); report(fits(r) && !r.alerts && !errors.length && /no |empty|nothing/i.test(r.text), width, name, 'empty', '"' + r.text.slice(-110) + '"', errors.join(' | '))
        await shot('empty')
      }
    }
  } catch (error) { report(false, width, name, mode, error.message.split('\n')[0]) }
  await context.close()
}
for (const width of [1280, 390]) for (const page of pages) await check(width, page)
await browser.close(); clearTimeout(deadline)
console.log(bad ? `== ${bad} PROBLEMS` : '== every page is fine'); process.exitCode = bad ? 1 : 0
