#!/usr/bin/env bash
# Makes the second server (mysql2, port 3308) a live replica of the first. Safe to run again. Never empties anything.
# It continues from what mysql2 already holds, so after a restore it fetches only what is newer.
# Run from the repo root:   bash replication/setup.sh
set -euo pipefail
export MSYS_NO_PATHCONV=1
password=$(grep ^REPLICA_DB_PASSWORD= .env | cut -d= -f2 | tr -d '\r')
[[ "$password" =~ ^[A-Za-z0-9]{12,32}$ ]] || { echo "set REPLICA_DB_PASSWORD in .env: 12 to 32 letters and digits" >&2; exit 1; }
# Through standard input, so the password is in no command line.
on() { docker compose exec -T "$1" sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N -r' | tr -d '\r'; }
[ -z "$(docker compose --profile monitoring ps --status running -q kibana </dev/null)" ] \
  || { echo "Stop Kibana first: there is not enough memory for both." >&2; exit 1; }
docker compose --profile second up -d --no-deps --wait mysql2 </dev/null 2>&1 | grep -v "^ *Container" || true

# The only right this account has is to read the binary log, and only over TLS.
on mysql <<SQL
CREATE USER IF NOT EXISTS 'shop_replica'@'%' REQUIRE SSL;
ALTER USER 'shop_replica'@'%' IDENTIFIED BY '$password' REQUIRE SSL;
GRANT REPLICATION SLAVE ON *.* TO 'shop_replica'@'%';
SQL
on mysql2 <<<"STOP REPLICA;" 2>/dev/null

# Refuse a second server that is not simply an older state of the first. After "restore.sh --skip" there is a hole where
# the mistake was, and replication would fetch the mistake and run it last.
source_uuid=$(on mysql <<<"SELECT @@server_uuid")
has=$(on mysql2 <<<"SELECT REPLACE(@@gtid_executed, '\n', '')")
purged=$(on mysql <<<"SELECT REPLACE(@@gtid_purged, '\n', '')")
executed=$(on mysql <<<"SELECT REPLACE(@@gtid_executed, '\n', '')")
[[ -n "$source_uuid" && "$has" =~ ^$source_uuid:1(-[0-9]+)?$ ]] \
  || { echo "FAIL  mysql2 is not an unbroken older state of the first server: ${has:-nothing}. Run backup/restore.sh first." >&2; exit 1; }
[ "$(on mysql <<<"SELECT GTID_SUBSET('$has', '$executed')")" = 1 ] \
  || { echo "FAIL  mysql2 has transactions the first server never ran. Run backup/restore.sh first." >&2; exit 1; }
[ "$(on mysql <<<"SELECT GTID_SUBSET('$purged', '$has')")" = 1 ] \
  || { echo "FAIL  the first server has already deleted binary logs mysql2 needs. Run backup/restore.sh first." >&2; exit 1; }
echo "mysql2 starts from $has"
echo "the first server is at $executed"

on mysql2 <<SQL
CHANGE REPLICATION SOURCE TO SOURCE_HOST = 'mysql', SOURCE_PORT = 3306, SOURCE_USER = 'shop_replica',
  SOURCE_PASSWORD = '$password', SOURCE_SSL = 1, SOURCE_AUTO_POSITION = 1, SOURCE_CONNECT_RETRY = 5, SOURCE_RETRY_COUNT = 0;
START REPLICA;
SQL
bash replication/status.sh --wait 1200
