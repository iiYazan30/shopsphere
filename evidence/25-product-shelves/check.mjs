// node evidence/25-product-shelves/check.mjs [--only 'Layout|Filters'] [--order]
// TOOLS contains node_modules/playwright-core. Only --order uses the customer account.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { parseArgs, parseEnv } from 'node:util'

const { values } = parseArgs({ options: { order: { type: 'boolean' }, only: { type: 'string', default: '.' } } })
const only = new RegExp(values.only, 'i')
const baseURL = process.env.SITE || 'http://localhost:5173'
const tools = process.env.TOOLS || 'C:/Users/Hp/Desktop/Projects/Dental-Clinic-Manager-Website'
const photos = JSON.parse(readFileSync(new URL('../../frontend/src/photos/photos.json', import.meta.url)))
const types = Object.keys(photos).sort((a, b) => b.length - a.length)
const typeOf = title => types.find(type => title === type || title.endsWith(' ' + type))
const category = '/products?category=Home'
const search = '/search?q=mug'
const links = '.product-card .product-link'
const button = (page, name) => page.getByRole('button', { name, exact: true })
const visible = (page, selector) => page.locator(selector).first().waitFor()
let store, product, password, browser

async function get(page, path) {
  const response = await page.request.get('/api' + path)
  assert.ok(response.ok(), path + ' HTTP ' + response.status())
  return response.json()
}

async function answer(page, path, action) {
  const [response] = await Promise.all([
    page.waitForResponse(r => new URL(r.url()).pathname === '/api' + path),
    action(),
  ])
  assert.ok(response.ok(), path + ' HTTP ' + response.status())
  return response
}

async function cards(page, items) {
  assert.ok(items.length, 'no products')
  await page.waitForFunction(n => document.querySelectorAll('article.product-card').length >= n, items.length)
  const actual = await page.locator(links).evaluateAll(all => all.map(a => [a.pathname, a.innerText]))
  assert.deepEqual(actual, items.map(p => ['/products/' + p.id, p.title]), 'cards vs API')
}

async function images(page, expectedTypes) {
  // Bring in even the last lazy row, including images in horizontally scrolling shelves.
  const rows = await page.locator('article.product-card, .section-shelf a').evaluateAll(async elements =>
    Promise.all(elements.map(async el => {
      const img = el.querySelector('img')
      if (!img) throw Error('Missing image for ' + el.innerText)
      img.loading = 'eager'
      await img.decode().catch(() => {})
      return { title: el.querySelector('.product-link')?.innerText, file: new URL(img.src).pathname,
        width: img.naturalWidth, visible: img.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) }
    })))
  for (const row of rows) {
    const type = row.title ? typeOf(row.title) : expectedTypes.shift()
    assert.ok(row.width && row.visible, 'unloaded or hidden ' + row.file)
    assert.ok(photos[type]?.some(p => row.file === '/photos/card/' + p.name + '.webp'), row.title + ' ' + row.file)
  }
}

/** One third of the 12 categories: `part` is 0, 1 or 2, so that three pages share the work. */
async function categories(page, part) {
  await page.goto('/products')
  await visible(page, links)
  const typesOf = await page.evaluate(async () => (await import('/src/photos/photos.ts')).typesOf)
  assert.equal(Object.keys(typesOf).length, 12)
  assert.deepEqual(Object.values(typesOf).flat().sort(), [...types].sort())
  let total = 0
  const issues = []
  const mine = Object.entries(typesOf).slice(part * 4, part * 4 + 4)
  for (const [name, names] of mine) {
    page.step = name
    const response = await answer(page, '/products', () =>
      page.locator('nav a[href="/products?category=' + name + '"]').click())
    const { items } = await response.json()
    await cards(page, items)
    assert.equal(await page.locator('h1').innerText(), name)
    assert.ok(items.every(p => p.category === name))
    const shelf = page.locator('.section-shelf a')
    assert.deepEqual(await shelf.locator('.section-name').allInnerTexts(), names)
    await images(page, [...names])
    for (const [index, type] of names.entries()) {
      page.step = name + ' / ' + type
      const result = await answer(page, '/search', () => shelf.nth(index).click())
      try {
        const query = { q: type, category: name }
        const url = new URL(page.url())
        assert.equal(url.pathname, '/search')
        assert.deepEqual(Object.fromEntries(url.searchParams), query)
        const params = new URL(result.url()).searchParams
        assert.equal(params.get('q'), type)
        assert.equal(params.get('category'), name)
        const { items, total: count } = await result.json()
        assert.equal(items.length, Math.min(24, count))
        await cards(page, items)
        await images(page, [])
        for (const p of items) assert.ok(p.category === name && typeOf(p.title) === type, p.id + ' ' + p.title)
        total += items.length
      } catch (error) {
        issues.push(page.step + ' ' + error.message)
      }
      await page.evaluate(() => history.back())
      await page.waitForFunction(() => document.querySelector('.section-shelf') && document.querySelector('article.product-card'))
    }
  }
  assert.ok(!issues.length, issues.join(' | '))
  return `${mine.map(([name]) => name).join(', ')}: ${mine.flatMap(([, names]) => names).length} type links, ${total} search products and matching images`
}

