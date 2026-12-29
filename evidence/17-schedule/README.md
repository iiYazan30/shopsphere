# Step 17, schedule: the backups start by themselves

29 December 2026. A service in Docker Compose, `backup-scheduler`, starts a full backup every Friday at 21:00 and a daily one
every day at 21:00. The binary log is archived all the time by `binlog-archive`, as before. How it behaves and how to use it:
[backup/README.md](../../backup/README.md).

| Shown | Result | Output |
|---|---|---|
| Full and daily start with nobody typing a backup command (test times 19:59 and 20:03) | Started 15 and 18 s after their time. Full 122 s, 6,095 MB; daily 26 s, 2 MB | [demo.txt](demo.txt), part 1 |
| **The first run on the real schedule, 21:00** | Started by itself at 21:00:12, done in 25 s, 2 MB | [real-schedule.txt](real-schedule.txt) |
| Scheduler off at the time of a daily backup | `MISSED`, then caught up | [demo-no-full.txt](demo-no-full.txt), part 2 |
| Scheduler frozen at that time, which stands in for a sleeping PC | `MISSED`, then caught up | part 3 |
| Backup over its time limit | `FAILED` twice, then `GAVE UP` with the next time; the good backups unchanged | part 4 |
| Too little free disk | `FAILED` with the numbers; nothing started or deleted | part 5 |
| **The scheduler's set restored on the second server** | 390 s. The same transactions, and `CHECKSUM TABLE` equal for all 13 tables | [restore.txt](restore.txt) |
| A transaction that the newest set already contains | The older set was used, and stopped exactly before it, in 591 s | [restore.txt](restore.txt) |
| An empty server without the backup account | Both services wait with a clear line and go on when it exists, without a restart | [empty-server.txt](empty-server.txt) |
| Tests with a fake clock and a fake XtraBackup | All pass | [tests.txt](tests.txt) |

Repeat it: `bash backup/schedule-demo.sh` (about 15 minutes; `--no-full` leaves out the 6 GB), `bash backup/restore.sh`, then
`bash backup/compare.sh`. At any time: `bash backup/backup.sh status`.

## What the schedule means for RPO and RTO

- **RPO comes from the binary log, not from the schedule.** Its archive was at most 271 ms behind in [step 18](../18-pitr/README.md).
- **The schedule limits the RTO:** a daily backup means at most about a day of binary log to replay, plus whatever time the PC was off.
  Restores on this PC took from 298 to 591 s, most of it unpacking the full backup.

## What went wrong on the way

- **A first version would have stopped at every run that was on time:** a bare `return` after a false condition, under `set -e`.
  A test added in the review found it before the first live run.
- **With one set, a scheduled backup would have destroyed the way back from a mistake** made shortly before it. So two sets are kept
  now, and the restore picks the newest one from before the mistake.
- **The two restores made Docker's disk file 10 GB bigger**, and it does not shrink: free space on the PC went from 16.5 to 6.5 GB. The first rule
  asked for room for a full backup even before a 2 MB daily one, and would have refused that evening's run. Now a daily asks for
  twice the size of the one before it, at least 500 MB, plus 5 GB, and any backup is stopped when less than 2 GB is left. Parts 2 to 5 were
  repeated after this change. The full backup of part 1 and the restores ran before it.
- In `empty-server.txt` the backup itself fails, because the test gave the account fewer rights than `db/accounts.sh` does.

## Limits

- **A full backup needs about 12.5 GB free on C:.** Free space moved between 6.5 and 24 GB that evening, partly for reasons outside this
  project. When there is too little, the run is refused and says so.
- While the PC or Docker is off, nothing runs and nothing can warn. The `MISSED` line comes when they are back.
- Nobody gets a message: the lines are in the log and in `status`.
- A real sleep of the PC was not tried, only a frozen container.
- Free space inside Docker's disk file is not counted, so a run can be refused although it would have fitted.
- The backups are on the same disk as the database: they protect against mistakes, not against losing the PC.

Codex wrote the scheduler and its test from [this prompt](../../backup/codex-prompt.md). Claude reviewed them, and changed how missed runs are
reported: a full backup that catches up would have hidden the daily runs missed with it. Claude wrote the changes to the backup and
restore scripts.
