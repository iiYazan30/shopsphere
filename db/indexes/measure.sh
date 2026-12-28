#!/usr/bin/env bash
# Measures one index at a time on shopdb_full. Runs inside the mysql container.
#
#   measure.sh reads PHASE INDEX QUERY...      time and rows examined, stores 1 and 100, as TSV
#   measure.sh plans QUERY...                  EXPLAIN ANALYZE of the same queries
#   measure.sh inserts PHASE INDEX TABLE       five inserts of 20,000 rows, rolled back (1 and 2 warm the cache)
#   measure.sh size INDEX TABLE                size in MB
#
# INVISIBLE_ON=1 lets this session (and no other) use invisible indexes, so an index is judged before
# anyone else is affected by it. RUNS (default 3) is the number of repetitions of each read.
set -euo pipefail
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
sql() { mysql -uroot -N --raw shopdb_full "$@"; }
switch="SET SESSION optimizer_switch='use_invisible_indexes=$([ "${INVISIBLE_ON:-0}" = 1 ] && echo on || echo off)';"
query() { awk -v n="-- $1" '$0 == n {f=1; next} f && /^(SELECT|WITH)/ {print; exit}' /db/baseline/queries.sql; }
stores_of() { [[ $1 == *:store* ]] && echo 1 100 || echo -; }

mode=$1; shift
case $mode in
reads)
  phase=$1 index=$2; shift 2
  for name in "$@"; do
    q=$(query "$name")
    for store in $(stores_of "$q"); do
      for run in $(seq "${RUNS:-3}"); do
        # The server's own numbers for the statement, read back in the same session.
        sql -e "$switch ${q//:store/$store}
          SELECT CONCAT_WS('\t', 'RESULT', '$index', '$name', '$store', '$phase', $run, ROUND(timer_wait/1e9, 2), rows_examined)
          FROM performance_schema.events_statements_history
          WHERE thread_id = PS_CURRENT_THREAD_ID() AND event_name = 'statement/sql/select' ORDER BY event_id DESC LIMIT 1" \
          | sed -n 's/^RESULT\t//p'
      done
    done
  done ;;
plans)
  for name in "$@"; do
    q=$(query "$name")
    for store in $(stores_of "$q"); do
      echo "-- $name (store $store)"; sql -e "$switch EXPLAIN ANALYZE ${q//:store/$store}"; echo
    done
  done ;;
inserts)
  phase=$1 index=$2 table=$3
  # New rows are copies of old ones picked from the whole table, so index entries land all over the tree.
  noon="'2026-12-27 12:00:00'"
  case $table in
  orders) cols="tenant_id,store_id,customer_id,order_number,status,channel,currency,subtotal,shipping_fee,discount,total,item_count,shipping_city,shipping_country,created_at,updated_at"
          vals="${cols/order_number/CONCAT(\'T\',id)}"; vals="${vals/created_at,updated_at/$noon,$noon}" ;;
  payments) cols="tenant_id,order_id,provider,status,amount,currency,provider_ref,created_at"; vals="${cols/created_at/$noon}" ;;
  events) cols="tenant_id,store_id,customer_id,session_id,event_type,product_id,order_id,device,country_code,properties,occurred_at"
          vals="${cols/session_id/MD5(id)}"; vals="${vals/occurred_at/$noon}" ;;
  customers) cols="tenant_id,store_id,email,first_name,last_name,phone,city,country_code,created_at"; vals="${cols/email/CONCAT(\'t\',id)}" ;;
  esac
  max=$(sql -e "SELECT MAX(id) FROM $table"); step=$((max / 20000))
  for run in 1 2 3 4 5; do
    sql -e "SET SESSION cte_max_recursion_depth=30000;
            CREATE TEMPORARY TABLE picked AS SELECT * FROM $table WHERE id IN (
              SELECT * FROM (WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i+1 FROM n WHERE i < 19999)
                             SELECT $run * 7 + i * $step FROM n) x);
            START TRANSACTION;
            INSERT INTO $table ($cols) SELECT $vals FROM picked ORDER BY MD5(id);
            SELECT CONCAT_WS('\t', '$index', '$table', '$phase', $run, ROUND(timer_wait/1e9), rows_affected, ROUND(rows_affected/(timer_wait/1e12)))
            FROM performance_schema.events_statements_history
            WHERE thread_id = PS_CURRENT_THREAD_ID() AND event_name = 'statement/sql/insert_select' ORDER BY event_id DESC LIMIT 1;
            ROLLBACK;"
  done ;;
size)
  sql -e "SELECT ROUND(SUM(stat_value) * @@innodb_page_size / 1048576) FROM mysql.innodb_index_stats
          WHERE database_name='shopdb_full' AND index_name='$1' AND table_name REGEXP '^$2(#p#|\$)' AND stat_name='size'" ;;
esac
