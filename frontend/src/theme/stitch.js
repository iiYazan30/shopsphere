// Embroidery artwork as plain data: { width, height, paths: [{ color, d }] }.
// Render it with <Stitched>; nothing here builds HTML, so product titles are safe.
import sprites from './sprites.json' with { type: 'json' };

export const threads = {
  red: '#b5122e', brick: '#7f0d20', rose: '#ff5a6e', pink: '#ef6a85', green: '#1f7a4d', pine: '#12502f',
  mint: '#7cc39a', gold: '#e3a21a', ochre: '#a87208', indigo: '#2f45a0', navy: '#1e2d6b', sky: '#7fb2e5',
  linen: '#d9ccb4', flax: '#b8a684', brown: '#8a4b22', bark: '#5b2f13', steel: '#8b93a3', iron: '#5c6473',
  ink: '#17121a', white: '#ffffff',
};

const MATERIALS = {
  Cotton: ['linen', 'flax'], Linen: ['linen', 'flax'], Canvas: ['flax', 'brown'], Wool: ['pink', 'red'],
  Silk: ['rose', 'red'], Denim: ['indigo', 'navy'], Leather: ['brown', 'bark'], Oak: ['brown', 'bark'],
  Bamboo: ['mint', 'green'], Recycled: ['green', 'pine'], Glass: ['green', 'pine'], Ceramic: ['red', 'brick'],
  Steel: ['steel', 'iron'], Silver: ['steel', 'iron'], Brass: ['gold', 'ochre'],
};
// accent, light
const ACCENTS = [['gold', 'indigo'], ['red', 'gold'], ['indigo', 'linen'], ['pink', 'indigo'], ['green', 'gold'], ['sky', 'red']];
const BORDER_COLORS = [['red', 'indigo'], ['green', 'red'], ['indigo', 'pink'], ['gold', 'green'], ['red', 'green'], ['indigo', 'gold'], ['pink', 'red'], ['green', 'indigo']];
const BORDERS = [
  ['...x....', '..xxx...', '.xx.xx..', '..xxx...', '...x....'],
  ['x...x...', '.x.x.x.x', '..x...x.', '.x.x.x.x', 'x...x...'],
  ['..x.x...', 'x..x..x.', '.xxxxx..', 'x..x..x.', '..x.x...'],
  ['...x....', '..xxx...', '.xxxxx..', 'xxxxxxx.', '...x....'],
  ['xx..xx..', '.xx..xx.', '..xx..xx', '.xx..xx.', 'xx..xx..'],
];
const CATEGORY_FALLBACK = {
  Apparel: 'T-Shirt', Footwear: 'Sneakers', Electronics: 'Speaker', Home: 'Mug', Beauty: 'Perfume',
  Grocery: 'Olive Oil', Toys: 'Kite', Garden: 'Planter', Baby: 'Stroller', Books: 'Notebook', Jewelry: 'Ring',
  Sports: 'Football',
};
const NOUNS = Object.keys(sprites).sort((a, b) => b.length - a.length);

function draw(width, height, colorAt) {
  const runs = {};
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width;) {
      const color = colorAt(x, y);
      let end = x + 1;
      while (end < width && colorAt(end, y) === color) end++;
      if (color) (runs[color] ??= []).push(`M${x} ${y}h${end - x}v1h-${end - x}z`);
      x = end;
    }
  }
  return { width, height, paths: Object.entries(runs).map(([color, parts]) => ({ color, d: parts.join('') })) };
}

function spriteFor({ title, category }) {
  const noun = NOUNS.find((name) => title === name || title.endsWith(` ${name}`));
  return sprites[noun ?? CATEGORY_FALLBACK[category]] ?? null;
}

function productColors({ id, title }) {
  const material = title.split(' ').find((word) => MATERIALS[word]);
  const [main, shade] = MATERIALS[material] ?? Object.values(MATERIALS)[id % 15];
  const usable = ACCENTS.filter(([accent, light]) => ![main, shade].includes(accent) && ![main, shade].includes(light));
  const [accent, light] = usable[id % usable.length];
  return { m: main, s: shade, x: accent, l: light, d: 'ink', g: main === 'green' ? 'mint' : 'green' };
}

