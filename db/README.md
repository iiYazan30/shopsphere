# Loading the full dataset

`MSYS_NO_PATHCONV=1` keeps Git Bash from rewriting the paths. Put it before single commands, never `export` it.
`--scale 0.05` gives a small dataset.

```sh
MSYS_NO_PATHCONV=1 docker compose run --rm tools python generate.py --scale 1 --out /data/full   # 6.5 GB of CSV
MSYS_NO_PATHCONV=1 docker compose exec mysql bash /db/load/load.sh                              # creates and fills shopdb_full
bash db/migrate.sh                                                                              # adds our tables, columns, accounts
MSYS_NO_PATHCONV=1 docker compose exec mysql bash /db/verify.sh                                 # counts, dates, sizes
rm -r data/full                                                                                 # the CSVs are no longer needed
```

- The generator uses seed 42 and pinned package versions, so everyone gets the same rows.
- The kit's data ends on 2026-09-13. `db/load/*.sql` moves every date forward 105 days, so it
  ends on 2026-12-27. 105 days is exactly 15 weeks, which keeps the weekly pattern on the
  same weekdays. Refunds and `updated_at` run about a week past that, as in the original.
- `load.sh` refuses to touch existing tables unless you pass `--replace`, which drops the whole
  database. Run `db/migrate.sh` after every load.
- For a faster load, first run `SET GLOBAL innodb_flush_log_at_trx_commit = 2` as root, and set it back to 1 after.
  With 2, a power cut can lose the last second of orders.

# Changing the schema

Nobody runs `ALTER TABLE` by hand. Add the next `db/migration/V<number>__what_it_does.sql`, then:

```sh
bash db/test-migrations.sh    # builds everything from nothing in shopdb_test, checks the limits, drops it
bash db/migrate.sh            # applies what shopdb_full does not have yet
bash db/erd.sh > docs/erd.md  # redraws the diagram
```

An applied file is never edited: Flyway compares checksums and refuses to continue. V1 is the course's
schema. `shopdb_full` was loaded before migrations existed, so V1 is recorded there as the baseline.

| Account | Used by | May do |
|---|---|---|
| `app` | the backend | read, insert, update rows. `DELETE` only in `search_changes`, no structure changes, cannot write the audit log |
| `shop_migrator` | `db/migrate.sh` only | everything inside this database |
| `shop_report` | reports | read, without customer names, emails, phones or the `users` table |

Passwords are in `.env`. To change one, edit it, run `docker compose up -d --wait`, then `bash db/migrate.sh`.

`audit_log` is filled by triggers. At the start of every transaction the backend must run
`SET @app_user_id = ?, @app_role = ?`, because pooled connections keep the previous user's values.

`events` has one partition per month. Before a new month without a partition starts (they exist until June 2027), run
`MSYS_NO_PATHCONV=1 docker compose exec mysql bash /db/partitions/add-month.sh`. Always give a date range when querying `events`.
