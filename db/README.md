# Loading the full dataset

```sh
docker compose run --rm tools python generate.py --scale 1 --out /data/full   # 6.5 GB of CSV
docker compose exec mysql bash /db/load/load.sh                              # creates and fills shopdb_full
docker compose exec mysql bash /db/verify.sh                                 # counts, dates, sizes
rm -r data/full                                                              # the CSVs are no longer needed
```

- The generator uses seed 42 and pinned package versions, so everyone gets the same rows.
- The kit's data ends on 2026-09-13. `db/load/*.sql` moves every date forward 105 days, so it
  ends on 2026-12-27. 105 days is exactly 15 weeks, which keeps the weekly pattern on the
  same weekdays. Refunds and `updated_at` can fall up to 20 days later, as in the original.
- `load.sh` refuses to touch existing tables unless you pass `--replace`, which drops them.
- `innodb_flush_log_at_trx_commit` is 2 in `compose.yaml` for the load. It goes back to 1
  before the checkout is built.
