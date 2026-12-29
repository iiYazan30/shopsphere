# Backup and restore

| What | When, by itself | Service | By hand |
|---|---|---|---|
| Full copy of every page, compressed | Friday 21:00 | `backup-scheduler` | `bash backup/backup.sh full` |
| Only the pages that changed since the backup before it | Every day 21:00 (Friday's full counts) | `backup-scheduler` | `bash backup/backup.sh daily` |
| Binary log: every change, as it happens | Always | `binlog-archive` | |

The shop keeps running during all three (Percona XtraBackup 8.4).

## The schedule

Both services start with `docker compose up -d`. On a new computer, start them after the data is loaded and migrated:
without any full backup the scheduler takes the first one at once.

```sh
bash backup/backup.sh status                  # last and next backup, last problems. Exit 1: one is overdue
bash backup/backup.sh list                    # sets, sizes, free disk
docker compose logs backup-scheduler          # everything it did. A copy that survives is history.log in /backups/schedule
bash backup/schedule-demo.sh                  # it at work with test times, about 15 minutes
docker compose stop backup-scheduler          # no backups while you record or measure; start it again afterwards
```

| What happens | What it does |
|---|---|
| The PC sleeps, or is off, at 21:00 | As soon as it is back: a `MISSED` line with the time and the number of missed runs, then one backup that covers them |
| The PC goes off during a backup | `INTERRUPTED`, the half backup is thrown away, and it starts again |
| A backup fails, or passes its time limit (full 30 minutes, daily 15) | `FAILED` with the reason, again after 30 minutes, three tries, then `GAVE UP` until the next time |
| Too little is free on the PC: about 12.5 GB for a full one, 5.5 GB for a daily one | Refused as `FAILED`, with the numbers, and nothing is deleted. Free some space |
| Less than 2 GB is left while a backup runs | It is stopped as `FAILED`, and the half backup is thrown away |
| MySQL is off, or a restore or another backup is running | `WAITING`, and it starts when that is over |

Nothing can warn you while the PC or Docker is off: the lines come when it is back. Nobody is sent a message either, so
look at `status`.

**What is kept:** the two newest sets (one or two weeks) and the binary log since the older one. A new backup must
first pass its check: every file is read back against its checksum, and a daily one must begin exactly where the one before it
ends. Only then may the oldest set go.

Times and limits are settings of the service in [compose.yaml](../compose.yaml), such as `BACKUP_FULL_AT="Sat 14:00"`.
Tests without the database, under a minute: `bash backup/take.test.sh` and `bash backup/schedule.test.sh`.

## Restore

```sh
bash backup/restore.sh        # onto the second server, mysql2, on port 3308
bash backup/compare.sh        # same transactions, and CHECKSUM TABLE of every table (stop the backend first)
```

`restore.sh` **empties the second server**, also when it is a [replica](../replication/README.md), and rebuilds it: full copy, daily copies in order, then the archived binary
log. It never writes to the first server. The scheduler waits until it is done.

## Undo one mistake while the shop stays open

For a statement that ruined a column, such as every price set to zero:

```sh
docker compose exec -T binlog-archive bash /backup/archive.sh find    # which transaction was it?
bash backup/restore.sh --until UUID:NUMBER                            # second server: the moment before it
bash backup/repair-prices.sh UUID:NUMBER                              # copy the prices back, only where they are still zero
```

(In Git Bash, put `MSYS_NO_PATHCONV=1` before the first command.) `bash backup/pitr-demo.sh` plays the whole accident
on the live database: [results](../evidence/18-pitr/README.md).

- **A backup may run between the mistake and the repair.** `--until` takes the newest backup from before the mistake, also from
  the older set. If every backup already contains the mistake, the script refuses before it empties anything.
- **Do not use `--skip` for this kind of mistake.** The binary log keeps whole rows: an order placed after the mistake
  wrote the product back with its new stock *and* the price zero, and `--skip` replays that. It only suits a mistake
  whose rows nobody touched afterwards, and it has never been run.
- `find` looks for prices set to zero. Another kind of mistake needs another search in the binary log.

## Good to know

- Sets and archive are in the Docker volume `backups`, the second server's data in `restore-data`. All of it is inside
  the same Docker disk as the first server, so this protects against mistakes, not against losing the disk. A real shop
  keeps the backups on another machine.
- `archive.sh check` (run like `find` above) says whether every binary log since the newest backup is in the archive.
- The archive starts at the first binary log with transaction ids (GTID). Older files cannot be archived.
- Stop the second server with `docker compose --profile second stop mysql2`. Its data stays.
