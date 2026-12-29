#!/usr/bin/env bash
# Backups of the running server, without stopping the shop. Run from the repo root:
#   bash backup/backup.sh full     every page, compressed (weekly). Two sets are kept; the oldest goes once the new one passed its check.
#   bash backup/backup.sh daily    only the pages that changed since the backup before it
#   bash backup/backup.sh list
#   bash backup/backup.sh status   the schedule: last and next backup, and the last problems. Exit 1 when one is overdue
# The backup-scheduler service starts full and daily by itself. The binlog-archive service copies the binary log all the time.
set -euo pipefail
export MSYS_NO_PATHCONV=1
if [ "${1:-}" = status ]; then
  # Inside the running scheduler, because it may have been started with another schedule.
  [ -z "$(docker compose ps -q --status running backup-scheduler)" ] \
    || exec docker compose exec -T backup-scheduler bash /backup/schedule.sh status </dev/null
  echo "The scheduler is NOT running. Start it: docker compose up -d backup-scheduler"
  exec docker compose run --rm -T --no-deps backup-scheduler /backup/schedule.sh status </dev/null
fi
exec docker compose run --rm -T backup /backup/take.sh "${1:?full, daily, list or status}" </dev/null