async function filters(page) {
  let previous = [], cursor
  async function check(path, params, action, append = false) {
    page.step = path + ' ' + new URLSearchParams(params)
    const response = await answer(page, path, action)
    const query = new URL(response.url()).searchParams
    if (append) assert.ok(cursor, 'missing next cursor')
    assert.deepEqual(Object.fromEntries(query), { ...params, limit: '24', ...(append && { cursor }) })
    const { items, nextCursor } = await response.json()
    assert.ok(items.length && items.length <= 24)
    const all = append ? previous.concat(items) : items
    await cards(page, all)
    assert.equal(new Set(all.map(p => p.id)).size, all.length, 'duplicate products')
    for (const [i, p] of all.entries()) {
      if (params.category) assert.equal(p.category, params.category)
      if (params.currency) assert.equal(p.currency, params.currency)
      if (params.minPrice) assert.ok(p.price >= +params.minPrice && p.price <= +params.maxPrice)
      if (params.inStock) assert.ok(p.stockQty > 0)
      if (path !== '/search') assert.equal(p.storeId, 1)
      if (i && params.sort === 'price_asc') assert.ok(p.price >= all[i - 1].price)
      if (i && params.sort === 'price_desc') assert.ok(p.price <= all[i - 1].price)
    }
    previous = all
    cursor = nextCursor
  }

  const mug = { q: 'mug' }
  const run = (params, action) => check('/search', params, action)
  await run(mug, () => page.goto(search))
  const home = { ...mug, category: 'Home' }
  await run(home, () => page.locator('.search-categories a').filter({ hasText: /^Home/ }).click())
  const currency = { ...home, currency: 'ILS' }
  await run(currency, () => page.getByRole('combobox', { name: 'Currency' }).selectOption('ILS'))
  await page.getByLabel('Min price').fill('15')
  await page.getByLabel('Max price').fill('40')
  const range = { ...currency, minPrice: '15', maxPrice: '40' }
  await run(range, () => button(page, 'Apply prices').click())
  const stock = { ...range, inStock: 'true' }
  await run(stock, () => page.locator('.search-stock').click())
  const sort = value => page.getByLabel('Sort by').selectOption(value)
  await run({ ...stock, sort: 'price_asc' }, () => sort('price_asc'))
  await run(mug, () => button(page, 'Clear all').click())
  assert.equal(new URL(page.url()).search, '?q=mug')
  assert.equal(await page.getByRole('combobox', { name: 'Currency' }).inputValue(), '')
  assert.equal(await page.getByLabel('In stock only').isChecked(), false)
  const more = () => button(page, 'Show more').click()
  await check('/search', mug, more, true)

  const path = store + '/products'
  await check(path, { sort: 'newest' }, () => page.goto(store))
  const selected = { category: previous[0].category, sort: 'newest' }
  await check(path, selected, () => page.locator('.category-links').getByText(selected.category, { exact: true }).click())
  const descending = { ...selected, sort: 'price_desc' }
  await check(path, descending, () => sort('price_desc'))
  await check(path, descending, more, true)
  return 'mug filters, clear, store 1 category, both price directions and two distinct pages each'
}

async function photo(locator, size) {
  await locator.scrollIntoViewIfNeeded()
  await locator.page().waitForFunction(img => img.complete && img.currentSrc, await locator.elementHandle())
  const url = await locator.evaluate(img => {
    if (!img.naturalWidth || !img.checkVisibility()) throw Error('Missing photo')
    return new URL(img.currentSrc).pathname
  })
  assert.ok(url.startsWith('/photos/' + size + '/'), url)
  return url.split('/').pop()
}

