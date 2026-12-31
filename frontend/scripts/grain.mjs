// node scripts/grain.mjs: writes src/theme/grain.svg and grain-dark.svg.
// The quiet wood grain behind the pages: long lines that bend around a few knots, drawn by rule, repeating without a seam.
import { writeFileSync } from 'node:fs'
const width = 1400, height = 1000, step = 100, tau = Math.PI * 2
let seed = 11
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const knots = [[250, 300, 52, 190], [905, 760, 66, 230], [1240, 210, 34, 130]]
const wrap = (d, size) => d - size * Math.round(d / size)
const lines = []
for (let x = 0; x < width;) {
  const points = []
  for (let y = 0; y <= height; y += step) {
    let shift = 9 * Math.sin(tau * (y / height + x / width)) + 5 * Math.sin(tau * (2 * y / height - 2 * x / width) + 1)
    for (const [kx, ky, push, tall] of knots) {
      const dx = wrap(x - kx, width) || .01, dy = wrap(y - ky, height)
      shift += Math.sign(dx) * push * Math.exp(-Math.abs(dx) / 95) * Math.exp(-(dy * dy) / (tall * tall))
    }
    points.push([x + shift, y])
  }
  // Catmull-Rom through the points, as cubic curves; the ends meet because the shape repeats every `height`.
  const at = i => i < 0 ? [points[points.length - 2][0], -step] : i >= points.length ? [points[1][0], height + step] : points[i]
  const n = v => Math.round(v)
  let d = `M${n(points[0][0])} 0`
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`
  }
  lines.push(`<path d="${d}" stroke-width="${(.6 + random() * .9).toFixed(1)}" opacity="${(.35 + random() * .65).toFixed(1)}"/>`)
  x += 9 + random() * random() * 46
}
const draw = (stroke, opacity) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><g fill="none" stroke="${stroke}" stroke-opacity="${opacity}">${lines.join('')}</g></svg>`
for (const [name, stroke, opacity] of [['grain', '#9a6b3c', .15], ['grain-dark', '#d39a4a', .17]]) {
  writeFileSync(new URL(`../src/theme/${name}.svg`, import.meta.url), draw(stroke, opacity))
}
