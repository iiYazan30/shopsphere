#!/usr/bin/env bash
# Backups of the running server, without stopping the shop. Run from the repo root:
#   bash backup/backup.sh full     every page, compressed (weekly). Replaces the older set once it is complete.
#   bash backup/backup.sh daily    only the pages that changed since the backup before it
#   bash backup/backup.sh list
# The binary log is copied all the time by the binlog-archive service.
set -euo pipefail
MSYS_NO_PATHCONV=1 exec docker compose run --rm -T backup /backup/take.sh "${1:?full, daily or list}" </dev/null
