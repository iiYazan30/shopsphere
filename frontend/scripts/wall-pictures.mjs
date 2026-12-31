// node scripts/wall-pictures.mjs <wall.png> <folder with sharp>: writes src/wall/images/ from the 3548 x 1774 original.
import { createRequire } from 'node:module'
import { statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { bays } from '../src/wall/sections.ts'
const [, , original, tools] = process.argv
const sharp = createRequire(tools + '/x.js')('sharp')
const out = name => fileURLToPath(new URL('../src/wall/images/' + name, import.meta.url))
const avif = quality => ({ quality, effort: 6, chromaSubsampling: '4:4:4' })
const jobs = [
  sharp(original).resize(1774).avif(avif(52)).toFile(out('wall-1774.avif')),
  sharp(original).resize(1774).webp({ quality: 76 }).toFile(out('wall-1774.webp')),
  sharp(original).avif(avif(50)).toFile(out('wall-3548.avif')),
]
for (const [i, { crop: [l, t, r, b] }] of bays.entries()) {
  const cut = () => sharp(original).extract({ left: l * 2, top: t * 2, width: (r - l) * 2, height: (b - t) * 2 })
  jobs.push(cut().avif(avif(48)).toFile(out(`bay-${i + 1}.avif`)), cut().webp({ quality: 72 }).toFile(out(`bay-${i + 1}.webp`)))
}
await Promise.all(jobs)
const tiny = await sharp(original).resize(32, 16).blur(0.7).webp({ quality: 40 }).toBuffer()
console.log('--blur for ShopWall.tsx: data:image/webp;base64,' + tiny.toString('base64'))
for (const name of ['wall-1774.avif', 'wall-1774.webp', 'wall-3548.avif', ...bays.flatMap((_, i) => [`bay-${i + 1}.avif`, `bay-${i + 1}.webp`])]) console.log(name, Math.round(statSync(out(name)).size / 1024) + ' KB')
