// TOOLS=<folder with playwright-core> [SITE=...] node check.mjs [--only 'Suggest|Dropdown'] [--order]
// Every shared control by mouse, keyboard and touch, with its states. --order also buys one real product: give it a site whose
// backend uses its own Redis database (README.md), so that nobody's cart is touched.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { parseArgs } from 'node:util'
const { values } = parseArgs({ options: { only: { type: 'string', default: '.' }, order: { type: 'boolean' }, shots: { type: 'string' } } })
const { chromium } = createRequire(process.env.TOOLS + '/x.js')('playwright-core')
const baseURL = process.env.SITE ?? 'http://localhost:5173'
const password = readFileSync(new URL('../../.env', import.meta.url), 'utf8').match(/^DEMO_PASSWORD=(\S+)/m)[1]
const desktop = { viewport: { width: 1440, height: 900 } }
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
// The address changes a moment before the page does: wait for the page.
const holds = async (get, value) => { for (let i = 0; i < 40 && await get() !== value; i++) await new Promise(r => setTimeout(r, 50)); assert.equal(await get(), value) }
const store = '/stores/rodriguez-figueroa-and-sanchez-market-1'
const url = page => new URL(page.url()).pathname + new URL(page.url()).search
const box = page => page.getByRole('combobox', { name: 'Search products' })
const options = page => page.locator('.suggest [role="option"]')
const shot = async (page, name) => { if (values.shots) await page.screenshot({ path: `${values.shots}/${name}.jpg`, type: 'jpeg', quality: 82 }) }
const signIn = async (page, who = 'customer') => {
  await page.goto('/signin')
  await page.getByLabel('Email').fill(who + '@demo.test'); await page.locator('#password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click(); await page.getByText('Sign out').waitFor()
}

async function suggestKeyboard(page) {
  await page.goto('/products?category=Home')
  await box(page).focus()
  assert.equal(await page.locator('.suggest').count(), 0, 'focus alone must not open it')
  await page.keyboard.type('bo')
  await page.getByText(/^[\d,]+ results$/).waitFor()
  const first = options(page).first()
  assert.equal(await first.locator('.suggest-text').innerText(), 'Boots')
  assert.deepEqual([await first.locator('.suggest-typed').innerText(), await first.locator('b').innerText()], ['Bo', 'ots'])
  assert.ok(await options(page).count() <= 8, 'at most 8 suggestions')
  await page.keyboard.press('ArrowDown')
  assert.equal(await box(page).getAttribute('aria-activedescendant'), await first.getAttribute('id'))
  await shot(page, 'suggest-keyboard')
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp')
  assert.ok(await box(page).evaluate(el => el === document.activeElement), 'focus stays in the field')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.suggest').count(), 0); assert.equal(await box(page).inputValue(), 'bo')
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter')
  await page.waitForURL(/\/search\?q=Boots&category=Footwear/); await page.getByRole('heading', { name: 'Results for "Boots"' }).waitFor()
  await box(page).fill('honey'); await page.keyboard.press('Enter'); await page.waitForURL(/q=honey$/)
  await page.keyboard.press('Escape')
  return 'opens on typing, arrows, Escape closes and keeps the text, Enter opens the choice or searches the text'
}
async function suggestMouse(page) {
  await page.goto('/products?category=Home')
  await box(page).pressSequentially('doyle'); await options(page).filter({ hasText: 'Doyle Ltd Shop' }).click()
  await page.getByRole('heading', { name: 'Doyle Ltd Shop' }).waitFor()
  await box(page).pressSequentially('zzzzqq'); await page.locator('.suggest-empty').waitFor(); await shot(page, 'suggest-none')
  await page.mouse.click(20, 700); assert.equal(await page.locator('.suggest').count(), 0, 'click outside closes')
  await page.route('**/api/search?**', route => route.fulfill({ status: 503, json: { status: 503, detail: 'x' } }))
  await box(page).fill('mug'); await page.waitForTimeout(400)
  assert.ok(await options(page).filter({ hasText: 'Mug' }).count(), 'types stay when search is down')
  await page.unroute('**/api/search?**')
  await box(page).fill('lamp'); await page.getByRole('button', { name: 'Search the shop' }).click(); await page.waitForURL(/q=lamp$/)
  await page.goto('/'); await box(page).pressSequentially('mu'); await page.locator('.wall-spot[data-slug="home"].is-match').waitFor(); await shot(page, 'suggest-wall')
  return 'store by mouse, no result, click outside, search service down, search button, the wall still lights up'
}
async function suggestTouch(page) {
  await page.goto('/products')
  await box(page).tap(); await box(page).pressSequentially('ph'); await page.waitForTimeout(500); await shot(page, 'suggest-touch')
  for (const height of await options(page).evaluateAll(all => all.map(el => el.getBoundingClientRect().height))) assert.ok(height >= 44)
  await options(page).first().tap(); await page.waitForURL(/q=Phone(\+|%20)Case/)
  return 'tap opens Phone Case, rows at least 44px'
}
async function dropdown(page, touch) {
  await page.goto(store); const sort = page.getByLabel('Sort by'); await sort.waitFor()
  const press = target => touch ? target.tap() : target.click()
  await press(sort); await page.waitForTimeout(250); assert.ok(await sort.evaluate(el => el.matches(':open')), 'opens'); await shot(page, touch ? 'sort-touch' : 'sort-mouse')
  const row = sort.locator('option', { hasText: 'low to high' })
  assert.ok((await row.boundingBox()).height >= 44, 'row height')
  await press(row); await page.waitForURL(/sort=price_asc/)
  await holds(() => sort.inputValue(), 'price_asc'); assert.ok(!await sort.evaluate(el => el.matches(':open')), 'closes after a choice')
  if (touch) return 'opens, chooses and closes by tap'
  await sort.focus(); await page.keyboard.press('Space'); await page.waitForTimeout(250)
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.waitForURL(/sort=price_desc/)
  await page.keyboard.press('Space'); await page.waitForTimeout(250); await page.keyboard.press('Escape')
  assert.ok(!await sort.evaluate(el => el.matches(':open'))); await holds(() => sort.inputValue(), 'price_desc')
  await page.goto('/search?q=mug'); const both = await page.getByLabel('Sort by').locator('option:disabled').count(); assert.equal(both, 2, 'price sorting is greyed out until a currency is chosen')
  return 'mouse, Space, arrows, Enter, Escape; unavailable choices are greyed out'
}
async function filters(page) {
  await page.goto('/search?q=mug')
  await page.getByLabel('In stock only').focus(); await page.keyboard.press('Space'); await page.waitForURL(/inStock=true/)
  const chips = n => holds(() => page.locator('.chip').count(), n); await chips(1)
  await page.getByRole('combobox', { name: 'Currency' }).selectOption('ILS'); await page.waitForURL(/currency=ILS/); await chips(2)
  await page.getByLabel('Min price').fill('10'); await page.getByLabel('Max price').fill('80'); await page.keyboard.press('Enter'); await page.waitForURL(/maxPrice=80/)
  await chips(3)
  assert.deepEqual(await page.locator('.chip').allInnerTexts(), ['In stock only', 'ILS', '10 to 80 ILS'])
  await page.getByRole('button', { name: 'Remove filter: 10 to 80 ILS' }).click(); await page.waitForURL(u => !u.search.includes('Price')); await chips(2)
  await page.getByRole('button', { name: 'Clear all' }).click(); await page.waitForURL(/\?q=mug$/)
  return 'checkbox by Space, prices by Enter, one chip per filter, remove one and all'
}
async function filtersTouch(page) {
  await page.goto('/search?q=mug'); await page.locator('.product-card').first().waitFor()
  await page.locator('summary').tap(); await page.locator('.search-stock').tap(); await page.waitForURL(/inStock=true/)
  await page.waitForTimeout(500); await shot(page, 'filters-touch')
  await page.getByRole('button', { name: /^Show [\d,]+ results$/ }).tap()
  assert.ok(!await page.locator('.search-panel').evaluate(el => el.open)); await page.getByText('Filters (1)').waitFor()
  return 'panel, checkbox, "Show results" closes it'
}
/** The cart answers come from here, so the demo customer's real cart is left alone. */
async function cart(page) {
  await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 1, role: 'customer', fullName: 'Test' } }))
  const item = await (await page.request.get('/api/products/1000')).json(); let quantity = 0, slow = 600
  const answer = () => ({ store: quantity ? { id: item.storeId, slug: item.storeSlug, name: item.storeName, currency: item.currency } : null,
    items: quantity ? [{ productId: item.id, title: item.title, category: item.category, unitPrice: item.price, quantity, lineTotal: item.price * quantity, stockQty: item.stockQty, available: true }] : [],
    itemCount: quantity, subtotal: item.price * quantity, shippingFee: 4.99, total: item.price * quantity + 4.99 })
  await page.route('**/api/cart', route => route.fulfill({ json: answer() }))
  await page.route('**/api/cart/items/**', async route => { quantity = route.request().postDataJSON().quantity; await new Promise(r => setTimeout(r, slow)); await route.fulfill({ json: answer() }) })
  await page.goto('/products/1000')
  const add = page.locator('.add-product-detail .add-button')
  assert.ok(await page.getByRole('button', { name: 'Decrease quantity' }).isDisabled())
  await page.getByRole('button', { name: 'Increase quantity' }).click(); assert.equal(await page.getByLabel('Quantity', { exact: true }).inputValue(), '2')
  await add.click(); assert.equal(await add.getAttribute('data-state'), 'sending'); assert.equal(await add.innerText(), 'Adding…')
  await page.locator('.add-button[data-state="added"]').waitFor(); await page.waitForTimeout(300); await shot(page, 'added')
  const notice = page.getByRole('complementary', { name: 'Added to cart' })
  await page.waitForTimeout(2500); assert.ok(await notice.isVisible(), 'the notice must stay'); assert.equal(await add.innerText(), 'Add to cart')
  await page.keyboard.press('Escape'); assert.equal(await notice.count(), 0)
  await add.focus(); await page.keyboard.press('Enter'); await notice.waitFor(); assert.match(await notice.innerText(), /4 in your cart/)
  const focused = () => page.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent)
  assert.match(await focused(), /Everyday Steel Phone Case$/, 'focus stays on the button while it works')
  await page.keyboard.press('Tab'); assert.equal(await focused(), 'Close'); await page.keyboard.press('Tab'); assert.equal(await focused(), 'View cart')
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); assert.equal(await notice.count(), 0, 'the notice leaves when focus moves on')
  await add.focus(); await page.keyboard.press('Enter'); await notice.waitFor(); assert.match(await notice.innerText(), /6 in your cart/)
  await notice.getByRole('link', { name: 'View cart' }).click(); await page.waitForURL('/cart'); await notice.waitFor({ state: 'detached' })
  await page.getByRole('button', { name: /^Increase/ }).click(); await page.getByRole('link', { name: 'Cart (7)' }).waitFor()
  await page.goto(store); await page.locator('.product-card .add-button').first().waitFor()
  return 'stepper limits, sending, added, a notice that stays, Escape, Tab order and focus, cart count'
}
/** Text colours against the ground they are really drawn on, and control borders: WCAG 1.4.3 and 1.4.11. */
async function contrast(page) {
  await page.goto('/products')
  const token = await page.evaluate(() => { const s = getComputedStyle(document.documentElement); return Object.fromEntries(['ink', 'muted', 'madder', 'madder-dark', 'leaf', 'counter', 'paper', 'oak', 'on-dark', 'field', 'field-line', 'linen-cloth'].map(n => [n, s.getPropertyValue('--' + n).trim()])) })
  const lum = hex => { const [r, g, b] = hex.match(/\w\w/g).map(v => { v = parseInt(v, 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b }
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05) }
  // The darkest ground: the end of the page gradient under a grain line.
  const ground = '#e7d8c1', t = token
  const pairs = { 'text on grain': [t.ink, ground], 'muted on grain': [t.muted, ground], 'link on grain': [t.madder, ground], 'muted on panel': [t.muted, t.counter], 'muted on chosen row': [t.muted, '#f1e4cf'],
    'button': [t.paper, t.ink], 'button hover': [t.paper, t.oak], 'added': ['#ffffff', t.leaf], 'on dark grain': [t['on-dark'], '#50341d'], 'disabled text': [t.muted, t['linen-cloth']] }
  const lines = Object.entries(pairs).map(([name, p]) => [name, ratio(...p), 4.5]).concat([['field border', ratio(t['field-line'], t.counter), 3], ['field border on grain', ratio(t['field-line'], ground), 3], ['outline button border', ratio('#a48a72', t.counter), 3]])
  for (const [name, value, least] of lines) assert.ok(value >= least, `${name} ${value.toFixed(2)}`)
  return lines.map(([name, value]) => `${name} ${value.toFixed(1)}`).join(', ')
}
async function layout(page, widths) {
  const issues = [], paths = ['/', '/products?category=Home', '/search?q=mug&currency=ILS&inStock=true', '/products/1000', store, '/stores', '/signin', '/register', '/nothing', '/search?q=zzzzqq']
  for (const [width, height] of widths) for (const path of paths) {
    await page.setViewportSize({ width, height }); await page.goto(path); await page.waitForFunction(() => !document.querySelector('main .loading-state') && document.querySelector('main').innerText.length > 20)
    for (const issue of await page.evaluate(() => {
      const found = []
      if (document.documentElement.scrollWidth > document.documentElement.clientWidth) found.push('scrolls sideways')
      for (const el of document.querySelectorAll('button, input, select, .button, nav a, summary, [role=option]')) {
        if (!el.checkVisibility({ checkVisibilityCSS: true }) || el.closest('.photo-credit')) continue
        const r = (['checkbox', 'radio'].includes(el.type) ? el.closest('label') : el).getBoundingClientRect()
        if (r.height < 43.5 || r.width < 24) found.push(`${el.className || el.textContent} ${Math.round(r.width)}x${Math.round(r.height)}`)
      }
      return found
    })) issues.push(`${width} ${path} ${issue}`)
  }
  assert.ok(!issues.length, issues.join(' | '))
  return `${widths.map(w => w[0]).join(', ')} px, ${paths.length} pages: no sideways scroll, controls at least 44px high`
}
/** A list longer than the window must scroll inside itself, not end below the screen. */
async function shortWindow(page) {
  await page.goto('/products'); await box(page).pressSequentially('b'); await page.locator('.suggest').waitFor(); await page.waitForTimeout(400)
  const bottom = await page.locator('.suggest').evaluate(el => el.getBoundingClientRect().bottom); assert.ok(bottom <= 420, 'ends at ' + bottom)
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(200)
  assert.ok((await options(page).last().boundingBox()).y < 400); return 'the list ends inside the window and scrolls to the last choice'
}
async function reduced(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/products?category=Home'); await box(page).fill('bo'); await page.locator('.suggest').waitFor()
  await page.waitForTimeout(100)
  const longest = await page.evaluate(() => Math.max(0, ...document.getAnimations().map(a => +a.effect.getTiming().duration)))
  assert.ok(longest <= 1, 'animation of ' + longest + ' ms'); return 'no movement'
}
/** From every kind of page, one press on "Shop wall" opens the wall; and the header fits at every width. */
async function wayBack(page, who, paths, touch) {
  if (who !== 'guest') await signIn(page, who)
  const wall = page.getByRole('link', { name: 'Shop wall', exact: true }), atWall = async () => {
    await page.waitForURL(u => u.pathname === '/'); await page.locator('.shop-wall').waitFor()
    await holds(() => wall.first().getAttribute('aria-current'), 'page'); await holds(() => page.evaluate(() => scrollY), 0)
  }
  const open = async path => { await page.goto(path); await page.getByText(who === 'guest' ? 'Sign in' : 'Sign out').first().waitFor(); await page.waitForFunction(() => document.querySelector('main').innerText.length > 20); assert.equal(await wall.getAttribute('aria-current'), null) }
  for (const path of paths) {
    await open(path); await page.mouse.wheel(0, 500)
    if (touch) await wall.tap()
    else { await wall.click(); await atWall(); await open(path); await wall.focus(); await page.keyboard.press('Enter') }
    await atWall()
  }
  await open(paths[0]); await page.locator('.site-brand').click(); await atWall()
  for (const [name, path] of [['All products', '/products'], ['All stores', '/stores']]) {
    const link = page.locator('.site-places').getByText(name, { exact: true })
    await open(paths[0]); await (touch ? link.tap() : link.click()); await page.waitForURL(u => u.pathname === path)
    await holds(() => link.getAttribute('aria-current'), 'page')
  }
  assert.equal(await page.getByText(/^Demo /).count(), 0, 'no account name')
  await open(paths[0])
  const issues = []
  for (const width of touch ? [390, 360] : [1920, 1440, 1366, 1200, 1100, 1024, 900, 768]) {
    await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(150)
    issues.push(...await page.evaluate(width => {
      const found = [], shown = [...document.querySelectorAll('.site-brand, .site-search, .site-places > .button, .site-links > *')].filter(el => el.checkVisibility()).map(el => [el.className || el.textContent, el.getBoundingClientRect()])
      if (document.documentElement.scrollWidth > innerWidth) found.push(width + ' scrolls sideways')
      const top = name => document.querySelector(name).getBoundingClientRect(); if (top('.site-links').top >= top('.site-brand').bottom || width > 999 && top('.site-places').top >= top('.site-brand').bottom) found.push(width + ' wraps')
      shown.forEach(([a, p], i) => {
        if (p.left < 0 || p.right > innerWidth || p.height < 23 || a.includes('button') && p.height < 44 || a.includes('search') && p.width < 180) found.push(`${width} ${a} ${Math.round(p.left)}-${Math.round(p.right)}`)
        shown.slice(i + 1).forEach(([b, q]) => { if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) found.push(`${width} ${a} over ${b}`) })
      }); return found
    }, width)); await shot(page, `header-${who}-${width}`)
  }
  assert.ok(!issues.length, issues.join(' | '))
  return `${paths.length} pages by ${touch ? 'touch' : 'mouse and keyboard'}, the logo, All products, All stores, header fits`
}
/** Every category without the wall: from the shelf on All products, and from the row of names on a category page. */
async function reach(page, how) {
  const names = (await (await page.request.get('/api/categories')).json()).map(c => c.name); assert.equal(names.length, 12)
  for (const [from, row] of [['/products', '.section-shelf'], ['/products?category=Baby', '.category-links']]) for (const name of names) {
    await page.goto(from); const link = page.locator(row + ' a').filter({ hasText: name }); await link.waitFor()
    if (how === 'touch') await link.tap(); else if (how === 'mouse') await link.click(); else { await link.focus(); await page.keyboard.press('Enter') }
    await page.locator('main h1').filter({ hasText: name }).waitFor(); assert.equal(url(page), '/products?category=' + name)
    await holds(() => page.locator('.category-links [aria-current]').innerText(), name)
    const box = await page.locator('.category-links [aria-current]').boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= page.viewportSize().width && box.height >= 44, name + ' is in view')
  }
  return '12 categories from the shelf and from the row, by ' + how
}
async function order(page) {
  await signIn(page)
  const before = await (await page.request.get('/api/cart')).json(); assert.equal(before.items.length, 0, 'the cart is not empty: stopped')
  await page.goto('/'); await box(page).pressSequentially('mu'); await options(page).first().click(); await page.waitForURL(/q=Mug/)
  await page.locator('.product-card .add-button').first().click(); const notice = page.locator('.cart-notice'); await notice.waitFor(); await shot(page, 'notice-card')
  await notice.getByRole('link', { name: 'Checkout' }).click(); await page.getByLabel('City').fill('Ramallah')
  const country = page.getByLabel('Country'); await country.click(); await country.locator('option', { hasText: 'Palestine' }).click()
  await page.getByText('Cash on delivery').click(); await shot(page, 'checkout-filled')
  await page.getByRole('button', { name: /^Place order/ }).click(); await page.waitForURL(/\/orders\/\d+\?placed=1/); await page.getByText('Thank you').waitFor(); await shot(page, 'order-placed')
  return 'suggestion, "+", notice, checkout, order ' + url(page).match(/\d+/)[0]
}
const groups = [['Suggestions, keyboard', suggestKeyboard, desktop], ['Suggestions, mouse', suggestMouse, desktop], ['Suggestions, touch', suggestTouch, phone],
  ['Dropdown, mouse and keyboard', page => dropdown(page, false), desktop], ['Dropdown, touch', page => dropdown(page, true), phone],
  ['Filters', filters, desktop], ['Filters, touch', filtersTouch, phone], ['Quantity, add and notice', cart, desktop], ['Contrast', contrast, desktop], ['Short window', shortWindow, { viewport: { width: 1280, height: 420 } }],
  ['Layout, wide', page => layout(page, [[1440, 900], [1024, 768]]), desktop], ['Layout, narrow', page => layout(page, [[768, 1024], [390, 844], [360, 740]]), desktop],
  ['Reduced motion', reduced, desktop],
  ...[['guest', ['/products?category=Home', '/products/1000', '/signin']], ['customer', ['/products?category=Home', '/products/1000', '/cart', '/checkout', '/orders', '/search?q=mug', '/stores']], ['merchant1', ['/merchant/1', '/merchant/1/orders', '/merchant/1/products']], ['admin', ['/admin']]]
    .flatMap(([who, paths]) => [[`Way back, ${who}`, page => wayBack(page, who, paths, false), desktop], [`Way back, ${who}, touch`, page => wayBack(page, who, paths, true), phone]]),
  ['Categories, mouse', page => reach(page, 'mouse'), { viewport: { width: 1024, height: 768 } }], ['Categories, keyboard', page => reach(page, 'keyboard'), desktop], ['Categories, touch', page => reach(page, 'touch'), phone], ...values.order ? [['Purchase', order, desktop]] : []].filter(([name]) => new RegExp(values.only, 'i').test(name))
const browser = await chromium.launch({ channel: 'msedge' })
async function worker() {
  for (let job; (job = groups.shift());) {
    const [name, run, options] = job, context = await browser.newContext({ baseURL, ...options }), page = await context.newPage(), errors = []
    page.setDefaultTimeout(9000); page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)) })
    try { const detail = await run(page); assert.ok(!errors.length, errors.join(' | ')); console.log('PASS', name, '-', detail) }
    catch (e) { process.exitCode = 1; console.log('FAIL', name, '-', url(page), e.message.replace(/\s+/g, ' ').slice(0, 700)); await page.screenshot({ path: (process.env.TEMP ?? '.') + '/fail-' + name.replace(/\W+/g, '-') + '.jpg', type: 'jpeg' }).catch(() => {}) }
    await context.close()
  }
}
await Promise.all([1, 2, 3, 4].map(worker)); await browser.close()
