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
  read -r stop_file at < <(bash /backup/archive.sh locate "$2")
  [ -n "${at:-}" ] || exit 1
  stop_file=/backups/binlog/$stop_file; options=(--stop-position="$at") ;;
*) echo "unknown option $1" >&2; exit 2 ;;
esac
logs=()
for log in /backups/binlog/binlog.*; do
  [[ $(basename "$log") < $file ]] && continue
  logs+=("$log")
  [ "$log" = "${stop_file:-}" ] && break
done
t=$SECONDS
trap 'second -e "SET GLOBAL super_read_only=ON"' EXIT   # also when the replay fails half way
second -e "SET GLOBAL super_read_only=OFF; RESET BINARY LOGS AND GTIDS; SET GLOBAL gtid_purged='$done_already'"
mysqlbinlog --verify-binlog-checksum --start-position="$position" "${options[@]}" "${logs[@]}" | second
echo "replayed ${#logs[@]} binary log files from $file:$position in $((SECONDS - t)) s"
second -N -e "SELECT CONCAT('now at ', REPLACE(@@gtid_executed, '\n', ''))"
if [ "${1:-}" = --until ]; then
  # Everything before the mistake, and nothing else.
  before=${2%:*}:1-$((${2##*:} - 1))
  [ "$(second -N -e "SELECT GTID_SUBSET('$before', @@gtid_executed) AND GTID_SUBSET(@@gtid_executed, '$before')")" = 1 ] \
    || { echo "FAIL  the second server does not hold exactly the transactions before $2" >&2; exit 1; }
  echo "it holds every transaction before $2, and nothing else"
fi
