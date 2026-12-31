// TOOLS points to the folder containing node_modules/playwright-core.
// node evidence/24-shop-wall/check.mjs [--only 'Mouse|Layout'] [--shots FOLDER]
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { parseArgs, parseEnv } from 'node:util'

const { values } = parseArgs({ options: { shots: { type: 'string' }, only: { type: 'string', default: '.' } } })
const only = new RegExp(values.only, 'i')
const baseURL = process.env.SITE || 'http://localhost:5173'
const screen = (width, height) => ({ viewport: { width, height }, deviceScaleFactor: 1,
  ...(width < 600 && { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }) })
const desktop = screen(1440, 900)
const phone = screen(390, 844)
const names = 'Apparel Footwear Books Jewelry Electronics Beauty Grocery Garden Home Sports Toys Baby'.split(' ')
const spot = name => `a.wall-spot[data-slug="${name.toLowerCase()}"][href="/products?category=${name}"]`
const visible = (page, selector) => page.locator(selector).first().waitFor()
const nav = page => page.locator('nav.site-links')
const home = page => page.waitForFunction(() => location.pathname + location.search + location.hash === '/' &&
  document.querySelectorAll('a.wall-spot[data-slug]').length === 12)

async function category(page, name, activate) {
  const products = page.waitForResponse(r => new URL(r.url()).pathname === '/api/products' && r.request().method() === 'GET')
  const [response] = await Promise.all([products, activate()])
  await page.waitForURL('/products?category=' + name)
  assert.equal(await page.locator('h1:visible').textContent(), name, 'category heading')
  assert.equal(new URL(response.url()).searchParams.get('category'), name)
  const { items } = await response.json()
  assert.equal(items.length, 24, name + ' API count')
  for (const item of items) assert.equal(item.category, name, 'category for product ' + item.id)
  await page.locator('.product-card').nth(23).waitFor()
  const cards = page.locator('.product-card:visible .product-link:visible')
  assert.deepEqual(await cards.evaluateAll(links => links.map(a => a.pathname)), items.map(p => '/products/' + p.id))
}

async function routes(page, mode) {
  await home(page)
  for (const name of names) {
    page.shelf = name
    const label = page.locator(spot(name) + ' .wall-label')
    await category(page, name, async () => {
      if (mode.startsWith('Keyboard')) {
        for (let tabs = 0; tabs < 60; tabs++) {
          await page.keyboard.press('Tab')
          if (await page.locator(spot(name) + ':focus').count()) break
        }
        assert.ok(await page.locator(spot(name) + ':focus').count(), 'unreachable by Tab')
        await page.keyboard.press('Enter')
      } else if (mode.startsWith('Touch')) await label.tap()
      else await label.click()
      await page.waitForFunction(() => document.getAnimations().some(a =>
        a.effect.getTiming().duration === 620 && a.effect.getKeyframes().some(k => k.transform)))
    })
    await page.goBack({ waitUntil: 'commit' })
    await page.waitForURL('/')
    await visible(page, spot(name) + ':focus')
    await page.waitForFunction(() => !document.querySelector('.is-walking'))
    assert.ok(await label.evaluate(el => {
      const { top, bottom } = el.getBoundingClientRect()
      return top >= 0 && bottom <= innerHeight
    }), 'label out of view after Back')
  }
  return '12 camera moves, headings, 24 matching products per shelf, Back and restored focus'
}

