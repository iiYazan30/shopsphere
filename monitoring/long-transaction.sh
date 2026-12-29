#!/usr/bin/env bash
# Hold a consistent snapshot long enough to fire the alert, then end our own session.
set -euo pipefail
export MSYS_NO_PATHCONV=1

lock="shopsphere-replay-$(node -e 'console.log(crypto.randomUUID())')"
client=''
root_sql() {
  printf '%s\n' "$1" | timeout 5s docker compose exec -T mysql sh -c \
    'export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"; exec mysql -uroot -NB'
}
stop_transaction() {
  local owner
  owner=$(root_sql "SELECT IS_USED_LOCK('$lock');") || return
  if [[ "$owner" =~ ^[0-9]+$ ]]; then
    root_sql "KILL CONNECTION $owner;"
  fi
}
cleanup() {
  local result=$?
  trap - EXIT
  if [[ -n "$client" ]]; then
    stop_transaction >/dev/null 2>&1 || true
    kill "$client" 2>/dev/null || true
    wait "$client" 2>/dev/null || true
  fi
  if ((result != 0)); then echo "FAIL | long transaction replay did not finish." >&2; fi
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

collector=$(timeout 10s docker compose --profile monitoring ps --status running -q collector </dev/null)
if [[ -z "$collector" || "$(timeout 5s docker inspect -f '{{.State.Health.Status}}' "$collector" </dev/null)" != healthy ]]; then
  echo "Start the monitoring collector first." >&2
  exit 1
fi
timeout 65s node monitoring/admin.mjs replay-check

started=$(date +%s)
timeout 160s docker compose exec -T mysql sh -c \
  'export MYSQL_PWD="$APP_DB_PASSWORD"; exec mysql -h127.0.0.1 -uapp -NB shopdb_full' >/dev/null 2>&1 <<SQL &
SELECT GET_LOCK('$lock', 0);
SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ;
START TRANSACTION WITH CONSISTENT SNAPSHOT, READ WRITE;
SELECT id FROM products ORDER BY id LIMIT 1;
SELECT SLEEP(150);
ROLLBACK;
SQL
client=$!

deadline=$((SECONDS + 12))
thread=NULL
while (( SECONDS < deadline )); do
  thread=$(root_sql "SELECT trx_mysql_thread_id FROM information_schema.innodb_trx WHERE trx_mysql_thread_id = IS_USED_LOCK('$lock');")
  if [[ "$thread" =~ ^[0-9]+$ ]]; then break; fi
  sleep 1
done
if [[ ! "$thread" =~ ^[0-9]+$ ]]; then
  echo "Could not open the experiment transaction." >&2
  exit 1
fi
echo "+0 s open | app thread $thread"
timeout 95s node monitoring/admin.mjs wait-alert fired "$started" "$thread"
ended=$(date +%s)
stop_transaction
echo "+$((ended - started)) s kill | app thread $thread"
timeout 65s node monitoring/admin.mjs wait-alert recovered "$ended" "$thread" "$started"
echo "PASS | the long transaction fired and recovered."
