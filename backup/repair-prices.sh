#!/usr/bin/env bash
# Brings prices back on the first server from the second one, after   restore.sh --until UUID:NUMBER.
# Only a price that is still zero is changed, so an edit made after the mistake stays (the shop accepts no price under
# 0.01, so nobody set zero on purpose). Orders, stock and everything else are not touched.
# Run from the repo root:   bash backup/repair-prices.sh UUID:NUMBER
#                           bash backup/repair-prices.sh --from-file FILE     lines of id and price, without a second server
set -euo pipefail
export MSYS_NO_PATHCONV=1
on() { docker compose exec -T "$1" sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N shopdb_full -e "$1"' _ "$2" </dev/null | tr -d '\r'; }
work=$(mktemp -d); trap 'rm -f "$work"/prices "$work"/sql "$work"/error; rmdir "$work"' EXIT

if [ "${1:?UUID:NUMBER of the mistake, or --from-file FILE}" = --from-file ]; then
  cp "${2:?file}" "$work/prices"
  [ -s "$work/prices" ] || { echo "FAIL  no prices in $2" >&2; exit 1; }
else
  before=${1%:*}:1-$((${1##*:} - 1))
  [ "$(on mysql2 "SELECT GTID_SUBSET('$before', @@gtid_executed) AND GTID_SUBSET(@@gtid_executed, '$before')")" = 1 ] \
    || { echo "FAIL  the second server is not at the moment before $1" >&2; exit 1; }
  [ "$(on mysql "SELECT GTID_SUBSET('$1', @@gtid_executed)")" = 1 ] || { echo "FAIL  the first server never ran $1" >&2; exit 1; }
  on mysql2 "SELECT id, price FROM products ORDER BY id" >"$work/prices"
  expected=$(on mysql2 "SELECT COUNT(*) FROM products")
  [ "${expected:-0}" -gt 0 ] && [ "$(wc -l <"$work/prices")" = "$expected" ] || { echo "FAIL  incomplete price list from the second server" >&2; exit 1; }
fi

{
  echo "CREATE TEMPORARY TABLE good_prices (id BIGINT UNSIGNED PRIMARY KEY, price DECIMAL(10,2) NOT NULL);"
  awk 'NR % 1000 == 1 { printf "%sINSERT INTO good_prices VALUES ", (NR > 1 ? ";\n" : ""); comma = "" } { printf "%s(%s,%s)", comma, $1, $2; comma = "," } END { print ";" }' "$work/prices"
  # One statement: no customer sees half of it. It takes the products in ascending id, like the checkout does.
  echo "SET @app_role = 'recovery';
        UPDATE good_prices g STRAIGHT_JOIN products p ON p.id = g.id SET p.price = g.price WHERE p.price = 0 AND g.price <> 0;
        SELECT CONCAT('prices brought back: ', ROW_COUNT());"
} >"$work/sql"
for attempt in 1 2 3 4 5; do
  if docker compose exec -T mysql sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N shopdb_full' <"$work/sql" 2>"$work/error"; then exit 0; fi
  cat "$work/error" >&2
  grep -qE 'ERROR (1213|1205) ' "$work/error" || exit 1   # deadlock or lock wait: nothing was changed, so try again
  sleep "$attempt"
done
exit 1
