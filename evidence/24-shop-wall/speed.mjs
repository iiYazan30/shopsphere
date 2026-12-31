// TOOLS=<folder with playwright-core> node speed.mjs [site]: home page load, empty cache, a new browser context each time.
// "usable": the picture in view and the fonts are drawn and all 12 shelves are links. Milliseconds from the start of navigation.
import { createRequire } from 'node:module'
const { chromium } = createRequire(process.env.TOOLS + '/x.js')('playwright-core')
const site = process.argv[2] ?? 'http://localhost:5173', runs = 9
const screens = [
  ['Desktop 1440x900', { viewport: { width: 1440, height: 900 } }, 1],
  ['Desktop 1440x900, sharp screen (2x)', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, 1],
  ['Phone 390x844', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, 1],
  ['Phone, processor slowed 4 times', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, 4],
]
const browser = await chromium.launch({ channel: 'msedge' })
console.log(`${site}, ${runs} loads each after one warm-up\n`)
console.log('Screen | median ms | slowest ms | pictures KB | all KB | requests\n---|--:|--:|--:|--:|--:')
for (const [name, options, slow] of screens) {
  const times = []
  let pictures, all, count
  for (let run = 0; run <= runs; run++) {
    const context = await browser.newContext(options), page = await context.newPage(), cdp = await context.newCDPSession(page)
    const types = new Map()
    pictures = all = count = 0
    await cdp.send('Network.enable')
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow })
    cdp.on('Network.responseReceived', event => types.set(event.requestId, event.type))
    cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
      count++; all += encodedDataLength
      if (types.get(requestId) === 'Image') pictures += encodedDataLength
    })
    await page.addInitScript(() => {
      window.usable = new Promise(resolve => {
        const look = () => {
          const picture = [...document.querySelectorAll('.wall-stage img')].find(img => img.checkVisibility())
          const ready = document.querySelectorAll('a.wall-spot[href^="/products?category="]').length === 12
            && picture?.complete && picture.naturalWidth > 300 && document.fonts.status === 'loaded'
          if (!ready) return requestAnimationFrame(look)
          picture.decode().then(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now()))))
        }
        look()
      })
    })
    await page.goto(site, { waitUntil: 'commit' })
    const time = await page.evaluate(() => window.usable)
    await page.waitForLoadState('load')
    if (run) times.push(time)
    await context.close()
  }
  times.sort((a, b) => a - b)
  console.log([name, Math.round(times[(runs - 1) / 2]), Math.round(times.at(-1)), Math.round(pictures / 1024), Math.round(all / 1024), count].join(' | '))
}
await browser.close()
