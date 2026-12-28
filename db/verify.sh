#!/usr/bin/env bash
# Prints row counts, date ranges, the biggest stores, table sizes and indexes of shopdb_full.
# Runs inside the mysql container:  docker compose exec mysql bash /db/verify.sh
set -euo pipefail
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
mysql -uroot --table shopdb_full < /db/verify.sql
