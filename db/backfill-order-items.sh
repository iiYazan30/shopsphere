#!/usr/bin/env bash
# Fills order_items.store_id from orders, 20,000 ids per transaction, 4 ranges at once.
# Runs inside the mysql container. Safe to stop and run again: it only touches rows still NULL.
set -euo pipefail
DB=${1:-shopdb_full}; BATCH=20000; WORKERS=4
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
sql() { mysql -uroot "$DB" "$@"; }
max=$(sql -N -e "SELECT COALESCE(MAX(id),0) FROM order_items")
start=$(date +%s)
# Log only the key and the new value, which keeps the binary log small.
for w in $(seq 0 $((WORKERS-1))); do
  for ((a=1+w*BATCH; a<=max; a+=BATCH*WORKERS)); do
    echo "UPDATE order_items i JOIN orders o ON o.id=i.order_id SET i.store_id=o.store_id
          WHERE i.id BETWEEN $a AND $((a+BATCH-1)) AND i.store_id IS NULL;"
  done | sql --init-command="SET SESSION binlog_row_image=MINIMAL" & pids[w]=$!
done
for p in "${pids[@]}"; do wait "$p"; done
echo "backfill up to id $max took $(( $(date +%s) - start ))s"
sql --table -e "SELECT COUNT(*) items, SUM(i.store_id IS NULL) still_null, SUM(i.store_id <> o.store_id) wrong
                FROM order_items i JOIN orders o ON o.id=i.order_id"