async function consistency(page) {
  // Render the real cart with isolated data, even when the demo customer's cart is occupied.
  await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 1, role: 'customer', fullName: 'Test' } }))
  let cart = { items: [], store: null }
  await page.route('**/api/cart', route => route.fulfill({ json: cart }))
  const seen = new Set()
  for (const name of ['Apparel', 'Home']) {
    const response = await answer(page, '/products', () => page.goto('/products?category=' + name))
    const { items } = await response.json()
    await cards(page, items)
    const p = items.find(item => {
      const choices = photos[typeOf(item.title)]
      return !seen.has(!!choices[item.id % choices.length].generated)
    })
    if (!p) continue
    const path = '/products/' + p.id
    const card = page.locator('article').filter({ has: page.locator(`a[href="${path}"]`) })
    const file = await photo(card.locator('img'), 'card')
    const entry = photos[typeOf(p.title)].find(pic => pic.name + '.webp' === file)
    assert.ok(entry, file)
    seen.add(!!entry.generated)
    await card.locator('.shelf').click({ force: true }) // the picture, not only the name, opens the product
    await page.waitForURL(path)
    assert.equal(await photo(page.locator('.product-stage img'), 'large'), file)
    const note = await page.locator('.photo-note:visible').innerText()
    assert.equal(note, entry.generated ? 'Computer-generated picture of this type of product, not the exact item.'
      : 'The photo shows this type of product, not the exact item.')
    const item = { ...p, productId: p.id, unitPrice: p.price, quantity: 1, lineTotal: p.price, available: true }
    cart = { items: [item], store: { slug: p.storeSlug, name: p.storeName, currency: p.currency },
      subtotal: p.price, shippingFee: 0, total: p.price, itemCount: 1 }
    await page.locator('.site-links a[href="/cart"]').click()
    await page.reload()
    assert.equal(await photo(page.locator(`.order-line:has(a[href="${path}"]) img`), 'card'), file)
    cart = { items: [], store: null }
  }
  assert.equal(seen.size, 2, 'need both generated and photographic samples')
  return 'both disclosures and identical files on cards, details and simulated cart thumbnails'
}
function watchShifts() {
  // CLS is the largest session, with gaps under 1 second and a 5 second window.
  let start = 0, last = 0, score = 0, peak = 0
  function collect(entries) {
    for (const e of entries) {
      if (e.hadRecentInput) continue
      if (!last || e.startTime - last >= 1000 || e.startTime - start >= 5000) {
        start = e.startTime
        score = 0
      }
      last = e.startTime
      score += e.value
      peak = Math.max(peak, score)
    }
  }
  const observer = new PerformanceObserver(list => collect(list.getEntries()))
  observer.observe({ type: 'layout-shift', buffered: true })
  window.readCLS = () => {
    collect(observer.takeRecords())
    return peak
  }
}

