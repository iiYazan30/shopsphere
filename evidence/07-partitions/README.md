# Step 7: `events` in monthly partitions

29 December 2026, same machine and settings as [`06-indexes`](../06-indexes/README.md).

**Result: a store's last-7-days report opens one partition out of 32, and inserting into `events` is about 50 times
faster than with the same indexes on one big table. The price: a question without a date opens all 32.**

| File | What it is | Command |
|---|---|---|
| `explain.txt` | Which partitions six different questions open | `docker compose exec -T mysql bash -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD mysql -uroot -t shopdb_full < /db/partitions/explain.sql'` |
| `reads.tsv`, `inserts.tsv` | Times before, after V18, after V19 (`compacted`), and inserts once more after the workload (`settled`) | `db/indexes/measure.sh`, stores 1 and 100 |
| `workload/` | The workload of step 3, unchanged | `bash db/baseline/measure.sh evidence/07-partitions/workload` |
| `workload-dated/` | The same with one corrected query (below) | `DATED=1 bash db/baseline/measure.sh evidence/07-partitions/workload-dated` |

## Why the date is the key

`events` only grows, its reports ask about recent days, and old months are what one day gets deleted. `store_id`
would spread it badly (store 1 has 12% of the orders) and would not help with deleting. MySQL wants the
partitioning column in every unique key, so the primary key is now (`id`, `occurred_at`).

## Which partitions are opened

| Question | Partitions |
|---|---|
| Last 7 days of one store, with an upper limit | 1 (`p2026_12`) |
| The same without an upper limit | 1 with data, plus the 7 empty future ones |
| Last 7 days of the whole platform | 1 |
| One session, no date | all 32 |
| One session and its day | 1 |
| One event by `id` alone | all 32 |

## Times

Last of three runs, store 1 / store 100.

| | One table | Partitioned (V18 and V19) |
|---|--:|--:|
| `events_by_type_store` | 49 / 0.8 ms | 51 / 2.2 ms |
| `events_for_session` (all partitions) | 0.6 ms | 1.3 ms |
| `product_view_funnel` (all partitions) | 264 ms | 152 ms |
| `abandoned_checkouts`, as the course wrote it | 129 / 3.3 ms | **948 / 32 ms, and 18.9 s the first time** |
| `abandoned_checkouts` with a date in both halves | not measured | 137 / 4.7 ms |
| Rows inserted per second into `events` | 265 | 59,345 after V18, 13,725 after V19 |

- Reads that already had a good index did not get faster. The index had done that work.
- Inserts did, because a new row now only touches the current month's part of each index, which fits in memory. V19 gave part of that back: its full pages must be split when new rows arrive, and in
  exchange the indexes are 3.7 GB smaller. Runs vary a lot (5,808 to 28,770 after V19), so read these as sizes.

## The query that got worse, and the fix

`abandoned_checkouts` looks up every checkout's session again to see if an order followed. That second lookup has
no date, so each one searched all 32 partitions: the workload fell from 576 to 434 statements per second.
An order always comes after its own checkout, so the same date limit can be added to the second lookup. The answer
is the same (600 for store 1, both ways) and the workload runs at **599 per second**.

**Rule for our code: every query on `events` gives a date range.**

## What it cost

- V18 took 34 minutes and blocked writes to `events` meanwhile. On a live system this would be done
  by filling a new table in the background and swapping names.
- It copied row by row, which left two indexes at 9.2 GB. V19 built them again in 7.7 minutes: 5.5 GB.
- Someone has to add a month before it starts: `docker compose exec mysql bash /db/partitions/add-month.sh`.
  Months exist until June 2027, and `p_future` catches anything later.
