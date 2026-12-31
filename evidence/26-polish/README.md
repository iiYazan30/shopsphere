# Step 26: polish of the controls, the ground and every page

The same shop, finished: search suggestions, dropdowns, buttons, cards, the ground behind the products, and the pages
that still had the old layout. Rules, sources and the control set: [docs/theme/SPEC.md](../../docs/theme/SPEC.md#controls).

## Before and after

Same page, same window, 1440x900 and 390x844.

| Computer | Phone |
|---|---|
| [Suggestions](suggest.jpg), [filters](search-filtered.jpg), [sort by](sort-open.jpg), [product](product.jpg), [category](category.jpg) | [Suggestions](suggest-phone.jpg), [product](product-phone.jpg), [filters](search-filtered-phone.jpg) |
| [Cart](cart.jpg), [checkout](checkout.jpg), [sign in](signin.jpg), [added to cart](added.jpg) | [Merchant's orders](merchant-orders-phone.jpg) |

## The ground

Three were tried on the same product page, against [the flat one](background/flat-before.jpg): [plaster](background/plaster.jpg)
could hardly be seen, [brass panel lines](background/panel-lines.jpg) competed with the product, and
[oak grain](background/oak-grain-chosen.jpg) was chosen. It was made fainter afterwards, so that small text stays easy to read.

## Checked

- `check.mjs` in Edge, on the full data: 13 lines pass ([check.txt](check.txt)). Suggestions, dropdowns, filters, quantity and
  add-to-cart by mouse, keyboard and simulated touch; contrast; a short window; reduced motion; 10 pages at 5 widths.
- **The header**, simplified afterwards as Yazan asked: `--only 'Way back|Categories'` ([header.txt](header.txt)). From 14 pages
  of a guest, a customer, a merchant and an admin, one press opens the wall by mouse, keyboard and simulated touch. The
  header fits at 10 widths from 360 to 1920 px, and all 12 categories open without the wall.
  Pictures: [computer](header-desktop.jpg), [phone](header-phone.jpg). The other pictures here show the header before that.
- **A whole purchase** in the browser, from a suggestion to the order ([purchase.txt](purchase.txt)): order 7409106. An earlier
  run made 7409105. Both ran on a second backend with its own Redis database, so the demo customer's cart was not touched.
- `npm test`: 98 pass, eight runs in a row. Two tests had failed now and then, because they acted before React's effects had
  run; they now wait. The checks of steps 24 and 25 were adapted to the new markup and pass.
- Codex (gpt-6.2-sol) audited the site before the work and reviewed it after, and Claude did the same. The 11 findings of
  the last review were fixed, except that the note about repeated pictures is in the footer, not above each list.

## Page speed

`node evidence/25-product-shelves/speed.mjs http://localhost:4173` on the built site: empty browser cache, 7 loads each.
Every load met its target (1 s, search 2 s). Slowest: 704 ms for a page, 505 ms for search. Medians 230 to 624 ms
([speed.txt](speed.txt)). A run 15 minutes earlier, before the last fixes, gave medians of 209 to 360 ms. The difference
was not looked into; other programs were running on the PC.

## Known limits

- Safari and Firefox were not tested. They show their own list inside our closed dropdown field.
- Touch was simulated in Edge, not tried on a real phone.
- Suggestions come from the shop's 69 product types, its categories, and stores in the first 8 results. They are not
  ranked by what people search for.

## Repeat it

```sh
export TOOLS=<folder with playwright-core>
node evidence/26-polish/check.mjs                      # --order buys one product: read below first
node evidence/26-polish/shots.mjs <folder>             # the pictures, 27 pages at two sizes
```

`--order` stops if the customer's cart is not empty. To keep that cart out of it, start a second backend with
`REDIS_DATABASE=7 SERVER_PORT=8082 SEARCH_SYNC_ENABLED=false`, then a site with `API_PROXY_TARGET=http://localhost:8082`,
and pass its address as `SITE`.
