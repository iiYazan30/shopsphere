// node scripts/product-photos.mjs <product-photos folder> <folder of generated PNGs> <folder with node_modules/sharp> [wall.png]
// Writes public/photos/, src/photos/manifest.json (where every picture comes from) and src/photos/photos.json (what the pages read).
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [, , real, made, tools, wall] = process.argv
const sharp = createRequire(resolve(tools, 'x.js'))('sharp')
const here = path => fileURLToPath(new URL('../' + path, import.meta.url))
const slugOf = type => type.toLowerCase().replaceAll("'", '').replaceAll(' ', '-')
const manifest = JSON.parse(readFileSync(join(real, 'manifest.json'), 'utf8'))

// The herbs in the real Za'atar photos are basil, an Italian mix and thyme, so generated pictures replace them.
const dropped = ["Za'atar"]
const types = [
  ...manifest.types.map(({ type, category, photos }) => ({ type, category, photos: dropped.includes(type) ? [] : photos })),
  ...manifest.missing.map(({ type, category }) => ({ type, category, photos: [] })),
]

// Look before deleting anything: a wrong folder must not leave the pages without pictures.
const generated = readdirSync(made).filter(name => name.endsWith('.png')).map(name => name.slice(0, -4))
const madeFor = type => generated.filter(name => name.replace(/-\d+$/, '') === slugOf(type)).sort()
const empty = types.filter(({ type, photos }) => !photos.length && !madeFor(type).length)
if (empty.length) throw Error('No picture for ' + empty.map(({ type }) => type).join(', '))

for (const size of ['card', 'large']) {
  rmSync(here('public/photos/' + size), { recursive: true, force: true })
  mkdirSync(here('public/photos/' + size), { recursive: true })
}

/** The rectangle of the product itself, on a white picture. */
async function bounds(image) {
  const { data, info } = await sharp(image).flatten({ background: '#fff' }).greyscale().raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info
  // Three dark-enough pixels in a line: single specks and the faintest shadow do not count.
  const rows = new Array(height).fill(0), columns = new Array(width).fill(0)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[y * width + x] < 236) { rows[y]++; columns[x]++ }
  }
  const first = list => list.findIndex(n => n > 2), last = list => list.findLastIndex(n => n > 2)
  const bottom = last(rows) + 1
  // foot: the part that touches the shelf, for the shadow under it.
  const foot = [width, 0]
  for (let y = Math.max(0, bottom - Math.round(height * 0.035)); y < bottom; y++) for (let x = 0; x < width; x++) {
    if (data[y * width + x] < 236) { foot[0] = Math.min(foot[0], x); foot[1] = Math.max(foot[1], x + 1) }
  }
  return { left: first(columns), right: last(columns) + 1, top: first(rows), bottom, foot, width, height }
}

/** Generated pictures get the same frame as the photos: near-white made white, product centred, 88% of the longer side. */
async function frame(file, name) {
  const white = await sharp(file).flatten({ background: '#fff' }).removeAlpha().linear(1.035, 0).png().toBuffer()
  const box = await bounds(white)
  const pad = Math.round(Math.max(box.right - box.left, box.bottom - box.top) * 0.012)
  const left = Math.max(0, box.left - pad), top = Math.max(0, box.top - pad)
  const cut = await sharp(white).extract({ left, top,
    width: Math.min(box.width, box.right + pad) - left, height: Math.min(box.height, box.bottom + pad) - top }).png().toBuffer()
  for (const [size, side, quality] of [['card', 440, 80], ['large', 900, 82]]) {
    const inner = Math.round(side * 0.9)
    const product = await sharp(cut).resize(inner, inner, { fit: 'inside' }).png().toBuffer()
    await sharp({ create: { width: side, height: side, channels: 3, background: '#fff' } })
      .composite([{ input: product }]).webp({ quality }).toFile(here(`public/photos/${size}/${name}.webp`))
  }
}

const pages = {}
for (const entry of types) {
  for (const photo of entry.photos) for (const size of ['card', 'large']) copyFileSync(join(real, photo[size]), here('public/photos/' + photo[size]))
  const extra = madeFor(entry.type)
  await Promise.all(extra.map(name => frame(join(made, name + '.png'), name)))
  entry.photos.push(...extra.map(name => ({ card: `card/${name}.webp`, large: `large/${name}.webp`, generated: true,
    changes: ['cropped, centred on white, resized, converted to WebP'] })))
  entry.count = entry.photos.length
  // drop: how far the picture moves down, in % of its height, so that the product stands on the shelf.
  pages[entry.type] = await Promise.all(entry.photos.map(async photo => {
    const { bottom, foot, width, height } = await bounds(here('public/photos/' + photo.card))
    const percent = (part, whole) => Math.round(100 * part / whole)
    return { name: photo.card.slice(5, -5), drop: Math.round(1000 * (height - bottom) / height) / 10,
      foot: [percent(foot[0], width), percent(foot[1] - foot[0], width)], ...(photo.generated && { generated: true }) }
  }))
}

const { version, sizes, credit } = manifest
writeFileSync(here('src/photos/manifest.json'), JSON.stringify({ version, sizes, credit,
  note: 'Photo for a product = photos[product_id % count] of its type. Never reorder; adding a photo changes the picks for that type. '
    + 'Each photo shows the product type, not the exact item. "generated": true marks a computer-generated picture.', types }, null, 1) + '\n')
writeFileSync(here('src/photos/photos.json'), '{\n' + Object.entries(pages).map(([type, list]) => `  ${JSON.stringify(type)}: ${JSON.stringify(list)}`).join(',\n') + '\n}\n')

// The shelf board: the front edge of one shelf of the wall, mirrored so that it repeats without a seam.
if (wall && existsSync(wall)) {
  const edge = await sharp(wall).extract({ left: 924, top: 736, width: 800, height: 21 }).png().toBuffer()
  await sharp({ create: { width: 1600, height: 21, channels: 3, background: '#5a3a28' } })
    .composite([{ input: edge, left: 0, top: 0 }, { input: await sharp(edge).flop().toBuffer(), left: 800, top: 0 }])
    .webp({ quality: 82 }).toFile(here('src/photos/board.webp'))
}
const all = types.flatMap(type => type.photos)
console.log(`${types.length} types, ${all.length} pictures, ${all.filter(photo => photo.generated).length} of them generated`)
