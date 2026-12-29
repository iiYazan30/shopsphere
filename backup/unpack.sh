#!/usr/bin/env bash
# Runs in the backup container: unpacks the newest backup, or the newest one from before a transaction, straight into the second server's empty data folder, so no
# second unpacked copy is ever on the disk, then applies the redo log and the daily backups.
set -euo pipefail
#   unpack.sh [UUID:NUMBER]
picked=$(bash /backup/archive.sh pick "$@")   # stops here when there is no such backup, before anything is emptied
read -r latest count <<<"$picked"
find /restore -mindepth 1 -delete
unpack() { # from, to
  mkdir -p "$2"
  (cd "$1" && find . -type d) | (cd "$2" && xargs mkdir -p)
  (cd "$1" && find . -type f -name '*.zst' -print0) | xargs -0 -P 6 -I{} sh -c 'zstd -dqf "$1/$3" -o "$2/${3%.zst}"' _ "$1" "$2" {}
  (cd "$1" && find . -type f ! -name '*.zst' -print0) | xargs -0 -r -I{} cp "$1/{}" "$2/{}"
}
prepare() {
  xtrabackup --prepare --use-memory=1G --no-server-version-check --target-dir=/restore "$@" >/tmp/log 2>&1 \
    || { tail -20 /tmp/log >&2; exit 1; }
}
days=$(ls -d "$latest"/daily-* 2>/dev/null | sort -V | head -n "$count" || true)
echo "using $latest with $count daily backups"
t=$SECONDS; unpack "$latest/full" /restore; echo "unpacked the full backup in $((SECONDS - t)) s"
t=$SECONDS
if [ -z "$days" ]; then prepare
else
  prepare --apply-log-only
  for day in $days; do
    unpack "$day" /restore/.day
    prepare --apply-log-only --incremental-dir=/restore/.day
    rm -rf /restore/.day
  done
  prepare
fi
echo "applied the redo log and $(echo "$days" | grep -c . || true) daily backups in $((SECONDS - t)) s"
# Where the replay starts: the position of the last backup applied, read from the set because prepare removes its copy.
last=$(echo "$days" | tail -1)
zstd -dqc "${last:-$latest/full}/xtrabackup_binlog_info.zst" >/restore/xtrabackup_binlog_info
rm -f /restore/auto.cnf
chown -R 999:999 /restore