async function measure() {
  const problems = new Set()
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
  await document.fonts.ready
  await frame()
  const width = document.documentElement.clientWidth
  const controls = document.querySelectorAll('button, input, select, nav a, [role=navigation] a')
  for (const el of controls) {
    if (!el.checkVisibility({ checkVisibilityCSS: true })) continue
    // A small checkbox is pressed through its label.
    const height = (['checkbox', 'radio'].includes(el.type) ? el.closest('label') : el).getBoundingClientRect().height
    if (height < 44) problems.add((el.className || el.type || el.innerText) + ' height ' + height)
  }

  // A range around the text measures even the part hidden by an ellipsis.
  const overlaps = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
  const cards = document.querySelectorAll('article.product-card, .store-link, .section-shelf a')
  const rects = []
  for (const card of [...cards].slice(0, 12)) {
    const box = card.getBoundingClientRect()
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim()) continue
      range.selectNodeContents(node)
      const label = node.parentElement.classList[0] || node.parentElement.tagName
      // Long store names end in an ellipsis on purpose, and the row of types scrolls sideways in its own box.
      const shortened = getComputedStyle(node.parentElement).textOverflow === 'ellipsis'
      for (const rect of range.getClientRects()) {
        if (!rect.width || !rect.height) continue
        if (!shortened && (rect.left < box.left - 0.5 || rect.right > box.right + 0.5 ||
            rect.top < box.top - 0.5 || rect.bottom > box.bottom + 0.5)) problems.add(label + ' clipped or outside card')
        if (!shortened) for (let el = node.parentElement; el !== card.parentElement; el = el.parentElement) {
          const css = getComputedStyle(el)
          if (css.display === 'inline' || css.display === 'contents') continue
          const bounds = el.getBoundingClientRect()
          const x = bounds.left + el.clientLeft, y = bounds.top + el.clientTop
          if ((css.overflowX !== 'visible' && (rect.left < x - 0.5 || rect.right > x + el.clientWidth + 0.5)) ||
              (css.overflowY !== 'visible' && (rect.top < y - 0.5 || rect.bottom > y + el.clientHeight + 0.5))) {
            problems.add(label + ' clipped or outside card')
          }
        }
        // An ellipsized tail is clipped, but cannot paint over a neighbour.
        const bounds = node.parentElement.getBoundingClientRect()
        const visible = getComputedStyle(node.parentElement).overflowX === 'hidden'
          ? { left: Math.max(rect.left, bounds.left), right: Math.min(rect.right, bounds.right), top: rect.top, bottom: rect.bottom }
          : rect
        rects.push({ rect: visible, label, node })
      }
    }
    const button = card.querySelector('button')
    if (button) rects.push({ rect: button.getBoundingClientRect(), label: '+' })
  }
  for (const [i, a] of rects.entries()) {
    for (const b of rects.slice(i + 1)) {
      if ((!a.node || a.node !== b.node) && overlaps(a.rect, b.rect)) problems.add(a.label + ' overlaps ' + b.label)
    }
  }

  // Scroll one screen at a time so every lazy row enters the viewport.
  do {
    if (Math.max(document.body.scrollWidth, document.documentElement.scrollWidth) > width) problems.add('horizontal scroll')
    const images = [...document.images].filter(img => {
      const r = img.getBoundingClientRect()
      return r.bottom > 0 && r.top < innerHeight && r.left < innerWidth && r.right > 0
    })
    await Promise.all(images.map(img => img.decode()))
    await frame()
    if (scrollY + innerHeight >= document.documentElement.scrollHeight - 1) break
    scrollBy({ top: Math.floor(innerHeight * 0.8), behavior: 'instant' })
    await frame()
  } while (true)
  await frame()
  await frame()
  const cls = window.readCLS()
  if (!(cls < 0.1)) problems.add('CLS ' + cls.toFixed(5))
  return { cls, issues: [...problems] }
}

async function layout(page, screens) {
  await page.addInitScript(watchShifts)
  const issues = []
  let worst = 0
  for (const [width, height] of screens) {
    await page.setViewportSize({ width, height })
    for (const path of ['/products', category, search, product, store, '/stores']) {
      page.step = width + 'x' + height + ' ' + path
      await page.goto(path, { waitUntil: 'commit' })
      await page.waitForFunction(selector => document.querySelector(selector) &&
        document.querySelector('.site-links a[href="/signin"]') && !document.querySelector('main .loading-state'),
        path === '/stores' ? '.store-link' : links)
      const result = await page.evaluate(measure)
      worst = Math.max(worst, result.cls)
      if (result.issues.length) issues.push(page.step + ' ' + result.issues.join(', '))
    }
  }
  assert.ok(!issues.length, issues.join(' | '))
  return screens.length * 6 + ' pages, width, controls, first 12 cards, peak CLS ' + worst.toFixed(5)
}

