#!/usr/bin/env bash
# Loads data/full/*.csv into shopdb_full with every date moved forward 105 days (15 weeks,
# so weekdays stay the same). Runs INSIDE the mysql container:
#
#   docker compose exec mysql bash /db/load/load.sh
#
# It creates the kit's tables, so it refuses to run when they already exist.
# Add --replace to drop and reload them.
set -euo pipefail
DB=shopdb_full
CSV=/data/full
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
run() { mysql -uroot --local-infile=1 "$@"; }

[ -f "$CSV/MANIFEST.json" ] || { echo "No finished dataset in $CSV. Generate it first (see db/README.md)." >&2; exit 1; }
existing=$(run -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$DB'")
if [ "$existing" != 0 ] && [ "${1:-}" != "--replace" ]; then
  echo "$DB already has $existing tables. Use --replace to DROP and reload them." >&2
  exit 1
fi

echo "== schema"
sed -E "s/shopdb([^_[:alnum:]]|\$)/$DB\\1/g" /kit/sql/schema.sql | run

start=$(date +%s)
load() { # file with LOAD DATA statements
  run "$DB" < "/db/load/$1.sql"
  echo "   $1 done at $(( $(date +%s) - start ))s"
}
echo "== small tables"
load dimensions
echo "== big tables, in parallel"
pids=()
for f in orders order_details events; do load "$f" & pids+=($!); done
for p in "${pids[@]}"; do wait "$p"; done

echo "== statistics"
run "$DB" -e "ANALYZE TABLE tenants, stores, products, customers, orders, order_items, payments, events"
echo "== loaded in $(( $(date +%s) - start ))s"
