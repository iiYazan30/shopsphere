# Step 12: deadlocks, before and after

29 December 2026.

**Result: eight workers buying the same five products, half of them in reverse order, lost 762 of 1,200 orders to
deadlocks. Taking the stock in ascending product id brings deadlocks to zero, and all 1,200 orders are placed.**

`experiment.txt` comes from `bash db/deadlocks/run.sh`, which starts from an empty database and takes about a minute.

| | Placed, of 1,200 | Deadlocks | Lost orders |
|---|---|---|---|
| Cart order | 438 | 762 | 762 |
| Cart order, with retry | 1,169 | 1,536 | 31 |
| Ascending id, with retry (ShopSphere) | 1,200 | 0 | 0 |

MySQL's own counter went up by 2,298, exactly the 762 + 1,536 that the workers saw. The numbers change a little from
run to run; the last row does not. Stock was correct in all three: a cancelled transaction leaves nothing behind.

## Why it happens

One customer locks product 3 and wants 4, while another holds 4 and wants 3. Neither can continue, so MySQL cancels one
of them. The end of `experiment.txt` shows MySQL's own report of such a pair. If everyone locks in the same order, the
second customer waits at the first product and holds nothing the other one needs.

## In the application

- `checkout/OrderWriter.java` sorts the products. Cancelling an order, which returns stock, uses the same order.
- `retry/RetryOnDeadlock.java` runs a cancelled transaction again, up to three times with short random waits. Sorting
  prevents the deadlocks we know about; the retry is for the others.
- `CheckoutTest.aCheckoutCancelledByADeadlockIsTriedAgain` forces a real deadlock on a checkout and expects a normal
  order. Without the retry this test fails.
- A connection waits at most 5 seconds for a lock instead of MySQL's 50.
