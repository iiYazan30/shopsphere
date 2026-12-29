# Step 22: what a user waits for, in the browser

29 December 2026, on the full data. Codex wrote the measuring script and the store page fix; Claude reviewed them, wrote
`states.mjs` and the other fixes, and ran everything.

**Result: both speed targets are met by every page and action, also right after a restart of all servers. The slowest
page is the overview of the biggest store: under 0.8 s, and its target is 2 s. They were already met before this step,
so no index and no SQL was changed for speed.**

## Times, slowest run in milliseconds

From the click or the address until the page is complete: its content is visible, no loading block is left, the fonts are
in, and the picture is on the screen. "Cold" is a browser with an empty cache, "warm" the same page opened again.
Five runs each (Place order: three). "After a restart" is the first opening after MySQL, Redis, Elasticsearch and the
backend were restarted.

| Page or action | Target | Cold, before | Cold, after | Warm, before | Warm, after | After a restart | Verdict |
|---|--:|--:|--:|--:|--:|--:|---|
| Home | 1000 | 295 | 300 | 126 | 156 | 207 | met |
| Stores | 1000 | 179 | 294 | 96 | 137 | 241 | met |
| Store 1 | 1000 | 206 | 304 | 240 | 442 | 303 | met |
| Store 1 category cheapest | 1000 | 300 | 312 | 173 | 187 | 317 | met |
| All products | 1000 | 207 | 369 | 141 | 190 | 234 | met |
| Store 1 product | 1000 | 252 | 245 | 142 | 125 | 249 | met |
| Search one word | 2000 | 224 | 340 | 140 | 152 | 258 | met |
| Search two words with filters | 2000 | 298 | 258 | 170 | 108 | 241 | met |
| Sign in | 1000 | 178 | 211 | 77 | 93 | 155 | met |
| Cart | 1000 | 194 | 196 | 168 | 109 | 187 | met |
| Checkout | 1000 | 224 | 205 | 108 | 103 | 227 | met |
| My orders | 1000 | 217 | 281 | 174 | 141 | 279 | met |
| My order | 1000 | 201 | 253 | 108 | 165 | 238 | met |
| Merchant overview | 2000 | 511 | 619 | 620 | 434 | 684 | met |
| Merchant orders | 2000 | 231 | 297 | 127 | 175 | 251 | met |
| Merchant refunded orders | 2000 | 429 | 290 | 176 | 191 | 352 | met |
| Merchant order | 2000 | 215 | 263 | 110 | 125 | 202 | met |
| Merchant products | 2000 | 249 | 319 | 273 | 301 | 286 | met |
| Merchant low stock | 2000 | 268 | 364 | 190 | 176 | 460 | met |
| Merchant product | 2000 | 198 | 252 | 127 | 124 | 213 | met |
| Admin | 2000 | 239 | 257 | 110 | 140 | 241 | met |
| Header search | 2000 | – | – | 94 | 138 | 153 | met |
| Category filter | 2000 | – | – | 105 | 107 | 76 | met |
| Open store product | 1000 | – | – | 106 | 107 | 75 | met |
| Add to cart | 1000 | – | – | 58 | 58 | 57 | met |
| Increase quantity | 1000 | – | – | 44 | 41 | 43 | met |
| Go to checkout | 1000 | – | – | 44 | 42 | 43 | met |
| Place order | 1000 | – | – | 211 | 142 | 176 | met |
| Show more | 1000 | – | – | 50 | 70 | 52 | met |
| Merchant switch store | 2000 | – | – | 73 | 83 | 88 | met |
| Merchant open Orders | 2000 | – | – | 60 | 107 | 60 | met |

Store 1 is the biggest store (12% of all orders); the customer has about 4,000 orders. Medians, requests and sizes are in the
`.txt` files; every single request is in the `.json` files. Actions start from an open page, so they
have no cold time.

**The "after" numbers are not lower.** The PC itself was slower in the later round: pages that did not change, such as
Stores (179 to 294 ms cold), moved too. So the one speed change was judged by running the old and the new build in turn (below).

## A slow phone

Not part of the target: 390 px wide with the processor slowed four times (`phone.txt`, `phone-after.txt`). The store page
was the only one over its target before the change (1,180 ms): it asked for the store first, and for its products only after the
answer. Now it asks for all of it at once.

| Old and new build in turn, 12 runs each (`side-by-side.txt`) | Before, median | After, median |
|---|--:|--:|
| Store 1, cold | 973 ms | 890 ms |
| Home, cold (not changed) | 955 ms | 995 ms |

**Still open:** on such a phone the slowest first openings take 1.0 to 1.4 s (Home, store, products). Most of that is the browser
starting the application, not the server. Opened again, they take 0.4 to 0.8 s.

## Every page, at 1280 and 390 px

`states.mjs` opens 20 pages normally, with the API held back, with empty answers and with errors
([`states.txt`](states.txt)): no sideways scroll, no control under 44 px, no console errors, a loading, an empty and an
error state on each page that loads something, and "Try again" brings the page back. The failures are made in the browser, so the
servers are not touched.

Found by looking at the screenshots, and fixed:

- A product of a type we have no drawing for had an **empty picture** if its category was Baby, Books, Jewelry or Sports, and
  in the best sellers whatever its category, because that list did not say it.
- When the overview could not load, two headings stayed with nothing under them.
- Product 1 still had the name "Saxifrage Basket" from the search check of step 10. Its own name, "Travel Steel Seeds Pack", was
  read from the binary log and put back through the merchant's page API.
- Three unused style rules are gone. No unused files were found.

## Test orders in `shopdb_full`

**122**, worth 7,922.23 in the stores' currencies: 118 in store 1 and 4 in store 3, ids 7408982 to 7409103. Eight of them are from this step.
They are the only orders with a row in `checkout_requests`. `audit_log` has 240,044 rows, nearly all from step 18.

## Run it again

The built site on port 5173 (`npm run build`, then `npx vite preview --port 5173`), the backend with the demo profile, and
`PLAYWRIGHT_DIR` naming a folder with `playwright-core` (not a dependency of the project; it uses the installed Edge).

```sh
node evidence/22-speed/measure.mjs --out evidence/22-speed --label after        # places 3 real orders; --orders 0 places none
node evidence/22-speed/measure.mjs --out evidence/22-speed --label phone-after --runs 3 --width 390 --cpu 4 --orders 0
node evidence/22-speed/states.mjs
node evidence/22-speed/measure.mjs compare evidence/22-speed/before.json evidence/22-speed/after.json
```

Both scripts stop by themselves after 5 and 4 minutes, and empty or change the demo customer's cart.

Tests: 142 backend and 74 frontend tests pass, and the frontend builds.
