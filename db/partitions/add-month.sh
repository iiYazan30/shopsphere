#!/usr/bin/env bash
# Adds the next month to events, before p_future. Runs inside the mysql container; run it once a month.
# Splitting p_future is instant while it is empty, which it is as long as months are added in time.
set -euo pipefail
DB=${1:-shopdb_full}
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
sql() { mysql -uroot -N "$DB" -e "$1"; }
[ "$(sql 'SELECT COUNT(*) FROM events PARTITION (p_future)')" = 0 ] || { echo "p_future is not empty: splitting it would copy rows. Do it at a quiet hour, by hand." >&2; exit 1; }
start=$(sql "SELECT REPLACE(partition_description, '\'', '') FROM information_schema.partitions
             WHERE table_schema=DATABASE() AND table_name='events' AND partition_name <> 'p_future'
             ORDER BY partition_ordinal_position DESC LIMIT 1")
end=$(date -d "$start +1 month" +%Y-%m-%d)
name=p$(date -d "$start" +%Y_%m)
sql "ALTER TABLE events REORGANIZE PARTITION p_future INTO (
       PARTITION $name VALUES LESS THAN ('$end'), PARTITION p_future VALUES LESS THAN (MAXVALUE))"
echo "added $name (up to $end)"
