# Step 3: the ten slowest queries before any index

Measured on 28 December 2026, MySQL 8.4.13 in Docker, 3 GB buffer pool, `shopdb_full` with only the kit's
primary, unique and foreign-key indexes.

```sh
bash db/baseline/measure.sh evidence/03-before                                             # workload.txt, top10.*
docker compose exec -T mysql bash /db/baseline/explain.sh > evidence/03-before/explain.txt # plans
```

**Result: 1,442 statements in 320 seconds, about 5 per second.** Four queries on `events` take 64% of all read
time, and 78 of their 79 runs were stopped by the workload's 20-second limit.

"In the workload" is the average with 8 threads running. "Alone" is one `EXPLAIN ANALYZE` with no limit, on
store 1 (12% of all orders) and on store 100 (11,530 orders). The order is by total time.

| # | Query | Runs | Total s | In the workload | Alone, store 1 | Alone, store 100 | Rows examined per run | Why it is slow |
|--:|---|--:|--:|--:|--:|--:|--:|---|
| 1 | `events_for_session` | 44 | 879.9 | stopped at 20 s (43 of 44) | 17.9 s | same | 44M (25M before the stop) | No index on `session_id`: reads all of `events` to return 5 rows |
| 2 | `order_by_number` | 72 | 357.8 | 4,970 ms | 3,912 ms | same | 6.0M | No index on `order_number`: reads all of `orders` for one row |
| 3 | `events_by_type_store` | 15 | 300.0 | stopped at 20 s (all) | 16.9 s | 16.0 s | 44M (27M before the stop) | No index on store and date. A small store waits as long as the biggest |
| 4 | `product_view_funnel` | 15 | 300.0 | stopped at 20 s (all) | 16.8 s | same | 44M (25M before the stop) | No index on `product_id` |
| 5 | `recent_orders_store` | 105 | 114.0 | 1,086 ms | 1,337 ms | 31 ms | 146K | The store index is used, but it does not hold the date: reads all 719,310 orders of store 1 and sorts them to show 20 |
| 6 | `refunds_report` | 16 | 104.7 | 6,543 ms | 2,507 ms | same | 6.0M | No index on `status` or date in `payments`: reads every payment to keep 26,892 |
| 7 | `abandoned_checkouts` | 5 | 100.0 | stopped at 20 s (all) | 268 s | 341 s | 88M (23M before the stop) | Reads `events` twice and builds a temporary table of 6M sessions |
| 8 | `store_orders_by_status` | 63 | 83.5 | 1,326 ms | 1,007 ms | 26 ms | 171K | Finds the store's orders, then checks status and date one row at a time |
| 9 | `store_dashboard_kpis` | 67 | 81.3 | 1,213 ms | 982 ms | 25 ms | 155K | Reads all orders of the store for a 30-day total (37,664 of 719,310 rows) |
| 10 | `top_products_store` | 27 | 55.3 | 2,047 ms | 1,489 ms | 39 ms | 186K | Same as 9, then joins items and products |

"Same" means the query does not take a store.

Three causes cover all ten: `events` has no index except its primary key, `order_number` and the `payments`
filters have none, and the index on `orders.store_id` stops at the store when the queries also need the date.

## Reading these numbers

- For the stopped queries the real cost is higher than the total shows, because each run is cut at 20 seconds.
- Each `EXPLAIN ANALYZE` ran once, after the workload, so part of the data was already in memory. Compare
  "before" with "after" using the same column, not across columns.
- The kit's `refunds_report` reads `payments.store_id`, a column that does not exist, so as delivered it always
  fails with error 1054. `tools/patch_workload.py` joins `orders` instead. It also moves the workload's
  "today" to 2026-12-27, to match the shifted data.
- `measure.sh` deletes the events that the workload inserted, so the dataset is the same for every run.
