# Replica

`mysql2` (port 3308) follows the first server: every committed transaction is fetched from the binary log and applied by
its transaction id (GTID). It is a live copy to read from or to take over by hand. The shop does not read from it yet.

```sh
bash replication/setup.sh              # make mysql2 a replica, or continue one. Needs REPLICA_DB_PASSWORD in .env
bash replication/status.sh             # both threads on, no errors, read-only? Add --wait 60 to wait until it caught up
bash replication/demo.sh               # the whole demonstration, with the lag chart in data/replication
docker compose --profile second stop mysql2                 # frees up to 2 GB of memory
docker compose --profile second up -d --no-deps --wait mysql2   # goes on where it stopped, by itself
```

Stop Kibana first (`docker compose --profile monitoring stop kibana collector`): there is no memory for both.

## One server, two jobs

`mysql2` is also where backups are restored, and it can only be one of the two at a time.

| From | To | How |
|---|---|---|
| Replica | Restore target | `bash backup/restore.sh`, with or without `--until`. **It empties mysql2**, and the replication settings go with it, so nothing newer flows in while you look for lost data |
| Restore target | Replica | `bash replication/setup.sh`, when you no longer need the old state. It fetches what is missing |

`setup.sh` refuses when that would be wrong, and then only a new `bash backup/restore.sh` helps:

- after `restore.sh --skip`: the skipped mistake would be fetched and run last;
- when `mysql2` has a transaction the first server never ran;
- when the first server has deleted binary logs that `mysql2` still needs. It keeps 7 days, so a replica may be off for
  less than a week.

**A replica is not a backup.** A wrong `UPDATE` reaches it within seconds. Undoing mistakes needs
[backup/](../backup/README.md).

## Good to know

- **Read-only:** `super_read_only` refuses writes from every account, root included. Root can still switch it off, as
  `backup/replay.sh` does during a restore.
- **The account** `shop_replica` may only read the binary log, and only over TLS. The certificate is MySQL's own, made at
  first start, and the replica does not check it. The binary log contains all data, so guard this password like root's.
- MySQL keeps that password readable in `mysql.slave_master_info` on `mysql2`, so that it can start again by itself. To
  change it, edit `.env` and run `setup.sh` again.
- Accounts and rights are replicated too, and so is `shopdb_test` while tests run.
