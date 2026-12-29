# Step 11: checkout as one transaction

29 December 2026.

**Result: 320 customers check out the last 100 pieces at the same moment. Exactly 100 get an order, 220 are told it is
sold out, the stock is 0, and nothing is left half written.**

| File | What it is | Command |
|---|---|---|
| `oversell-demo.txt` | The 320 customers, over HTTP, from an empty database | `bash backend/oversell-demo.sh` |
| `speed-check.txt` | Every shopping request on the full data, and five real checkouts of 45 to 145 ms | `CHECKOUT=1 bash backend/speed-check.sh` |

`checkout/CheckoutTest.java` covers the same and more; all backend tests pass.

## One transaction (`checkout/OrderWriter.java`)

1. Write the request's key in `checkout_requests`.
2. Lock the store row as shared, so it cannot be suspended half way.
3. Take the stock, product by product in ascending id:
   `UPDATE products SET stock_qty = stock_qty - 2 WHERE id = 7 AND stock_qty >= 2`. Checking and subtracting are one
   statement. No row changed means sold out, and everything is rolled back.
4. Read the prices of the locked rows and compare the total with the one the customer saw.
5. Write the order, its lines and the payment, then commit.

- **Pressing the button twice.** The browser sends one `Idempotency-Key` per checkout. Twenty equal requests at once
  give one order, and all twenty answers show it.
- **The cart** is in Redis, outside the transaction, so it is emptied after the commit. If the server stops between the
  two, repeating the request returns the same order and empties the cart.
- **Payment is simulated.** `card` is captured at once, `cod` stays authorized until delivery.

## Two settings

- `innodb_flush_log_at_trx_commit` is back to **1**: a confirmed order is on disk. With 2, a power cut could lose about a
  second of orders. The 320 customers took 4.8 s with 1 and 4.1 s with 2, one run each.
- The first run gave 70 customers an error instead of an answer: buyers of one product wait for each other's commit,
  and 10 connections with a 2-second wait were not enough. Now there are 30 connections and a 10-second wait, and if
  even that runs out the answer is 503 with `Retry-After`.

## Known limit

One product sells to one customer at a time, about 25 to 30 orders a second on this computer. Different products do not
wait for each other.
