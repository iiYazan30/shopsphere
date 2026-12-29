# Write the backup scheduler and its test

**Goal:** the weekly full and the daily backup start by themselves inside Docker Compose, and a run that was missed or
failed always leaves a clear line. This is the evidence for the backup schedule (T07), so a silent skip is the worst bug.

**Context:** read AGENTS.md, then backup/README.md and backup/take.sh. The scheduler is one bash script, process 1 of a
container (bash 5.1, GNU coreutils, flock, procps; no cron, no tzdata). The PC is a laptop: it sleeps or is off at any hour.
After a sleep the process simply continues and the wall clock has jumped. Claude is changing take.sh, archive.sh,
unpack.sh, replay.sh, restore.sh, backup.sh and compose.yaml in the same folder at the same time: do not touch them.

**Scope:** may create `backup/schedule.sh` and `backup/schedule.test.sh` only. Do not run Docker, commit or install anything.

**What take.sh offers** (path in `$TAKE`, default `/backup/take.sh`, always called as `bash "$TAKE" WORD`):

- `ready`: exit 0 when MySQL answers.
- `last`: prints two epoch seconds, `FULL ANY`: when the newest good full backup began, and when the newest good backup of
  either kind began. `0 0` when there is none. These come from the backups themselves, so a backup made by hand counts too.
- `full`, `daily`: takes one. Exit 0: done and checked, the last line of stdout is a summary. Exit 75: something else is
  busy (another backup or a restore). Exit 74: refused, too little disk space. Anything else: failed. Reasons are on stderr.

**Settings (environment):** `FULL_AT` (`Fri 21:00`, or `every:MINUTES`), `DAILY_AT` (`21:00`, or `every:MINUTES`), `FULL_LIMIT`
and `DAILY_LIMIT` (seconds, 1800 and 900), `LATE_AFTER` (seconds, 600), `RETRY_AFTER` (seconds, 1800), `TRIES` (3), `TICK`
(seconds, 20), `STATE` (`/backups/schedule`), `TZ` (a POSIX rule). A bad value stops the script at the start with a clear message.

**Behaviour:**

1. A slot is a moment at which a job should start. `due_slot SPEC NOW` prints the newest slot at or before NOW, as epoch
   seconds, and `next_slot SPEC NOW` the first one after it. `every:N` slots are multiples of N minutes since the epoch. Clock times
   are local time, right across a daylight saving change (never add 86400 to get to another day).
2. Every TICK: full is due when `last` FULL is before its newest slot, daily when ANY is before its newest slot. A full
   also satisfies the daily. Never both at once: full first. With no full backup at all, full is due at once, and daily never
   runs before one exists.
3. A run that starts more than LATE_AFTER after its slot is announced first, with a line that starts `MISSED`: which job, the slot
   it should have started at, how late it is, how many slots of that job passed without a backup, and that one run now covers them.
   Announce a given slot once, not again at each retry.
4. When a job is due but `ready` fails, say `WAITING` once, with the reason, and look again each tick. The same for exit 75.
   Neither counts as a try. Say it again at most once an hour while it lasts.
5. Runs go through `timeout -k 30 LIMIT`. `START`, then `DONE` with seconds and the summary, or `FAILED` with the reason:
   the time limit, too little disk space, or the exit code with the last lines of stderr. After a failure try again after
   RETRY_AFTER, at most TRIES times for one slot; then `GAVE UP` once, naming the next slot. A full that is waiting for a retry
   or gave up must not hold back a due daily.
6. While a job runs, `$STATE/running` holds its name and start. If the file is there when the scheduler starts, print
   `INTERRUPTED` (the computer or the container stopped during that run) and remove it. The slot is then still due by rule 2.
7. Every line goes to stdout and to `$STATE/history.log`, as `2026-12-29 21:00:03 +0200  DONE  full ...`. Keep the newest
   2,000 lines of that file. At the start print `SCHEDULE` with both settings, the last backups and the next slot of each.
8. SIGTERM ends the script within a second or two when idle. During a run it stops the job too, and leaves `running`
   in place so that rule 6 reports it.
9. `schedule.sh status` (a second process, read-only): newest full and newest backup with their age, next slot of each job, the
   run in progress if any, and the last 5 lines of the history that start `MISSED`, `FAILED`, `GAVE UP` or `INTERRUPTED`. Exit 1 when a
   slot older than LATE_AFTER has no backup, else 0. It must be right even when the scheduler itself is not running.

**Style:** short plain bash like the other files in backup/: `set -euo pipefail`, a header comment that says what it does, comments
only for a reason that the code cannot show. LF line endings. Never print an environment password.

**Done when:** `bash backup/schedule.test.sh` passes under Linux bash 5.1 in under 60 seconds. Sourcing schedule.sh must not start it.
Use a stub for TAKE and a temporary STATE. Cover: due and next slot for weekly, daily and `every:`, including both daylight saving
changes of `TZ='EET-2EEST,M3.4.4/50,M10.4.4/50'` in 2027; full before daily; full satisfies daily; no full yet; missed and caught up
with the right count; failure, retry, gave up, and the daily still running then; time limit; exit 74 and 75; MySQL not ready;
interrupted run; SIGTERM idle and during a run; status exit codes; bad settings. Print one line per check, and fail with a non-zero exit.
If you have no Linux bash, say so plainly: Claude runs the test in the container.

**Deliverable:** the two files and a short report: what you built, what you really ran, what is still open.