async function layout(page) {
  await home(page)
  await visible(page, 'nav.site-links a[href="/signin"]')
  await page.evaluate(() => document.fonts.ready.then(() => true))
  const problems = await page.evaluate(selectors => {
    const issues = [], labels = []
    const width = document.documentElement.clientWidth
    if (Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) > width) issues.push('horizontal scroll')
    for (const selector of ['.site-brand', 'input[name=q]', '.site-places a', 'nav.site-links a', 'header button']) {
      const controls = [...document.querySelectorAll(selector)].filter(el => el.checkVisibility())
      if (!controls.length || controls.some(el => el.getBoundingClientRect().height < 44)) issues.push(selector + ' height')
    }
    for (const [name, selector] of selectors) {
      const link = document.querySelector(selector)
      if (link?.querySelectorAll('.wall-label').length !== 1) throw Error(name + ' missing or duplicate label')
      const target = link.getBoundingClientRect()
      if (Math.min(target.width, target.height) < 44) issues.push(name + ' small target')
      const label = link.querySelector('.wall-label')
      const rect = label.getBoundingClientRect()
      if (label.innerText.trim() !== name || !label.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) ||
          !rect.width || !rect.height || rect.left < -0.1 || rect.right > width + 0.1) issues.push(name + ' label')
      if (labels.some(r => rect.left < r.right && rect.right > r.left && rect.top < r.bottom && rect.bottom > r.top))
        issues.push(name + ' overlaps another label')
      labels.push(rect)

      // A text range retains the bounds of characters hidden by overflow.
      const range = document.createRange()
      range.selectNodeContents(label)
      const parts = [...range.getClientRects()].filter(r => r.width)
      if (!parts.length || parts.some(r => r.left < -0.1 || r.right > width + 0.1)) issues.push(name + ' text bounds')
      for (let el = label; el && el !== document.documentElement; el = el.parentElement) {
        const { display, overflowX, overflowY } = getComputedStyle(el)
        if (display === 'inline' || display === 'contents') continue
        const box = el.getBoundingClientRect()
        const left = box.left + el.clientLeft, top = box.top + el.clientTop
        if (parts.some(r =>
          (overflowX !== 'visible' && (r.left < left - 0.1 || r.right > left + el.clientWidth + 0.1)) ||
          (overflowY !== 'visible' && (r.top < top - 0.1 || r.bottom > top + el.clientHeight + 0.1)))) {
          issues.push(name + ' clipped')
          break
        }
      }
    }
    // Scrolling moves the rectangles above, so it comes after them.
    for (const [name, selector] of selectors) {
      const link = document.querySelector(selector), label = link.querySelector('.wall-label')
      label.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
      const box = label.getBoundingClientRect()
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
      if (hit?.closest('a') !== link) issues.push(name + ' missed hit')
    }
    return issues
  }, names.map(name => [name, spot(name)]))
  assert.equal(problems.length, 0, problems.join(' | '))
  return 'width, 12 labels, clipping, overlap, hit tests, 44px targets and header heights'
}

async function reduced(page) {
  await home(page)
  // Reduced motion cuts every transition to 0.01 ms, which nobody sees but this can catch.
  const running = () => page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect.getTiming().duration > 1).length)
  assert.equal(await running(), 0, 'animations on load')
  await category(page, 'Apparel', async () => {
    await page.locator(spot('Apparel') + ' .wall-label').click()
    assert.equal(await running(), 0, 'animations on activation')
  })
  return 'no running animations and Apparel opens'
}

async function counts(page) {
  const response = await page.request.get('/api/categories')
  assert.ok(response.ok(), 'categories HTTP ' + response.status())
  const categories = await response.json()
  assert.equal(categories.length, 12)
  await page.locator('.site-places').getByText('All products', { exact: true }).click()
  const links = page.locator('.section-shelf a[href^="/products?category="]')
  await links.nth(11).waitFor()
  assert.equal(await links.count(), 12)
  await page.waitForFunction(() => /\d/.test(document.querySelector('.section-shelf').innerText))
  for (const { name, products } of categories) {
    const link = links.and(page.locator(`[href="/products?category=${name}"]`))
    const text = await link.innerText()
    assert.ok(text.includes(name) && text.replace(/\D/g, '') === String(products), name + ' count: ' + text)
  }
  await category(page, 'Books', () => links.and(page.locator('[href$="=Books"]')).click())
  return 'All products shows 12 API counts and Books opens'
}

async function search(page) {
  await home(page)
  const input = page.locator('input[name=q]')
  await input.pressSequentially('vase')
  await visible(page, '.suggest [role=option]')
  await visible(page, spot('Home') + '.is-match')
  assert.deepEqual(await page.locator('.wall-spot.is-match').evaluateAll(all => all.map(a => a.dataset.slug)), ['home'])
  await input.press('Enter')
  await page.waitForURL('/search?q=vase')
  await visible(page, '.search-page .product-card')
  return 'vase highlights only Home and Enter shows results'
}

async function store(page) {
  await page.locator('.site-places').getByText('All stores', { exact: true }).click()
  await page.waitForURL('/stores')
  const first = page.locator('.store-link').first()
  const path = await first.getAttribute('href')
  assert.match(path, /^\/stores\/[^/]+$/)
  await first.click()
  await page.waitForURL(path)
  await visible(page, '.store-page .product-card')
}

