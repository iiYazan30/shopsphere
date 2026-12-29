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

`restore.sh` **empties the second server** and rebuilds it: full copy, daily copies in order, then the archived binary
log. It never writes to the first server. `--skip UUID:NUMBER` leaves one transaction out, and `--until UUID:NUMBER`
stops before it. Both options are for step 18 and are not tried yet.

## Good to know

- Sets and archive are in the Docker volume `backups`, the second server's data in `restore-data`. All of it is inside
  the same Docker disk as the first server, so this protects against mistakes, not against losing the disk. A real shop
  keeps the backups on another machine.
- One set is kept. The older one is removed only after the new one is complete.
- The archive starts at the first binary log with transaction ids (GTID). Older files cannot be archived.
- Stop the second server with `docker compose --profile second stop mysql2`. Its data stays.
