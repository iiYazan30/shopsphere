#!/usr/bin/env bash
# The scheduler at work on the live database: a full and a daily backup that start by themselves, a run missed while the
# scheduler was off, one missed while it was frozen (as when the PC sleeps), and a run that fails. The real schedule is
# put back at the end, also when the demo stops half way. Run from the repo root, about 12 minutes:
#   bash backup/schedule-demo.sh [--no-full]      --no-full leaves out the full backup (6 GB)
set -euo pipefail
export MSYS_NO_PATHCONV=1
say() { echo; echo "== $*"; }
die() { echo "FAIL  $*" >&2; exit 1; }
[ "$(date +%H%M)" -lt 2340 ] || die "too close to midnight: the test times would fall on another day"
in_minutes() { date -d "+$1 minutes" "+${2:-}%H:%M"; }
log() { docker compose logs --no-log-prefix --since "$since" backup-scheduler </dev/null 2>/dev/null; }
# Starts the scheduler with a test schedule given as NAME=value; the real one comes back with no arguments.
schedule() {
  since=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  env "$@" docker compose up -d --no-deps backup-scheduler </dev/null >/dev/null 2>&1
}
wait_for() { # text in the log, seconds
  local end=$((SECONDS + $2))
  until log | grep -qE "$1"; do
    [ $SECONDS -lt $end ] || { log; die "no '$1' in the log after $2 s"; }
    sleep 3
  done
}
newest() { docker compose exec -T backup-scheduler bash /backup/take.sh last </dev/null; }
trap 'docker compose unpause backup-scheduler >/dev/null 2>&1 || true
  docker compose up -d --no-deps backup-scheduler </dev/null >/dev/null 2>&1; echo; echo "the real schedule is back"' EXIT
# A Friday that is never due today, for the parts that are only about the daily backup.
quiet_full="BACKUP_FULL_AT=$(LC_ALL=C date -d yesterday +%a) 00:00"

if [ "${1:-}" != --no-full ]; then
  say "1. Full at $(in_minutes 2), daily at $(in_minutes 6): nobody types a backup command"
  schedule BACKUP_FULL_AT="$(LC_ALL=C in_minutes 2 '%a ')" BACKUP_DAILY_AT="$(in_minutes 6)"
  wait_for "DONE +full" 900
  wait_for "DONE +daily" 900
  log
fi

at=$(in_minutes 2)
say "2. The scheduler is off at $at, when a daily backup should start, and comes back later"
schedule "$quiet_full" BACKUP_DAILY_AT="$at" BACKUP_LATE_AFTER=30
docker compose stop backup-scheduler </dev/null >/dev/null 2>&1
sleep $(($(date -d "$at" +%s) - $(date +%s) + 45))
schedule "$quiet_full" BACKUP_DAILY_AT="$at" BACKUP_LATE_AFTER=30
wait_for "DONE +daily" 300
log
log | grep -q "MISSED" || die "the missed run was not reported"

at=$(in_minutes 2)
say "3. Every process of the scheduler is frozen at $at, as when the PC sleeps, and goes on later"
schedule "$quiet_full" BACKUP_DAILY_AT="$at" BACKUP_LATE_AFTER=30
wait_for SCHEDULE 60
docker compose pause backup-scheduler </dev/null >/dev/null 2>&1
sleep $(($(date -d "$at" +%s) - $(date +%s) + 45))
docker compose unpause backup-scheduler </dev/null >/dev/null 2>&1
wait_for "DONE +daily" 300
log
log | grep -q "MISSED" || die "the missed run was not reported"

at=$(in_minutes 2)
say "4. Failures at $at: the backup may take only 1 second, is tried twice, then the scheduler gives up until the next day"
before=$(newest)
schedule "$quiet_full" BACKUP_DAILY_AT="$at" BACKUP_DAILY_LIMIT=1 BACKUP_RETRY_AFTER=5 BACKUP_TRIES=2
wait_for "GAVE UP" 300
log
at=$(in_minutes 2)
say "5. The disk is too full at $at: 900 GB must stay free, which this PC does not have"
schedule "$quiet_full" BACKUP_DAILY_AT="$at" BACKUP_RESERVE_GB=900
wait_for "FAILED" 300
log
[ "$(newest)" = "$before" ] || die "a failed run changed the backups"
echo "the good backups are the same as before the failures"
echo
bash backup/backup.sh status || echo "status: exit $? (a backup is overdue)"