/** Square-ish card picture: the product between two borders. product = { id, title, category } */
export function productTile(product) {
  const sprite = spriteFor(product);
  const colors = productColors(product);
  return drawTile(product.id, (x, y) => colors[sprite?.[y - 10]?.[x - 8]] ?? null);
}

export function productTileBorder(id) {
  return drawTile(id, () => null);
}

function drawTile(id, productColor) {
  const border = BORDERS[id % BORDERS.length];
  const [motif, line] = BORDER_COLORS[id % BORDER_COLORS.length];
  return draw(48, 52, (x, y) => {
    const edge = Math.min(y, 51 - y);
    if (edge === 1 || edge === 9) return line;
    if (edge >= 3 && edge <= 7) return border[edge - 3][x % 8] === 'x' ? motif : null;
    return productColor(x, y);
  });
}

/** Small picture for lists, cart and dashboard rows. */
export function productThumb(product) {
  const sprite = spriteFor(product);
  const colors = productColors(product);
  return draw(32, 32, (x, y) => colors[sprite?.[y]?.[x]] ?? null);
}

// star, star light side, ring 1, ring 2
const COLORWAYS = [
  ['rose', 'pink', 'mint', 'gold'], ['gold', 'linen', 'rose', 'mint'], ['mint', 'white', 'rose', 'gold'],
  ['sky', 'white', 'gold', 'rose'], ['pink', 'linen', 'sky', 'gold'], ['rose', 'gold', 'sky', 'mint'],
  ['linen', 'flax', 'rose', 'mint'], ['gold', 'rose', 'sky', 'pink'], ['mint', 'gold', 'pink', 'sky'],
  ['sky', 'mint', 'pink', 'gold'],
];
const RINGS = [[1, 3, 4, 6, 8, 9, 11], [0, 2, 5, 6, 9, 11], [2, 3, 7, 8, 11], [0, 1, 2, 6, 10, 11], [4, 5, 6, 10, 11]];

/** The store's own pattern for its black hero band. Every store id from 1 to 200 gets a different one. */
export function storePattern(storeId, width = 80, height = 50) {
  const n = (storeId - 1) % 200;
  const [star, starLight, ringA, ringB] = COLORWAYS[n % 10];
  const size = 6 + (Math.floor(n / 10) % 4);
  const rings = RINGS[Math.floor(n / 40)];
  const period = 40;
  const fold = (value, centre) => Math.abs(((((value - centre) % period) + period * 1.5) % period) - period / 2);
  return draw(width, height, (x, row) => {
    const y = row + 15;
    let a = fold(x, 20), b = fold(y, 20);
    const high = Math.max(a, b), low = Math.min(a, b);
    if (high === 0) return ringB;
    if (low > 0 && low <= size && high > low && high <= low + size) {
      if (high === low + size || low === size) return 'white';
      return a > b ? star : starLight;
    }
    a = fold(x, 0); b = fold(y, 0);
    const ring = rings.indexOf(a + b);
    if (ring >= 0) return a + b === 11 ? 'white' : [ringA, ringB, star][ring % 3];
    for (const [cx, cy] of [[20, 0], [0, 20]]) {
      const distance = fold(x, cx) + fold(y, cy);
      if (distance <= 1) return star;
      if (distance === 3) return ringA;
      if (distance === 5) return 'white';
    }
    return null;
  });
}

/** Band used above the footer. */
export function footerBand(width = 160) {
  return draw(width, 9, (x, y) => {
    if (y === 0 || y === 8) return 'pink';
    const b = Math.abs(y - 4), a = Math.abs((x % 14) - 7);
    if (a + b === 3 || a + b === 0) return 'white';
    if (a + b === 1) return 'pink';
    return Math.abs(((x + 7) % 14) - 7) + b <= 1 ? 'gold' : null;
  });
}

/** Column chart. One stitch is `unit` high in money; returns one path per column, in order. */
export function salesColumns(values, unit, rows) {
  return values.map((value, i) => {
    const height = Math.min(rows, Math.round(value / unit));
    return `M${i * 4} ${rows - height}h3v${height}h-3z`;
  });
}
