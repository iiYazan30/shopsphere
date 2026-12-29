# Step 16: the merchant's pages and the admin's page

29 December 2026. Written by Codex from a specification; reviewed and corrected by Claude.

`manage.mjs` drove a real browser over the built site, the real API and the full data (it needs `playwright-core`,
which is not a dependency of the project):

| What | Result |
|---|---|
| Merchant opens the overview of the biggest store (30,023 orders in 30 days) | numbers and chart in about 1 s |
| Merchant changes a product's name, price and stock | the shopper's page shows all three at once; put back afterwards |
| A price with three decimals, taking more than there is, a SKU that is taken | refused, with the reason |
| Merchant fulfils then cancels a paid order (one of our own test orders) | asks first; payment "Refunded"; the order leaves the sales total |
| Switching to the merchant's other store | stays on Products |
| Admin suspends a store | asks first; the shopper gets "Page not found"; activating brings it back |
| 1280 and 390 px | no sideways scroll, every link and button at least 44 px high |

`npm test`: 64 tests pass. Best sellers are ranked by money, so the list shows money. `cancel-order.png` was taken
before the order page got its full width.
