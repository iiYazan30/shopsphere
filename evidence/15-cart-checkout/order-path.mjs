// node order.mjs prefix width lose(0|1): a guest's whole path to a placed order
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
const [, , prefix, width, lose] = process.argv
const password = readFileSync('C:/Users/Hp/Desktop/Projects/Advance-Database/.env', 'utf8').match(/^DEMO_PASSWORD=(\S+)/m)[1]
const base = 'http://localhost:5173'
const browser = await chromium.launch({ channel: 'msedge' })
const page = await browser.newPage({ viewport: { width: +width, height: +width < 600 ? 844 : 900 }, deviceScaleFactor: 2 })
page.setDefaultTimeout(10000)
page.on('console', m => m.type() === 'error' && console.log('  console:', m.text().slice(0, 160)))
page.on('pageerror', e => console.log('  pageerror:', e.message))
let n = 0
async function shot(name) {
  await page.waitForLoadState('networkidle')
  const r = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
    small: [...document.querySelectorAll('a,button,input,select')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.height < 43.5 && !e.closest('.skip-link') }).map(e => (e.textContent || e.name) + ':' + Math.round(e.getBoundingClientRect().height)).slice(0, 5) }))
  console.log(++n, name, new URL(page.url()).pathname + new URL(page.url()).search, JSON.stringify(r))
  await page.screenshot({ path: `${prefix}-${name}.png` })
}
const api = path => page.evaluate(p => fetch('/api' + p).then(r => r.json()), path)
await page.goto(base); await page.waitForLoadState('networkidle')
const stores = await api('/stores?limit=24')
const find = async s => (await api(`/stores/${s.slug}/products?limit=24`)).items.filter(p => p.stockQty >= 5)
const [a, a2] = await find(stores[2]); const [b] = await find(stores[3])
await page.goto(`${base}/products/${a.id}`)
await page.getByLabel('Quantity').fill('2')
await page.getByRole('button', { name: `Add to cart: ${a.title}`, exact: true }).first().click()
await page.waitForURL(/signin/); await shot('signin')
await page.getByLabel('Email').fill('customer@demo.test'); await page.getByLabel('Password').fill(password)
await page.getByRole('button', { name: 'Sign in' }).click()
await page.waitForURL(`**/products/${a.id}`); await page.waitForLoadState('networkidle')
for (const i of (await api('/cart')).items) await page.evaluate(id => fetch('/api/cart/items/' + id, { method: 'DELETE', headers: { 'X-XSRF-TOKEN': document.cookie.match(/XSRF-TOKEN=([^;]+)/)[1] } }), i.productId)
await page.reload(); await page.waitForLoadState('networkidle')
const before = (await api('/my/orders')).items[0]
await page.getByLabel('Quantity').fill('2')
await page.getByRole('button', { name: `Add to cart: ${a.title}`, exact: true }).first().click()
await page.getByText('Added. 2 in your cart.').waitFor(); await shot('added')
// a second product of the same store, then one of another store
await page.goto(`${base}/products/${a2.id}`)
await page.getByRole('button', { name: `Add to cart: ${a2.title}`, exact: true }).first().click()
await page.getByText('Added. 1 in your cart.').waitFor()
await page.goto(`${base}/products/${b.id}`)
await page.getByRole('button', { name: `Add to cart: ${b.title}`, exact: true }).first().click()
await page.getByRole('dialog').waitFor(); await shot('other-store')
await page.keyboard.press('Escape')
await page.getByRole('dialog').waitFor({ state: 'hidden' })
console.log('  focus after Escape:', await page.evaluate(() => document.activeElement.getAttribute('aria-label')))
await page.getByRole('link', { name: /^Cart/ }).click()
await page.getByLabel(`Increase quantity for ${a.title}`).click()
await page.waitForFunction(() => /Cart \(4\)/.test(document.querySelector('header').textContent)); await shot('cart')
await page.getByRole('button', { name: 'Go to checkout' }).click()
await page.getByLabel('City').fill('Nablus'); await page.getByLabel('Country').selectOption('PS')
if (lose === '1') await page.getByLabel('Cash on delivery').check()
await shot('checkout')
const keys = []
await page.route('**/api/checkout', async (route, request) => {
  keys.push(request.headers()['idempotency-key'])
  if (lose === '1' && keys.length === 1) { await route.fetch(); return route.abort() }   // the order is placed, the answer is lost
  return route.continue()
})
const t = Date.now()
await page.getByRole('button', { name: /Place order/ }).click()
if (lose === '1') { await page.getByRole('alert').waitFor(); await shot('lost-answer'); await page.getByRole('button', { name: /Place order/ }).click() }
await page.waitForURL(/orders\/\d+\?placed=1/); await page.getByText('Thank you. Your order is placed.').waitFor()
console.log('  placed after ms:', Date.now() - t, 'requests:', keys.length, 'same key:', new Set(keys).size === 1)
await shot('order')
console.log('  header:', (await page.locator('header').innerText()).replace(/\n/g, ' '))
await page.getByRole('link', { name: 'My orders' }).click()
await page.getByRole('table').waitFor(); await shot('orders')
const list = (await api('/my/orders')).items
console.log('  new orders:', list.findIndex(o => o.id === before.id), 'of', list.length)
await browser.close()
