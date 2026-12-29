import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
const password = readFileSync('C:/Users/Hp/Desktop/Projects/Advance-Database/.env', 'utf8').match(/^DEMO_PASSWORD=(\S+)/m)[1]
const base = 'http://localhost:5173'
const browser = await chromium.launch({ channel: 'msedge' })
async function login(who) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })).newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror', e => console.log('  pageerror:', e.message))
  if (who) {
    await page.goto(base + '/signin'); await page.getByLabel('Email').fill(who + '@demo.test'); await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: 'Sign in' }).click(); await page.waitForURL(u => u.pathname !== '/signin')
  }
  return page
}
const step = (...a) => console.log('-', ...a)
const [m, shop, admin] = await Promise.all([login('merchant1'), login(), login('admin')])
// merchant: sales, chart by keyboard
let t = Date.now(); await m.goto(base + '/merchant'); await m.getByRole('group', { name: 'Daily sales' }).waitFor()
step('overview at', new URL(m.url()).pathname, 'chart after ms', Date.now() - t)
await m.waitForLoadState('networkidle'); await m.screenshot({ path: 'n-overview.png', fullPage: true })
await m.getByRole('group', { name: 'Daily sales' }).locator('g').first().focus()
await m.keyboard.press('ArrowRight'); await m.keyboard.press('ArrowRight')
step('chart keyboard:', await m.locator('.sales-value').innerText())
// merchant: edit a product, the shopper sees it, then put it back
await m.goto(base + '/merchant/1/products/1')
const title = await m.getByLabel('Title').inputValue(), price = await m.getByLabel('Price').inputValue()
const shopper = async () => { await shop.goto(base + '/products/1', { waitUntil: 'networkidle' }); return (await shop.locator('main').innerText()).split('\n').filter(Boolean).slice(0, 6).join(' | ') }
step('shopper before:', await shopper())
await m.getByLabel('Price').fill('12.345'); await m.getByRole('button', { name: 'Save' }).click()
step('bad price:', await m.locator('.problem').first().innerText())
await m.getByLabel('Title').fill('Travel Steel Seeds Pack XL'); await m.getByLabel('Price').fill('45.50')
await m.getByRole('button', { name: 'Save' }).click(); await m.getByText('Saved.').waitFor()
await m.getByLabel('Quantity').fill('5'); await m.getByRole('button', { name: 'Add', exact: true }).click(); await m.getByText('In stock: 5').waitFor()
await m.screenshot({ path: 'n-product.png' })
step('shopper after:', await shopper())
await m.getByLabel('Quantity').fill('9'); await m.getByRole('button', { name: 'Take away' }).click()
step('too many:', await m.getByRole('alert').innerText())
await m.getByLabel('Quantity').fill('5'); await m.getByRole('button', { name: 'Take away' }).click(); await m.getByText('In stock: 0').waitFor()
await m.getByLabel('Title').fill(title); await m.getByLabel('Price').fill(price)
await m.getByRole('button', { name: 'Save' }).click(); await m.getByText('Saved.').waitFor()
step('shopper restored:', await shopper())
// new product with a taken SKU: refused, nothing added
await m.goto(base + '/merchant/1/products/new')
await m.getByLabel('SKU').fill('SKU-001-00001'); await m.getByLabel('Title').fill('Test'); await m.getByLabel('Category').selectOption('Garden'); await m.getByLabel('Price').fill('5'); await m.getByLabel('Stock').fill('1')
await m.getByRole('button', { name: 'Add product' }).click(); step('taken SKU:', await m.getByRole('alert').innerText())
// one of the test orders of step 11 goes on its way
await m.goto(base + '/merchant/1/orders?status=paid', { waitUntil: 'networkidle' })
const mine = process.argv[2]
if (mine) {
  await m.goto(base + '/merchant/1/orders'); await m.getByRole('link', { name: mine }).click()
  await m.getByRole('button', { name: 'Mark as fulfilled' }).click(); await m.getByRole('button', { name: 'Mark as shipped' }).waitFor()
  await m.getByRole('button', { name: 'Cancel order' }).click(); await m.getByRole('dialog').waitFor(); await m.screenshot({ path: 'n-order.png' })
  await m.getByRole('dialog').getByRole('button', { name: 'Cancel order' }).click(); await m.getByText('Cancelled').waitFor()
  step('order:', (await m.locator('main').innerText()).match(/Payment[\s\S]*/)[0].replace(/\n+/g, ' '))
}
// switcher keeps the section
await m.goto(base + '/merchant/1/products?lowStock=true'); await m.getByRole('combobox', { name: 'Store' }).selectOption({ index: 1 })
step('switched to', new URL(m.url()).pathname + new URL(m.url()).search)
// admin suspends and activates
const store = (await shop.evaluate(() => fetch('/api/stores?limit=24').then(r => r.json())))[1]
await admin.goto(base + '/admin?q=' + encodeURIComponent(store.name), { waitUntil: 'networkidle' })
await admin.getByRole('button', { name: 'Suspend' }).first().click(); await admin.getByRole('dialog').waitFor(); await admin.screenshot({ path: 'n-admin.png' })
await admin.getByRole('dialog').getByRole('button', { name: 'Suspend' }).click(); await admin.getByText(`${store.name} is suspended.`).waitFor()
step('focus stays on:', await admin.evaluate(() => document.activeElement.textContent))
await shop.goto(base + '/stores/' + store.slug, { waitUntil: 'networkidle' }); step('shopper sees:', await shop.locator('main h1').innerText())
await admin.getByRole('button', { name: 'Activate' }).first().click(); await admin.getByText(`${store.name} is active.`).waitFor()
await shop.reload({ waitUntil: 'networkidle' }); step('after activating:', await shop.locator('main h1').first().innerText())
await browser.close()
