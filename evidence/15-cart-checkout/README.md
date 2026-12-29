# Step 15: cart, checkout and my orders

29 December 2026. Written by Codex from a specification; reviewed and corrected by Claude.

`order-path.mjs` drove a real browser over the built site, the real API and the full data, at 1280 and 390 px: a guest
opens a product, is sent to sign in and comes back, adds two products, refuses a product of another store, changes a
quantity, pays, and finds the order in "My orders". (The script needs `playwright-core`, which is not a dependency of
the project.)

| What | Result |
|---|---|
| Whole path, card, 1280 px | order placed; answer and order page in about 0.3 s; cart back to 0 |
| Whole path, cash on delivery, 390 px, **the server's answer lost on purpose** | the page says it could not confirm; pressing again sent the same key; **one** order exists, not two |
| Product of another store | asks first; Escape keeps the cart and returns to the button |
| An order of someone else (`/orders/1`) | "Page not found" |
| Sideways scroll, controls under 44 px, page errors | none |

`npm test`: 41 tests pass. The checks left four small test orders of the demo customer in `shopdb_full`.
The database keeps UTC; the pages show the reader's own clock.
