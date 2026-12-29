#!/usr/bin/env bash
# The throwaway database shopdb_test. Run from the repo root:   bash db/test-db.sh create|drop
set -euo pipefail
export MSYS_NO_PATHCONV=1
in_mysql() { docker compose exec -T mysql bash "$@" </dev/null; }
root() { in_mysql -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -e "$1"' _ "$1"; }
case "${1:-}" in
create)
  # User ids start again at 1, so carts of the previous run must go too. Tests own Redis database 1.
  docker compose exec -T redis redis-cli -n 1 FLUSHDB </dev/null >/dev/null
  root "DROP DATABASE IF EXISTS shopdb_test; CREATE DATABASE shopdb_test DEFAULT CHARACTER SET utf8mb4 DEFAULT COLLATE utf8mb4_0900_ai_ci"
  in_mysql /db/accounts.sh create
  SHOP_DB=shopdb_test docker compose run --rm -T migrate migrate </dev/null 2>&1 | grep -E "Migrating|Successfully|ERROR"
  in_mysql /db/accounts.sh grant shopdb_full shopdb_test ;;
drop)
  root "DROP DATABASE IF EXISTS shopdb_test"
  in_mysql /db/accounts.sh grant shopdb_full ;;
*) echo "usage: test-db.sh create|drop" >&2; exit 2 ;;
esac
