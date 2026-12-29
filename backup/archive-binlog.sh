#!/usr/bin/env bash
# Runs in the binlog-archive container: follows the server's binary log and writes the same files to /backups/binlog.
# After a stop it begins again at the newest file it has, so nothing in between is missed. The very first time it
# begins at the server's current file: take a full backup after that, because older files are not in the archive.
set -euo pipefail
mkdir -p /backups/binlog && cd /backups/binlog
server=(-hmysql -ushop_backup)
on_server=$(mysql "${server[@]}" -N -e "SHOW BINARY LOGS" | cut -f1)
oldest=$(head -1 <<<"$on_server")
newest=$(ls binlog.* 2>/dev/null | tail -1 || true)
from=${newest:-$(tail -1 <<<"$on_server")}
[[ "$from" < "$oldest" ]] && { echo "GAP: the server no longer has $from. Take a full backup now." >&2; from=$oldest; }
echo "following the binary log from $from"
exec mysqlbinlog "${server[@]}" --read-from-remote-server --raw --stop-never --connection-server-id=901 "$from"
