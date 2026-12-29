#!/usr/bin/env bash
# Is the second server replicating? Fails unless both threads run without an error. Run from the repo root:
#   bash replication/status.sh              the state now
#   bash replication/status.sh --wait 60    first wait, at most 60 s, until it has everything the first server has now
set -euo pipefail
export MSYS_NO_PATHCONV=1
on() { docker compose exec -T "$1" sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N -r -e "$1"' _ "$2" </dev/null | tr -d '\r'; }
if [ "${1:-}" = --wait ]; then
  target=$(on mysql "SELECT REPLACE(@@gtid_executed, '\n', '')")
  [ -n "$target" ] || { echo "FAIL  the first server gave no transactions" >&2; exit 1; }
  began=$SECONDS
  # 0 = has them all, 1 = time is up. Stops with an error when the applier is not running.
  [ "$(on mysql2 "SELECT WAIT_FOR_EXECUTED_GTID_SET('$target', ${2:?seconds})")" = 0 ] \
    || { echo "FAIL  not caught up after $2 s" >&2; on mysql2 "SHOW REPLICA STATUS\G" | grep -E "Running|Error:|Seconds" >&2; exit 1; }
  echo "caught up with $target after $((SECONDS - began)) s"
fi
state=$(on mysql2 "SELECT CONCAT_WS('|',
    COALESCE((SELECT service_state FROM performance_schema.replication_connection_status), 'not set up'),
    COALESCE((SELECT service_state FROM performance_schema.replication_applier_status), 'not set up'),
    COALESCE((SELECT last_error_number FROM performance_schema.replication_connection_status), '-'),
    (SELECT COALESCE(MAX(last_error_number), 0) FROM performance_schema.replication_applier_status_by_worker),
    (SELECT COALESCE(MAX(last_error_number), 0) FROM performance_schema.replication_applier_status_by_coordinator),
    @@super_read_only)")
echo "receiver|applier|receiver error|worker error|coordinator error|super_read_only"
echo "$state"
[ "$state" = "ON|ON|0|0|0|1" ] || { echo "FAIL  not a healthy read-only replica" >&2; exit 1; }
