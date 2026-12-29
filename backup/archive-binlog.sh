#!/usr/bin/env bash
# Runs in the binlog-archive container: follows the server's binary log and writes the same files to /backups/binlog.
# After a stop it begins again at the newest file it has, so nothing in between is missed. The very first time it
# begins at the server's current file: take a full backup after that, because older files are not in the archive.
set -euo pipefail
mkdir -p /backups/binlog && cd /backups/binlog
server=(-hmysql -ushop_backup)
# On a new computer the account exists only after the migrations. Waiting is not an error, so the container stays up.
said=
until problem=$(mysql "${server[@]}" --connect-timeout=5 -N -e "SELECT 1" 2>&1 >/dev/null); do
  [ "$problem" = "$said" ] || echo "WAITING for MySQL and its account shop_backup (db/migrate.sh creates it): $problem" >&2
  said=$problem; sleep 3
done
on_server=$(mysql "${server[@]}" -N -e "SHOW BINARY LOGS" | cut -f1)
oldest=$(head -1 <<<"$on_server")
newest=$(ls binlog.* 2>/dev/null | tail -1 || true)
from=${newest:-$(tail -1 <<<"$on_server")}
[[ "$from" < "$oldest" ]] && { echo "GAP: the server no longer has $from. Take a full backup now." >&2; from=$oldest; }
echo "following the binary log from $from"
exec mysqlbinlog "${server[@]}" --read-from-remote-server --raw --stop-never --connection-server-id=901 "$from"
