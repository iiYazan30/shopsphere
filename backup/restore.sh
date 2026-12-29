#!/usr/bin/env bash
# Rebuilds the shop on the second server (mysql2, port 3308) from a backup set and the archived binary log.
# The first server is only read, never written. Run from the repo root:
#   bash backup/restore.sh                        everything the archive has
#   bash backup/restore.sh --skip UUID:NUMBER     everything except that one transaction (a mistake)
#   bash backup/restore.sh --until UUID:NUMBER    everything before that transaction
# The newest backup is used, or with a transaction the newest one that does not contain it yet. The scheduler waits meanwhile.
set -euo pipefail
export MSYS_NO_PATHCONV=1
export ROOT_PWD=$(grep ^MYSQL_ROOT_PASSWORD= .env | cut -d= -f2 | tr -d '\r')
start=$SECONDS
case "${1:-}" in ""|--skip|--until) ;; *) echo "unknown option $1" >&2; exit 2 ;; esac
# A transaction that cannot be found must stop us now, before the second server is emptied.
[ $# = 0 ] || docker compose run --rm -T backup /backup/archive.sh locate "${2:?UUID:NUMBER}" </dev/null >/dev/null
docker compose run --rm -T backup /backup/take.sh hold </dev/null
trap 'docker compose run --rm -T backup /backup/take.sh release </dev/null' EXIT
docker compose --profile second rm -sf mysql2 </dev/null >/dev/null 2>&1
docker compose run --rm -T backup /backup/unpack.sh ${2:+"$2"} </dev/null
echo "files ready after $((SECONDS - start)) s"
docker compose up -d --wait mysql2 </dev/null >/dev/null 2>&1
docker compose run --rm -T -e ROOT_PWD backup /backup/replay.sh "$@" </dev/null
echo "restored in $((SECONDS - start)) s"