async function purchase(page) {
  await page.goto('/')
  await page.locator('.wall-spot[data-slug="home"] .wall-label').click()
  await page.waitForURL(category)
  const card = page.locator('article.product-card:has(.add-plus)').first()
  const path = await card.locator('.product-link').getAttribute('href')
  const file = await photo(card.locator('img'), 'card')
  await card.locator('.shelf').click({ force: true }) // the picture, not only the name, opens the product
  await page.waitForURL(path)
  const add = page.locator('.add-product-detail .add-button')
  await add.click()
  await page.waitForURL(url => url.pathname === '/signin' && url.searchParams.get('next') === path)
  await page.getByLabel('Email').fill('customer@demo.test')
  await page.locator('#password').fill(password).catch(() => { throw Error('Password field unavailable') })
  await button(page, 'Sign in').click()
  await page.waitForURL(path)
  await visible(page, '.site-links a[href="/orders"]')
  assert.equal((await get(page, '/cart')).items.length, 0, 'customer cart already contains items, stopped before adding')
  await add.click()
  await page.getByText('Added. 1 in your cart.', { exact: true }).waitFor()
  await page.getByRole('link', { name: 'Cart (1)' }).click()
  await page.waitForURL('/cart')
  assert.equal(await photo(page.locator(`.order-line:has(a[href="${path}"]) img`), 'card'), file)
  await button(page, 'Go to checkout').click()
  await page.getByLabel('City').fill('Ramallah')
  await page.getByLabel('Country').selectOption('PS')
  await page.getByLabel('Cash on delivery').check()
  const { items } = await get(page, '/cart')
  assert.deepEqual(items.map(i => ['/products/' + i.productId, i.quantity]), [[path, 1]], 'cart changed before checkout')
  const placed = await answer(page, '/checkout', () => page.getByRole('button', { name: /^Place order/ }).click())
  const { id } = await placed.json()
  page.step = 'order ' + id
  await page.waitForURL('/orders/' + id + '?placed=1')
  await page.getByText(/Thank you/i).waitFor()
  assert.equal(await photo(page.locator(`.order-line:has(a[href="${path}"]) img`), 'card'), file)
  return 'cash on delivery, order ' + id + ', confirmation and thumbnail'
}

async function keyboard(page) {
  await page.goto(category)
  await visible(page, 'article .add-plus')
  const card = page.locator('article:has(.add-plus)').first()
  const link = card.locator('.product-link')
  async function tabTo(target) {
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab')
      if (await target.evaluate(el => el === document.activeElement)) return
    }
    throw Error('Tab missed ' + target)
  }
  await tabTo(link)
  assert.ok(await link.evaluate(el => {
    const box = el.closest('article').getBoundingClientRect()
    return el.matches(':focus-visible') && box.top >= document.querySelector('.site-header').getBoundingClientRect().bottom &&
      box.bottom <= innerHeight && [null, '::after', '::before'].some(part => {
        const style = getComputedStyle(el, part)
        return (!part || style.content !== 'none') && parseFloat(style.outlineWidth) > 0 &&
          style.outlineStyle !== 'none' && style.outlineColor !== 'rgba(0, 0, 0, 0)'
      })
  }), 'missing visible card focus ring')
  await tabTo(card.locator('.product-store'))
  await tabTo(card.locator('button:has(.add-plus)'))
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Shift+Tab')
  assert.ok(await link.evaluate(el => el === document.activeElement))
  const path = await link.getAttribute('href')
  await page.keyboard.press('Enter')
  await page.waitForURL(path)
  assert.equal(await page.locator('#product-title').innerText(), (await get(page, path)).title)
  return 'Tab, visible outline, store, + and Enter to ' + path
}

async function states(page) {
  const empty = { items: [], nextCursor: null }
  const cases = [
    [category, '/products', links, empty, 'There are no products to show.', 'Show all products'],
    [search, '/search', links, { ...empty, total: 0, categories: [], currencies: [] }, 'No products match your search', 'Browse products'],
    ['/stores', '/stores', '.store-link', [], 'There are no stores to show.', 'Check again'],
    [product, product, '#product-title', null, 'Page not found', 'Browse products'],
  ]
  const issues = []
  for (const [path, endpoint, target, json, message, action] of cases) {
    const match = url => url.pathname === '/api' + endpoint
    for (const failed of [false, true]) {
      // A missing detail resource has a 404, lists have an empty page.
      const status = failed ? 500 : json === null ? 404 : 200
      page.step = path + ' HTTP ' + status
      await page.route(match, async route => {
        page.fake.add(route.request())
        await route.fulfill({ status, json: status === 200 ? json : { status } })
      })
      try {
        await page.goto(path, { waitUntil: 'commit' })
        const state = page.locator('.content-state')
        await page.waitForFunction(() => document.querySelector('.content-state'))
        assert.match(await state.innerText(), failed ? /could not load/i : new RegExp(message, 'i'))
        await page.unroute(match)
        await state.getByText(failed ? 'Try again' : action, { exact: true }).click()
        if (!failed && action !== 'Check again') await page.waitForURL('/products')
        await visible(page, !failed && action === 'Browse products' ? links : target)
        assert.equal(await state.count(), 0)
      } catch (error) {
        issues.push(page.step + ' ' + error.message)
      } finally {
        await page.unroute(match)
      }
    }
  }
  assert.ok(!issues.length, issues.join(' | '))
  return 'four empty or missing responses and four HTTP failures, all actions recovered'
}

