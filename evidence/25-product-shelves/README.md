# Step 25: the pages behind the wall, as shelves of product photos

Category, search, product and store pages, the store list, and the small pictures in cart, orders and merchant pages.
Look: [docs/theme/SPEC.md](../../docs/theme/SPEC.md). Pictures: [where they come from](../../frontend/src/photos/README.md).
Of 346 pictures, 263 are real photos and 83 are computer-generated. Every generated one was looked at before use.

## Checked in the browser

`check.mjs` in Edge, on the full data: every line passes ([check.txt](check.txt)).

- All 12 categories and 69 type links: the products match the API, are of that type, and show a picture of that type.
- Search filters, clear, sorting and "Show more"; the same in a store.
- The same product has the same picture on its card, its page and in the cart. The line under it says it shows the type,
  or that it is computer-generated.
- Keyboard: Tab, visible focus, store link, "+", Enter.
- Empty answers and server errors on four pages show a message and a way out.
- Six pages on five screen sizes from 360 to 1440 px: no sideways scroll, no covered text, controls at least 44 px high.
- **A whole purchase**, once, with `--order`: wall, Home shelf, product, sign-in, cart, checkout, order 7409104.
  It ran with a separate Redis database, because the demo customer's cart already held someone's product.

`backend/test.sh` passed 143 tests, `npm test` 82, and the step 24 check still passes.

## Page speed

From the start of the visit, with an empty browser cache, until the data, the pictures in view and the fonts are drawn.
Seven loads of each page; every load opens another category, product, store or word. Median / slowest, in ms.

| Page | Target | Built, desktop | Built, phone | `npm run dev`, desktop | `npm run dev`, phone |
|---|--:|--:|--:|--:|--:|
| All products | 1,000 | 333 / 472 | 296 / 307 | 539 / 753 | 488 / 635 |
| One category | 1,000 | 298 / 430 | 298 / 327 | 528 / 582 | 493 / 523 |
| Product | 1,000 | 270 / 285 | 217 / 232 | 451 / 513 | 415 / 563 |
| Store list | 1,000 | 357 / 507 | 314 / 339 | 563 / 680 | 486 / 635 |
| Store | 1,000 | 273 / 287 | 261 / 378 | 556 / 664 | 454 / 521 |
| Search | 2,000 | 341 / 401 | 264 / 322 | 468 / 674 | 477 / 633 |
| Cart | 1,000 | 236 / 271 | 240 / 295 | 445 / 481 | 454 / 545 |
| My orders | 1,000 | 262 / 280 | 243 / 268 | 459 / 538 | 475 / 581 |

The biggest layout jump in these loads is 0.010, and 0.027 in `check.txt`; under 0.1 counts as good. Everything ran on one PC, so there is no network delay.
Raw: [speed-build.txt](speed-build.txt), [speed.txt](speed.txt).

**A dev server that has been open for long can be much slower.** The one on port 5173 had been running for an hour, while
the picture files were rebuilt under it several times. It used 1.5 processor cores while idle, and pages took 2.1 to 2.9 s
(medians). A fresh one on the same code gave the numbers above. The cause inside Vite was not looked for. Restart
`npm run dev` before a demo.

## Known limits

- A photo shows the type of product, so products of one type share 3 or more pictures.
- There is no rating to show: the course data has none.
- `GET /api/stores` now also returns each store's three newest products, for its shelf. It only reads.

## Repeat it

```sh
export TOOLS=<folder with playwright-core>
node evidence/25-product-shelves/check.mjs                 # --order also places one real order
node evidence/25-product-shelves/speed.mjs                 # add http://localhost:4173 for `npx vite preview`
```

Pictures: [category](category-desktop.png), [product](product-desktop.png), [search](search-desktop.png),
[stores](stores-desktop.png); on a phone: [category](category-phone.png), [product](product-phone.png), [store](store-phone.png).
