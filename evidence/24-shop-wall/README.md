# Step 24: the shop wall as the front page

Yazan approved the wall on 31 December 2026. It is now the real home page, and its colours, fonts, header and buttons
are used on every page. Look: [docs/theme/SPEC.md](../../docs/theme/SPEC.md).
The wall pictures are computer-generated ([how](../../frontend/src/wall/images/README.md)).

## Checked in the browser

`check.mjs` in Edge, on the full data: every line passes ([check.txt](check.txt)).

- All 12 shelves open the right category with mouse, simulated touch and keyboard. Each time the page shows the 24
  products the API returned, all of that category, and Back returns to the same shelf.
- The shelf on "All products" shows the real counts. Typing "vase" lights the Home shelf; Enter opens the real search.
- Stores, a store page, cart, sign-in, My orders, the merchant's overview, orders and products, and the admin list open.
- Five screen sizes from 360 to 1440 px: no sideways scroll, no covered label, every control at least 44 px high.

The check adds one product to the demo customer's cart and removes it. It places no order.

## Home page speed

From the start of the visit, with an empty cache, until the picture and fonts are drawn and the 12 shelves can be opened.
Median of 9 loads. Target: under 1 second.

| Screen | The site as we run it, `npm run dev` | Built version | Pictures |
|---|--:|--:|--:|
| Desktop 1440 x 900 | 414 ms | 233 ms | 75 KB |
| Desktop, sharp screen (2x) | 463 ms | 265 ms | 231 KB |
| Phone 390 x 844 | 397 ms | 232 ms | 139 KB |
| Phone, processor slowed 4 times | 1,753 ms | 1,039 ms | 139 KB |

The first three rows meet the target. The slowed phone is an extra test, not part of the target, and is just over it even
when built. Everything ran on one PC, so there is no network delay in these numbers. The home page asks the database
for nothing, so the size of the data does not slow it. Raw: [speed.txt](speed.txt), [speed-build.txt](speed-build.txt).

## Repeat it

With the site running, and `playwright-core` installed in a folder outside the repo:

```sh
export TOOLS=<that folder>
node evidence/24-shop-wall/check.mjs --shots evidence/24-shop-wall
node evidence/24-shop-wall/speed.mjs                                  # add http://localhost:4173 for `npx vite preview`
```

Pictures: [home](home-desktop.png), [home on a phone](home-phone.png), [store](store-desktop.png), [store on a phone](store-phone.png).

## Still in the old style

The inside layout of the category, search, product, store, cart, order, merchant and admin pages, and the stitched
product pictures and store patterns. Product photos come next, then those pages.
