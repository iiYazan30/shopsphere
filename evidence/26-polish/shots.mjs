// TOOLS=<folder with playwright-core> [SITE=http://localhost:5173] node shots.mjs <output folder> [name filter]
// The same pages, states and sizes before and after, so the pictures can be compared. It only reads: nothing is added to a cart.
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync } from 'node:fs'
const { chromium } = createRequire(process.env.TOOLS + '/x.js')('playwright-core')
const site = process.env.SITE ?? 'http://localhost:5173'
const [out, only = '.'] = process.argv.slice(2)
const password = readFileSync(new URL('../../.env', import.meta.url), 'utf8').match(/^DEMO_PASSWORD=(\S+)/m)[1]
mkdirSync(out, { recursive: true })
const type = text => async page => { await page.locator('.site-search input').pressSequentially(text, { delay: 60 }); await page.waitForTimeout(900) }
const store = '/stores/rodriguez-figueroa-and-sanchez-market-1'
const shots = [
  ['home', '/'], ['home-suggest', '/', type('mu')],
  ['products', '/products'], ['category', '/products?category=Home'], ['suggest', '/products?category=Home', type('bo')],
  ['suggest-none', '/products?category=Home', type('zzzz')],
  ['search', '/search?q=mug'], ['search-filtered', '/search?q=mug&category=Home&currency=ILS&minPrice=10&maxPrice=80&inStock=true&sort=price_asc'],
  ['sort-open', store, async page => { const s = page.getByLabel('Sort by'); await s.focus(); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(400) }],
  ['product', '/products/1000'], ['product-sold-out', '/products/1'], ['stores', '/stores'], ['store', store],
  ['signin', '/signin'], ['register', '/register'], ['not-found', '/nothing-here'], ['search-empty', '/search?q=zzzzqq'], ['search-start', '/search'],
  ['cart', '/cart', null, 'customer'], ['checkout', '/checkout', null, 'customer'], ['orders', '/orders', null, 'customer'],
  ['order', '/orders', async page => { await page.locator('tbody a').first().click(); await page.locator('.order-totals').waitFor() }, 'customer'],
  ['merchant', '/merchant/1', null, 'merchant1'], ['merchant-products', '/merchant/1/products', null, 'merchant1'],
  ['merchant-product', '/merchant/1/products/1', null, 'merchant1'], ['merchant-orders', '/merchant/1/orders', null, 'merchant1'],
  ['admin', '/admin', null, 'admin'],
].filter(([name]) => new RegExp(only).test(name))
const screens = { desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } }
const browser = await chromium.launch({ channel: 'msedge' })
const states = {}
for (const who of new Set(shots.map(s => s[3]).filter(Boolean))) {
  const context = await browser.newContext({ baseURL: site }), page = await context.newPage()
  await page.goto('/signin')
  await page.getByLabel('Email').fill(who + '@demo.test'); await page.locator('#password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click(); await page.getByText('Sign out').waitFor()
  states[who] = await context.storageState(); await context.close()
}
const jobs = Object.entries(screens).flatMap(([screen, options]) => shots.map(shot => [screen, options, ...shot]))
async function worker() { for (let job; (job = jobs.shift());) await shoot(...job) }
async function shoot(screen, options, name, path, act, who) {
  const context = await browser.newContext({ baseURL: site, ...options, storageState: states[who] }), page = await context.newPage()
  page.on('pageerror', e => console.log(name, 'page error:', e.message))
  try {
    await page.goto(path); await page.waitForLoadState('networkidle'); await page.waitForTimeout(name.startsWith('home') ? 2200 : 300)
    if (act) await act(page)
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: `${out}/${name}-${screen}.jpg`, type: 'jpeg', quality: 80 })
  } catch (e) { console.log(name, screen, e.message.split('\n')[0]) }
  await context.close()
}
await Promise.all([1, 2, 3, 4].map(worker))
await browser.close()
