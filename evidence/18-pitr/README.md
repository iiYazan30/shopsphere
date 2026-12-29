# Step 18: every price set to zero by mistake, and brought back

29 December 2026. `bash backup/pitr-demo.sh` plays the whole accident on the live full database ([output](pitr-demo.txt)).

**Result: all 60,001 prices are right again after 8 minutes 14 seconds, and none of the 65 orders is lost.**

| | Measured | How |
|---|--:|---|
| RPO of this mistake | 0 transactions | The second server holds exactly the transactions before the mistake (GTID sets equal). The first was never rolled back |
| RPO if the first server were lost | at most 271 ms seen | How far the binary log archive ran behind the server, at 58 moments while orders were placed |
| **RTO** | **494 s** | From the start of the recovery to the last price repaired in the shop |
| finding the transaction | 22 s | Searching the archived binary log |
| second server restored | 461 s | 332 s of files, 116 s of binary log |
| prices back in the shop | 11 s | One `UPDATE`, only where the price was still zero |
| Search index up to date | 21 s later | The queue of step 10 was empty |

## What the script does

1. Checks that the archive has every binary log since the newest backup, changes one price, places 12 orders, and saves
   the correct prices in a file. The recovery does not use that file: it is for the comparison, and for putting the
   prices back if the script stops half way.
2. Runs `UPDATE products SET price = 0`.
3. A merchant corrects one price by hand, and a customer orders every few seconds through the app until the end.
4. Finds the mistake in the binary log, restores the second server to the transaction before it, and copies the prices
   from there to the first server.
5. Compares every price and every order. An empty or incomplete list fails.

## Checks

- Every price equals the saved one, except product 7, which keeps the merchant's later 45.61.
- Product 2 has the price that was changed after the backup, so it came from the binary log.
- The 65 orders the app confirmed (12 before the mistake, 53 after it) are the only new orders, each with its lines, its
  payment and the same total.

## Why not `--skip`

Leaving out only the mistake and replaying the rest sounds simpler, but gives wrong prices here. The binary log keeps
whole rows, so an order after the mistake wrote the zero price again. Transaction 1721 of the first run, product 1053:

```
before  price 0.00  stock 65
after   price 0.00  stock 64
```

This was read from the log. `--skip` itself has still not been run.

## What went wrong on the way

- **The first run stopped at the repair:** a syntax error in the SQL generation, which the automatic fallback shared. The
  second server was right, so after the fix the same command repaired all 60,000 prices. The numbers above are from the
  second run, started from the beginning. Its replay took 116 s instead of 25 s because the log also held the first
  run's mistake and repair. The first run's restore took 316 s.
- **Codex reviewed the scripts before the live run.** Fixed from it: a hole in the archive now stops the restore, an
  unknown option stops it before the second server is emptied, the repair demands exactly the right transactions and
  retries after a deadlock, and a stopped demo puts the prices back.

## Limits

- Nobody had to notice the mistake here. In real life that time is added to the 494 s.
- 48 orders contain a product sold at price 0. The customers confirmed that total, so the script leaves them; what to do
  is the owner's decision.
- A cart with only zero-price products shows a total of 0, while checkout asks for 4.99 of shipping, so by the code such
  an order is refused. The test orders therefore also hold the product with the corrected price.
- The audit log also had the old prices, because a trigger writes them. It covers only a few columns; the restore works
  for any table.
- The backups are on the same disk as the database.
- The two runs left 105 test orders and about 240,000 audit rows.