async function guest(page) {
  await store(page)
  await page.locator('.site-brand').click()
  await home(page)
  await nav(page).getByRole('link', { name: /^Cart \(\d+\)$/ }).click()
  await page.waitForURL(url => url.pathname === '/signin' && url.searchParams.get('next') === '/cart')
  await visible(page, '#password')
  await page.locator('.site-brand').click()
  await nav(page).getByText('Sign in', { exact: true }).click()
  await page.waitForURL('/signin')
  await visible(page, '#password')
  return 'Stores, store catalog, brand, cart sign-in redirect and Sign in'
}

let password
async function login(page, role, link) {
  await nav(page).getByText('Sign in', { exact: true }).click()
  await page.getByLabel('Email').fill(role + '@demo.test')
  await page.locator('#password').fill(password).catch(() => { throw Error('Password field unavailable') })
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  page.signedIn = true
  await nav(page).getByText('Sign out', { exact: true }).waitFor()
  await page.locator('.site-brand').click()
  await home(page)
  return nav(page).getByRole('link', { name: link, exact: true })
}

async function customer(page) {
  const orders = await login(page, 'customer', 'My orders')
  const before = await (await page.request.get('/api/cart')).json()
  const catalog = before.store ? '/api/stores/' + encodeURIComponent(before.store.slug) + '/products' : '/api/products'
  const { items } = await (await page.request.get(catalog + '?limit=24')).json()
  const product = items.find(p => p.stockQty > 0 && !before.items.some(row => row.productId === p.id))
  assert.ok(product, 'need an in-stock product absent from the cart')
  const path = '/products/' + product.id
  await page.goto(path)
  const api = '/api/cart/items/' + product.id
  const mutation = method => page.waitForResponse(r => r.request().method() === method && new URL(r.url()).pathname === api)
  try {
    const [put] = await Promise.all([mutation('PUT'), page.locator('.add-product-detail .add-button').click()])
    assert.ok(put.ok(), 'add HTTP ' + put.status())
    const count = before.items.reduce((n, row) => n + (row.available ? row.quantity : 0), 1)
    await nav(page).getByText(`Cart (${count})`, { exact: true }).click()
    await page.waitForURL('/cart')
    const row = page.locator(`.order-line:has(a[href="${path}"])`)
    assert.equal(await row.locator('a').innerText(), product.title)
    const [removed] = await Promise.all([mutation('DELETE'), row.getByRole('button', { name: /^Remove / }).click()])
    assert.ok(removed.ok(), 'remove HTTP ' + removed.status())
    await row.waitFor({ state: 'detached' })
  } finally {
    const current = await (await page.request.get('/api/cart')).json()
    if (current.items.some(row => row.productId === product.id)) {
      const token = (await page.context().cookies(baseURL)).find(c => c.name === 'XSRF-TOKEN')
      const cleanup = await page.request.delete(api, { headers: { 'X-XSRF-TOKEN': decodeURIComponent(token.value) } })
      assert.fail('UI removal failed, targeted cleanup HTTP ' + cleanup.status())
    }
  }
  await orders.click()
  await page.waitForURL('/orders')
  await visible(page, '.order-page tbody a, .order-page .content-state')
  return 'signed in, added and removed product ' + product.id + ', opened My orders'
}

async function management(page, group) {
  if (group.endsWith('admin')) {
    await (await login(page, 'admin', 'Admin')).click()
    await page.waitForURL('/admin')
    await visible(page, 'tbody button')
    return 'admin store list'
  }
  await (await login(page, 'merchant1', 'My stores')).click()
  await visible(page, '.sales-figures')
  const base = new URL(page.url()).pathname
  assert.match(base, /^\/merchant\/\d+$/)
  for (const section of ['orders', 'products']) {
    const path = base + '/' + section
    await page.locator(`.merchant-toolbar a[href="${path}"]`).click()
    await page.waitForURL(path)
    await visible(page, `tbody a[href^="${path}/"]`)
  }
  return base + ' overview, orders and products'
}

