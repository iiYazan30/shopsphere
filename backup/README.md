# Backup and restore

| What | How often | How |
|---|---|---|
| Full copy of every page, compressed | Weekly | `bash backup/backup.sh full` |
| Only the pages that changed since the backup before it | Daily | `bash backup/backup.sh daily` |
| Binary log: every change, as it happens | Always | the `binlog-archive` service |

The shop keeps running during all three (Percona XtraBackup 8.4). `bash backup/backup.sh list` shows what there is.
Nothing starts the weekly and daily commands by itself yet.

## Restore

```sh
bash backup/restore.sh        # onto the second server, mysql2, on port 3308
bash backup/compare.sh        # same transactions, and CHECKSUM TABLE of every table (stop the backend first)
```

`restore.sh` **empties the second server**, also when it is a [replica](../replication/README.md), and rebuilds it: full copy, daily copies in order, then the archived binary
log. It never writes to the first server.

## Undo one mistake while the shop stays open

For a statement that ruined a column, such as every price set to zero:

```sh
docker compose exec -T binlog-archive bash /backup/archive.sh find    # which transaction was it?
bash backup/restore.sh --until UUID:NUMBER                            # second server: the moment before it
bash backup/repair-prices.sh UUID:NUMBER                              # copy the prices back, only where they are still zero
```

(In Git Bash, put `MSYS_NO_PATHCONV=1` before the first command.) `bash backup/pitr-demo.sh` plays the whole accident
on the live database: [results](../evidence/18-pitr/README.md).

- **Take no backup between the mistake and the repair.** `--until` starts from the newest backup, so that one must be
  older than the mistake. The script refuses otherwise, before it empties anything.
- **Do not use `--skip` for this kind of mistake.** The binary log keeps whole rows: an order placed after the mistake
  wrote the product back with its new stock *and* the price zero, and `--skip` replays that. It only suits a mistake
  whose rows nobody touched afterwards, and it has never been run.
- `find` looks for prices set to zero. Another kind of mistake needs another search in the binary log.

## Good to know

- Sets and archive are in the Docker volume `backups`, the second server's data in `restore-data`. All of it is inside
  the same Docker disk as the first server, so this protects against mistakes, not against losing the disk. A real shop
  keeps the backups on another machine.
- `archive.sh check` (run like `find` above) says whether every binary log since the newest backup is in the archive.
- One set is kept. The older one is removed only after the new one is complete.
- The archive starts at the first binary log with transaction ids (GTID). Older files cannot be archived.
- Stop the second server with `docker compose --profile second stop mysql2`. Its data stays.
