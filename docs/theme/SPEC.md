# ShopSphere theme: Palestinian embroidery

Chosen by Yazan on 28 Dec 2026. The approved look is row A of the canvas: https://claude.ai/artifact/3QcZaT5UBNUh46RxbQHe6L (storefront and merchant dashboard). Where this file and the canvas differ, this file wins.

The interface is in English, left to right, like the course data.

## Files

| File | Use |
|---|---|
| `src/theme.css` | Colours, type, buttons, fields, grid, table. Import once. |
| `src/stitch.js` | Turns a product, store or number into stitches. Returns data, no HTML. |
| `src/Stitched.jsx` | `<StitchDefs />` once near the root, then `<Stitched art={...} />` anywhere. |
| `src/sprites.json` | Generated. Do not edit by hand. |
| `scripts/drawings.mjs` | The source drawings, one per product type. |
| `scripts/build-sprites.mjs` | `node scripts/build-sprites.mjs` rebuilds `sprites.json`. No packages needed. |

Copy `src/` into the frontend's `src/theme/`, and `scripts/` into the frontend's `scripts/`. Then change the output path on the `writeFileSync` line of `build-sprites.mjs` to match.

## Rules of the look

1. White pages, one black band per page. On the storefront it holds the store name and its pattern; on the dashboard, total sales and the daily chart.
2. Stitches are for pictures and chart marks only. Never put stitches behind text.
3. Square corners everywhere, no shadows, no gradients. Separate things with space first, then a line.
4. Madder red means brand, link or problem. It is never a plain decoration inside a page's content.
5. `Jersey 10` is for the logo, store name, headings and large figures, at 32px or more. Prices, tables, buttons and all other text use `Work Sans`.
6. Wrap a currency sign beside a large figure in `.currency`. Prices use the store's own `currency` column, so nothing is hard-coded to shekels.
7. Text sizes: 16px body, 17px semibold product names, 14px the smallest.

Contrast on white: ink 18.5, madder 6.8, muted 6.5. On ink: secondary text 14.1, rose 6.1. All pass 4.5.

## Artwork

- **Product card:** `productTile({ id, title, category })`. The last words of the title pick the drawing, the material word picks the colour (Ceramic is red, Oak is brown), and the id picks the border and accents. The same product always looks the same.
- **Lists, cart, dashboard rows:** `productThumb(product)` at 56 x 56.
- **Store hero:** `storePattern(store.id)` with `cover`. Ids 1 to 200 each give a different pattern (checked). Past 200 they repeat.
- **Footer:** `footerBand()` on a madder ground, 45px high, with `cover`.
- Wrap calls in `useMemo`, keyed by product or store id.

8 of the 69 product types are drawn: Mug, Olive Oil, Sneakers, Planter, Speaker, Kite, T-Shirt, Perfume. Until a type is drawn it borrows its category's drawing; Sports, Books, Jewelry and Baby have none yet and show only the borders.

Still to draw:

- Apparel: Hoodie, Jeans, Jacket, Dress, Abaya, Scarf, Socks
- Footwear: Boots, Sandals, Loafers, Running Shoes, Slippers
- Electronics: Earbuds, Power Bank, Phone Case, Charger, Smart Watch
- Home: Candle, Cushion, Blanket, Vase, Lamp, Rug
- Beauty: Serum, Moisturizer, Lipstick, Hair Oil, Face Mask
- Grocery: Za'atar, Dates, Coffee Beans, Honey, Tea, Halva
- Sports: Yoga Mat, Water Bottle, Dumbbells, Football, Gym Bag
- Toys: Puzzle, Plush Bear, Building Blocks, Board Game
- Books: Notebook, Planner, Novel, Cookbook, Sketchbook
- Jewelry: Necklace, Bracelet, Earrings, Ring, Watch
- Baby: Onesie, Stroller, Bib Set, Rattle, Baby Blanket
- Garden: Seeds Pack, Garden Gloves, Watering Can

How to draw one: add its exact name to `drawings.mjs`, 200 x 200, four to eight shapes, front view, filling about 140 units and centred. Light comes from the left, so `shade` is a strip on the right. Roles: `main`, `shade`, `light`, `accent`, `dark`, `leaf` (plants only). One stitch is 6.25 units, so nothing thinner than 7 survives. Check it at 56px: if you can't name the object, simplify it.

## Storefront page

Header: logo, search, merchant sign in, cart count. Black band: store name, one line with the product count, one white button, pattern on the right (it drops below on a phone). Then the twelve categories as text links, the heading with the sort control, and the product grid: four across on a computer, two on a phone.

Card, top to bottom: tile, name, then price and "Add to cart" on one row. When `stock_qty` is 0, muted "Sold out" replaces the button.

## Merchant dashboard

Header: logo, Overview, Orders, Products, Customers, and the store switcher (20 merchants own two stores). Black band: total sales, three figures, daily chart. Below, three columns: orders by status, best sellers, running low. Then latest orders as a table.

- **Daily chart:** one `<svg>` with `viewBox="0 0 119 31"` and `salesColumns(values, unit, 31)`. Choose the smallest round `unit` that keeps the highest day at 30 stitches or fewer, and print it under the chart ("Each stitch is ₪1,500"). Friday and Saturday are `rose`, other days `linen`, with a legend. Each column shows its exact value on hover and keyboard focus, since stitches round the value.
- **Status bars:** `indigo`; `red` for cancelled and refunded. The number is always written beside the bar.

## States to build

- Loading: the linen ground with the borders only, no spinner. Text rows are plain linen blocks.
- Empty: one sentence and one button.
- Error: one sentence in ink saying what failed, and "Try again". Do not rely on red alone.
- Motion: none beyond instant hover colour changes.

## Done when

- `<StitchDefs />` appears once in the page and is not hidden with `display: none`.
- No sideways scroll at 390px; only the orders table scrolls inside its own box.
- Every control is at least 44px high and shows its focus ring.
- A 24-product page still meets the one-second page limit.