async function shots(page) {
  const size = page.viewportSize().width === 390 ? 'phone' : 'desktop'
  await home(page)
  await visible(page, 'nav.site-links a[href="/signin"]')
  const save = name => page.screenshot({ path: join(values.shots, name + '-' + size + '.png'),
    fullPage: size === 'phone' && name === 'home', animations: 'disabled' })
  for (const name of ['home', 'store']) {
    if (name === 'store') await store(page)
    // Bring the lazy pictures in, and let the greeting lights go out.
    for (const image of await page.locator('.wall-bay img:visible').all()) await image.scrollIntoViewIfNeeded()
    await page.evaluate(() => scrollTo(0, 0))
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(name === 'home' ? 2500 : 300)
    await save(name)
  }
  return 'home and store in ' + values.shots
}

function monitor(page, name) {
  const add = detail => errors.add(name + ' ' + detail)
  const guest = url => !page.signedIn && url === new URL('/api/auth/me', baseURL).href
  const starts = new WeakMap(), refused = new WeakSet()   // the page drops the body of the guest's 401
  page.on('request', r => starts.set(r, page.url()))
  page.on('requestfailed', r => {
    const reason = r.failure()?.errorText
    if (reason === 'net::ERR_ABORTED' && (refused.has(r) || starts.get(r) !== page.url())) return
    add(reason + ' ' + r.url())
  })
  page.on('response', r => {
    if (r.status() === 401 && guest(r.url())) return void refused.add(r.request())
    if (r.status() >= 400) add('HTTP ' + r.status() + ' ' + r.url())
  })
  page.on('console', m => {
    if (m.type() === 'error' && !(guest(m.location().url) && m.text().includes('401'))) add('console ' + m.text())
  })
  page.on('pageerror', e => add(e.message))
}

const groups = [
  ['Mouse 1440x900', desktop, routes], ['Touch 390x844', phone, routes], ['Keyboard 1440x900', desktop, routes],
  ['Site customer', desktop, customer], ['Site guest', desktop, guest],
  ['Site merchant1', desktop, management], ['Site admin', desktop, management],
  ['Reduced motion', { ...desktop, reducedMotion: 'reduce' }, reduced], ['Category counts', desktop, counts], ['Search', desktop, search],
  ...[[1440, 900], [1366, 768], [1024, 768], [390, 844], [360, 740]].map(([w, h]) =>
    [`Layout ${w}x${h}`, screen(w, h), layout]),
  ...(values.shots ? [['Shots desktop', desktop, shots], ['Shots phone', phone, shots]] : []),
].filter(([name]) => only.test(name))
const diagnostics = 'Browser errors and failed requests'
const errors = new Set(), pending = new Set([...groups.map(([name]) => name), diagnostics])
function report(name, passed, detail) {
  pending.delete(name)
  const safe = password ? detail.replaceAll(password, '[redacted]') : detail
  console.log(passed ? 'PASS' : 'FAIL', name, '-', safe.replace(/\s+/g, ' ').trim())
  if (!passed) process.exitCode = 1
}

let browser
async function worker() {
  while (groups.length) {
    const [name, options, check] = groups.shift()
    let page
    try {
      page = await browser.newPage({ baseURL, ...options })
      page.setDefaultTimeout(7000)
      monitor(page, name)
      await page.goto('/')
      report(name, true, await check(page, name))
    } catch (error) {
      report(name, false, [page?.shelf, error.message].filter(Boolean).join(' - '))
    } finally {
      await page?.close()
    }
  }
}

const deadline = setTimeout(() => {
  for (const name of pending) report(name, false, '100 s deadline exceeded')
  process.exit(1)
}, 100_000)
try {
  assert.ok(groups.length, 'no matching groups')
  assert.ok(process.env.TOOLS, 'set TOOLS to the folder containing node_modules')
  const { chromium } = createRequire(resolve(process.env.TOOLS, 'package.json'))('playwright-core')
  if (groups.some(([, , check]) => [customer, management].includes(check))) {
    password = parseEnv(readFileSync(new URL('../../.env', import.meta.url), 'utf8')).DEMO_PASSWORD
    assert.ok(password, 'missing DEMO_PASSWORD')
  }
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  await Promise.all(Array.from({ length: 4 }, worker))
  await browser.close()
  report(diagnostics, !errors.size, [...errors].join(' | ') || 'none')
} catch (error) {
  for (const name of pending) report(name, false, error.message)
  await browser?.close()
} finally {
  clearTimeout(deadline)
}
