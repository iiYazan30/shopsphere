#!/usr/bin/env bash
# EXPLAIN ANALYZE for the queries in queries.sql, on the biggest store (1) and a small one.
# Runs INSIDE the mysql container; prints to stdout:
#
#   docker compose exec -T mysql bash /db/baseline/explain.sh > evidence/03-before/explain.txt
#   docker compose exec -T mysql bash /db/baseline/explain.sh order_by_number    # just some
set -euo pipefail
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
SMALL_STORE=${SMALL_STORE:-100}
names=("$@")
[ ${#names[@]} -gt 0 ] || mapfile -t names < <(grep -oP '^-- \K[a-z_]+$' /db/baseline/queries.sql)
for name in "${names[@]}"; do
  query=$(awk -v n="-- $name" '$0 == n {found=1; next} found && /^SELECT/ {print; exit}' /db/baseline/queries.sql)
  stores=(1 "$SMALL_STORE"); [[ $query == *:store* ]] || stores=(1)
  for store in "${stores[@]}"; do
    q=${query//:store/$store}
    echo "################ $name$([[ $query == *:store* ]] && echo " (store $store)")"
    echo "$q"; echo
    mysql -uroot -N --raw shopdb_full -e "EXPLAIN ANALYZE $q"
    echo
  done
done
