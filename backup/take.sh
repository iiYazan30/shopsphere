#!/usr/bin/env bash
# Runs in the backup container. A set is /backups/sets/<time>/ with full/, daily-1/, daily-2/ ...
set -euo pipefail
mkdir -p /backups/sets && cd /backups/sets
complete_sets() { ls -d 20*Z 2>/dev/null || true; }
latest=$(complete_sets | tail -1)
take() { # target, extra options
  local target=$1; shift
  # 8.4.0-8 knows the 8.4 file format; the check only compares the last part of the version number.
  xtrabackup --backup --host=mysql --user=shop_backup --password="$MYSQL_PWD" --datadir=/var/lib/mysql \
    --target-dir="$PWD/$target" --compress=zstd --compress-threads=4 --parallel=4 --no-server-version-check "$@" \
    2>/tmp/log || { tail -20 /tmp/log >&2; exit 1; }
  tail -1 /tmp/log | grep -q "completed OK" || { tail -20 /tmp/log >&2; exit 1; }
  cp /tmp/log "$target/backup.log"
}
case $1 in
full)
  rm -rf /backups/sets/partial
  new=$(date -u +%Y-%m-%dT%H%M%SZ)
  start=$SECONDS
  mkdir partial
  take partial/full
  mv partial "$new"
  echo "full backup in $((SECONDS - start)) s: $(du -sm "$new" | cut -f1) MB"
  # One set is kept, for the disk's sake: the older one goes only now that the new one is complete.
  for old in $(complete_sets | head -n -1); do rm -rf "/backups/sets/${old:?}"; echo "removed the older set $old"; done
  first=$(zstd -dc "$new/full/xtrabackup_binlog_info.zst" | head -1 | cut -f1)
  for log in $(ls /backups/binlog 2>/dev/null); do
    if [[ $log < $first ]]; then rm "/backups/binlog/${log:?}"; fi
  done
  ;;
daily)
  [ -n "$latest" ] || { echo "take a full backup first" >&2; exit 1; }
  n=$( (ls -d "$latest"/daily-* 2>/dev/null || true) | wc -l)
  base=$([ "$n" = 0 ] && echo full || echo "daily-$n")
  rm -rf "/backups/sets/${latest:?}/unfinished"
  start=$SECONDS
  take "$latest/unfinished" --incremental-basedir="$PWD/$latest/$base"
  mv "$latest/unfinished" "$latest/daily-$((n + 1))"
  echo "daily backup $((n + 1)) in $((SECONDS - start)) s: $(du -sm "$latest/daily-$((n + 1))" | cut -f1) MB"
  ;;
list)
  du -sm "${latest:-.}"/* 2>/dev/null || true
  ls -l --time-style=long-iso /backups/binlog | awk 'NR>1 {print $8, int($5/1024) " KB", $6, $7}'
  df -h /backups | tail -1
  ;;
esac
