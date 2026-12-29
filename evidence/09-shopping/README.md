# Step 9: browsing, my orders, and the cart in Redis

29 December 2026, on the full data. Written by Codex from a specification, reviewed and tested by Claude.

**Result: every shopping request takes under 0.4 seconds the first time and under 0.07 seconds normally. The target
was one second.** All 59 backend tests pass (`bash backend/test.sh`).

`speed-check.txt` comes from `bash backend/speed-check.sh`: each request ten times, right after the backend starts, for
the biggest store and a small one. Times are measured on this computer, so they leave out a real network.

## How it works

- **Pages continue from the last row** ("the next 24 after product 512"), never `OFFSET`. Page 21 of a customer's
  3,892 orders takes 23 ms, the same as page 1.
- **My orders** takes one page from each of the customer's stores through the `customer_id` index, then merges them,
  so a customer with thousands of orders reads only a few rows.
- **The cart** is one Redis hash per user that expires after 30 days without a change. It holds product numbers and
  quantities only. Prices and stock are read from MySQL each time, so the cart never shows an old price.
- **One store per cart** is checked and written in one Lua script. A test sends 20 products from two stores at the same
  moment, and the cart ends with one store.
- Nothing is reserved by the cart. Stock is taken at checkout, in step 11.
- `products` got no new index: with 60,001 rows the slowest page needs 68 ms.
