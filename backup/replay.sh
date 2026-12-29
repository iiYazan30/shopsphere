#!/usr/bin/env bash
# Runs in the backup container: replays the archived binary log on the second server, from where the backup ends.
set -euo pipefail
file=$(head -1 /restore/xtrabackup_binlog_info | cut -f1)
position=$(head -1 /restore/xtrabackup_binlog_info | cut -f2)
done_already=$(cut -f3- /restore/xtrabackup_binlog_info | tr -d ' \n\t')
second() { MYSQL_PWD=$ROOT_PWD mysql -hmysql2 -uroot "$@"; }
options=()
case "${1:-}" in
"") ;;
--skip) options=(--exclude-gtids="$2") ;;
--until)
  # The place in the log where the mistake begins.
  for log in /backups/binlog/binlog.*; do
    at=$(mysqlbinlog "$log" | awk -v id="'$2'" '/^# at /{p=$3} /GTID_NEXT=/ && index($0, id) && !found {print p; found=1}')
    if [ -n "$at" ]; then stop_file=$log; options=(--stop-position="$at"); break; fi
  done
  [ -n "${stop_file:-}" ] || { echo "transaction $2 is not in the archive" >&2; exit 1; } ;;
*) echo "unknown option $1" >&2; exit 2 ;;
esac
logs=()
for log in /backups/binlog/binlog.*; do
  [[ $(basename "$log") < $file ]] && continue
  logs+=("$log")
  [ "$log" = "${stop_file:-}" ] && break
done
t=$SECONDS
second -e "SET GLOBAL super_read_only=OFF; RESET BINARY LOGS AND GTIDS; SET GLOBAL gtid_purged='$done_already'"
mysqlbinlog --start-position="$position" "${options[@]}" "${logs[@]}" | second
second -e "SET GLOBAL super_read_only=ON"
echo "replayed ${#logs[@]} binary log files from $file:$position in $((SECONDS - t)) s"
second -N -e "SELECT CONCAT('now at ', REPLACE(@@gtid_executed, '\n', ''))"
