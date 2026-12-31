// TOOLS=<folder with playwright-core> node speed.mjs [site]: page load with an empty browser cache, and how much each page jumps.
// "ready": the data is on the page, every picture in view and the fonts are drawn. Milliseconds from the start of navigation.
// Every load opens another category, product, store or word, so one lucky answer from memory does not decide the result.
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const { chromium } = createRequire(process.env.TOOLS + '/x.js')('playwright-core')
const site = process.argv[2] ?? 'http://localhost:5173'
const password = readFileSync(new URL('../../.env', import.meta.url), 'utf8').match(/^DEMO_PASSWORD=(\S+)/m)[1]
const get = async path => (await fetch(site + path)).json()
const categories = (await get('/api/categories')).map(c => c.category ?? c.name)
const stores = (await get('/api/stores?limit=24')).map(s => s.slug)
const words = ['mug', 'vase', 'honey', 'boots', 'ring', 'lamp', 'tea', 'puzzle', 'yoga mat', 'shirt', 'sofa blanket', 'organic soap']
const pages = [
  ['All products', () => '/products', '.product-card img', 1000],
  ['One category', i => `/products?category=${encodeURIComponent(categories[i % categories.length])}`, '.product-card img', 1000],
  ['Product', i => `/products/${1000 + i * 4877}`, '.product-stage img', 1000],
  ['Store list', () => '/stores', '.store-link', 1000],
  ['Store', i => `/stores/${stores[i % stores.length]}`, '.product-card img', 1000],
  ['Search', i => `/search?q=${encodeURIComponent(words[i % words.length])}`, '.product-card img', 2000],
  ['Cart', () => '/cart', '.order-thumb img', 1000, true],
  ['My orders', () => '/orders', 'tbody a', 1000, true],
]
const screens = [
  ['Desktop 1440x900', { viewport: { width: 1440, height: 900 } }],
  ['Phone 390x844', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }],
]
const runs = 7
const browser = await chromium.launch({ channel: 'msedge' })

const guest = await browser.newContext({ baseURL: site }), signIn = await guest.newPage()
await signIn.goto('/signin')
await signIn.getByLabel('Email').fill('customer@demo.test')
await signIn.locator('#password').fill(password)
await signIn.getByRole('button', { name: 'Sign in', exact: true }).click()
await signIn.getByText('Sign out').waitFor()
const signedIn = await guest.storageState()

console.log(`${site}, ${runs} loads each after one warm-up. Jump: layout shift score, under 0.1 is good\n`)
console.log('Screen | Page | median ms | slowest ms | target ms | pictures KB | biggest jump\n---|---|--:|--:|--:|--:|--:')
let failed = false
for (const [screen, options] of screens) for (const [name, path, wanted, target, account] of pages) {
  const times = [], kilobytes = [], jumps = []
  for (let run = 0; run <= runs; run++) {
    const context = await browser.newContext({ ...options, storageState: account ? signedIn : undefined })
    const page = await context.newPage(), cdp = await context.newCDPSession(page), types = new Map()
    let bytes = 0
    await cdp.send('Network.enable')
    cdp.on('Network.responseReceived', event => types.set(event.requestId, event.type))
    cdp.on('Network.loadingFinished', event => { if (types.get(event.requestId) === 'Image') bytes += event.encodedDataLength })
    await page.addInitScript(wanted => {
      window.jump = 0
      new PerformanceObserver(list => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.jump += e.value })
        .observe({ type: 'layout-shift', buffered: true })
      window.ready = new Promise(resolve => {
        const inView = element => { const r = element.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth }
        const look = () => {
          const pictures = [...document.querySelectorAll('main img')].filter(inView)
          if (!document.querySelector(wanted) || document.fonts.status !== 'loaded'
            || pictures.some(img => !img.complete || !img.naturalWidth)
            || [...document.querySelectorAll('main .loading-state')].some(inView)) return requestAnimationFrame(look)
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now())))
        }
        look()
      })
    }, wanted)
    await page.goto(site + path(run), { waitUntil: 'commit' })
    const time = await page.evaluate(() => Promise.race([window.ready, new Promise((_, no) => setTimeout(() => no(new Error('not ready after 15 s')), 15000))]))
      .catch(error => { throw new Error(`${screen}, ${path(run)}: ${error.message}`) })
    await page.waitForLoadState('load'); await page.waitForTimeout(150)
    if (run) { times.push(time); kilobytes.push(bytes / 1024); jumps.push(await page.evaluate(() => window.jump)) }
    await context.close()
  }
  times.sort((a, b) => a - b); kilobytes.sort((a, b) => a - b)
  const slowest = times.at(-1)
  if (slowest > target) failed = true
  console.log([screen, name, Math.round(times[(runs - 1) / 2]), Math.round(slowest), target, Math.round(kilobytes[(runs - 1) / 2]), Math.max(...jumps).toFixed(3)].join(' | '))
}
await browser.close()
console.log(failed ? '\nFAIL: a load was over its target' : '\nPASS: every load was under its target')
process.exitCode = failed ? 1 : 0