function monitor(page, name) {
  const add = message => errors.add(name + ' ' + message)
  const starts = new WeakMap(), expected = new WeakSet()
  const refusals = new Set()
  page.fake = new WeakSet()
  page.on('request', r => starts.set(r, page.url()))
  page.on('requestfailed', r => {
    const reason = r.failure()?.errorText
    if (reason === 'net::ERR_ABORTED' && (expected.has(r) || starts.get(r) !== page.url())) return
    add(reason + ' ' + r.url())
  })
  page.on('response', r => {
    if (r.status() < 400) return
    if (page.fake.has(r.request()) || (r.status() === 401 && new URL(r.url()).pathname === '/api/auth/me')) {
      expected.add(r.request())
      refusals.add(r.status() + ' ' + r.url())
    } else add('HTTP ' + r.status() + ' ' + r.url())
  })
  page.on('console', m => {
    if (m.type() !== 'error') return
    const status = m.text().match(/Failed to load resource:.*\b(\d{3})\b/)?.[1]
    if (!refusals.delete(status + ' ' + m.location().url)) add('console ' + m.text())
  })
  page.on('pageerror', error => add(error.message))
}

const groups = [
  ['Layout, wide', page => layout(page, [[1440, 900], [1024, 768], [768, 1024]])],
  ['Layout, phones', page => layout(page, [[390, 844], [360, 740]])],
  ...[0, 1, 2].map(part => ['Categories ' + (part + 1), page => categories(page, part)]), ['Filters', filters], ['Photos', consistency], ['Keyboard', keyboard],
  ['Empty and failed answers', states], ['Purchase', purchase],
].filter(([name]) => only.test(name))
const diagnostics = 'Browser errors and failed requests'
const errors = new Set(), pending = new Set([...groups.map(([name]) => name), diagnostics])
function report(name, pass, detail) {
  pending.delete(name)
  const safe = password ? detail.replaceAll(password, '[redacted]') : detail
  console.log(pass ? 'PASS' : 'FAIL', name, '-', safe.replace(/\s+/g, ' ').trim())
  if (!pass) process.exitCode = 1
}

async function worker() {
  while (groups.length) {
    const [name, check] = groups.shift()
    if (check === purchase && !values.order) {
      pending.delete(name)
      console.log('SKIP Purchase - use --order to place one real order')
      continue
    }
    let page
    try {
      page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 900 } })
      page.setDefaultTimeout(9000)
      monitor(page, name)
      report(name, true, await check(page))
    } catch (error) {
      report(name, false, [page?.step, error.message].filter(Boolean).join(' - '))
    } finally {
      await page?.close()
    }
  }
}

const deadline = setTimeout(() => {
  for (const name of pending) report(name, false, '89 s deadline exceeded')
  process.exit(1)
}, 89_000)
try {
  assert.ok(groups.length, 'no matching groups')
  const { chromium } = createRequire(resolve(tools, 'package.json'))('playwright-core')
  if (values.order && groups.some(([, check]) => check === purchase)) {
    password = parseEnv(readFileSync(new URL('../../.env', import.meta.url), 'utf8')).DEMO_PASSWORD
    assert.ok(password, 'missing DEMO_PASSWORD')
  }
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--disable-gpu', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] })
  const api = await browser.newPage({ baseURL })
  const first = (await get(api, '/stores?limit=24')).find(s => s.id === 1)
  store = '/stores/' + first.slug
  product = '/products/' + (await get(api, '/products?category=Home&sort=newest&limit=24')).items[0].id
  await api.close()
  await Promise.all(Array.from({ length: 4 }, worker))
  await browser.close()
  report(diagnostics, !errors.size, [...errors].join(' | ') || 'none')
} catch (error) {
  for (const name of pending) report(name, false, error.message)
  await browser?.close()
} finally {
  clearTimeout(deadline)
}

