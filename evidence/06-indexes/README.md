# Step 6: indexes, one at a time

28 and 29 December 2026, same machine and settings as [`03-before`](../03-before/README.md).

**Result: the same 5-minute workload went from 1,442 statements to 175,810 (about 5 to 576 per second), and no
query is stopped at the 20-second limit any more (78 were).** Ten indexes were tried and seven kept.

| File | What it is | Command |
|---|---|---|
| `workload/` | The workload of step 3 again, with the seven indexes | `bash db/baseline/measure.sh evidence/06-indexes/workload` |
| `reads.tsv` | index, query, store, before/after, run, ms, rows examined | `bash db/indexes/all.sh` |
| `inserts.tsv` | index, table, before/after, run, ms, rows, rows per second | same |
| `build.tsv` | index, table, seconds to build, size in MB | same |
| `plans.txt` | `EXPLAIN ANALYZE` with each new index | same |

Each index was built `INVISIBLE`, so nobody used it, then tested in one session with
`optimizer_switch='use_invisible_indexes=on'`. Only after all were measured did V16 make the good ones `VISIBLE`.

## Kept

Times are the last of three runs, on store 1 / store 100. For `events` before, there is one run.

| Index | Query | Before | After | Rows examined | Build | Size |
|---|---|--:|--:|--:|--:|--:|
| `uq_orders_number` (order_number) | `order_by_number` | 1,221 ms | 0.4 ms | 6M to 1 | 21 s | 183 MB |
| `idx_orders_store_created_total` (store_id, created_at, total) | `recent_orders_store` | 959 / 25 ms | 0.8 / 1.2 ms | 719,330 to 20 | 21 s | 189 MB |
| | `store_dashboard_kpis` | 824 / 22 ms | 9 / 0.5 ms | 719,310 to 37,664 | | |
| | `top_products_store` | 1,203 / 47 ms | 304 / 6 ms | 900,628 to 218,982 | | |
| | `store_orders_by_status` | 880 / 26 ms | 23 / 1.2 ms | 719,360 to 15,282 | | |
| `idx_orders_created_status_total` (created_at, status, total) | `daily_revenue_platform` | 1,285 ms | 213 ms | 6M to 315,196 | 18 s | 169 MB |
| `idx_payments_status_created` (status, created_at, order_id, amount) | `refunds_report` | 1,252 ms | 63 ms | 6M to 53,804 | 25 s | 221 MB |
| `idx_events_session` (session_id) | `events_for_session` | 25,044 ms | 0.7 ms | 44M to 11 | 312 s | 2,260 MB |
| `idx_events_store_time_type` (store_id, occurred_at, event_type) | `events_by_type_store` | 74,040 / 15,976 ms | 42 / 1.1 ms | 44M to 64,674 / 994 | 268 s | 1,237 MB |
| `idx_events_product_type_session` (product_id, event_type, session_id) | `product_view_funnel` | 51,717 ms | 143 ms | 44M to 84,937 | 386 s | 2,567 MB |

`abandoned_checkouts` uses two of these together: 268 s and 341 s in step 3, now 0.2 s and 0.03 s.
Store 1's 74 s for `events_by_type_store` is a slow single run (step 3 measured 16.9 s for the same query).

## Not kept

| Tried | Result | Why not |
|---|---|---|
| orders (store_id, status, created_at) | 23 ms to 0.9 ms for a common status, no change for a rare one | The index above already made it fast. It would also be rewritten at every status change |
| customers (store_id, last_name) | 3 ms to 0.6 ms | Already fast |
| events (product_id, event_type), 961 MB | 0.3 s from memory but **48 s from disk** for a popular product | 85,000 separate reads of the table, worse than a full scan. Replaced by the wider one that needs no table reads |

## What the indexes cost

The seven add 6.8 GB, of which 6.1 GB are on `events`, a 4.2 GB table.

| Rows inserted per second (middle of runs 3 to 5) | Before | After |
|---|--:|--:|
| `orders`, adding `uq_orders_number` | 38,649 | 23,002 |
| `orders`, adding `idx_orders_store_created_total` | 33,301 | 29,554 |
| `payments`, adding `idx_payments_status_created` | 41,767 | 75,953 (within the noise) |
| `events`, adding `idx_events_session` | 156,237 | 5,934 |
| `events`, adding `idx_events_store_time_type` | 2,547 | 905 |
| `events`, adding the product index on top | 498 | 261 |

- `orders` and `payments` barely notice. `events` is about 300 times slower or more, because its
  indexes no longer fit in the 3 GB of memory and each new row lands on a random page of each.
- The test is deliberately harsh: 20,000 random sessions, stores and products in one go. In the workload an
  insert took 13.6 ms on average. The dataset itself grows by less than one event per second.
- The spread between runs is wide, so read these as sizes, not as exact figures.
- Partitioning (step 7) should help: a new row then only touches the current month's small indexes. It is measured there.

## Something to know

When a table gets an index that starts with the same column as a foreign key's automatic index, MySQL drops the
automatic one. Our new index was still `INVISIBLE` then, so for a while queries by store had no index to use and read
all 6M orders. On a live system, create such an index `VISIBLE`.
