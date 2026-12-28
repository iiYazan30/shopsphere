# Step 5: migrations, missing tables, limited accounts

28 December 2026, MySQL 8.4.13, Flyway 13.15.

| File | Shows | Command |
|---|---|---|
| `test-migrations.txt` | All migrations run on an empty database and give exactly the schema of `shopdb_full`; 17 checks of what each account can and cannot do | `bash db/test-migrations.sh` |
| `migrate.txt` | The same migrations on the full dataset, with times | `bash db/migrate.sh` |

**What was added.** `users` (one account per person, with a role), `customers.user_id`, `stores.status`, checks that
stock and price cannot be negative, `audit_log` filled by triggers, and `order_items.store_id`.

**How long it took on the full data.** V2 to V7 took 30 seconds together, almost all of it V3 (it copies `customers`
to add the foreign key). `order_items.store_id` was done as expand, backfill, contract: adding the column took 0.1 s,
filling 14,395,922 rows in batches of 20,000 took 415 s, and making it required took 171 s with
`LOCK=NONE`, so reads and writes can continue. After the backfill no row was empty and none differed from its order's store.

**Application account.** `DROP TABLE`, `ALTER TABLE`, `DELETE`, `CREATE USER` and changing the audit log are all
refused by MySQL itself. See the last part of `test-migrations.txt`.
