#!/usr/bin/env bash
# Runs in a container with the backups volume. A set is /backups/sets/<time>/ with full/, daily-1/, daily-2/ ...
# A backup gets its name only after it passed its check, so everything with a name can be trusted.
#   take.sh full | daily      exit 75: another backup or a restore is busy. Exit 74: too little disk space. Both change nothing
#   take.sh last              when the newest full and the newest backup of any kind began (epoch seconds, 0 for none)
#   take.sh ready             does MySQL answer the backup account, and is nothing busy? (exit 75 when something is)
#   take.sh hold | release    no backup may start, and no set may go, while a restore reads them (at most 2 hours)
#   take.sh list
set -euo pipefail
KEEP=2   # sets. The older one still helps when the newest backup already contains the mistake.
mkdir -p /backups/sets && cd /backups/sets
complete_sets() { ls -d 20*Z 2>/dev/null || true; }
dailies() { ls -d "$1"/daily-* 2>/dev/null | sort -V || true; }
latest=$(complete_sets | tail -1)

# The volume says 1 TB, because Docker's disk file may grow. What really runs out is the PC's own disk, where /backup is.
# Free room inside the disk file is not counted, so this errs on the safe side.
free_mb() { df --output=avail -m /backup /backups | tail -n +2 | sort -n | head -1; }
enough_space() { # full or daily
  local free size need day
  free=$(free_mb)
  if [ "$1" = daily ]; then
    # As big as the one before it, twice over, and at least 500 MB. If it grows far beyond that, watch_space stops it.
    day=$(dailies "$latest" | tail -1); size=$((${day:+$(du -sm "$day" | cut -f1)} + 0)); size=$((size * 2 > 500 ? size * 2 : 500))
  elif [ -n "$latest" ]; then size=$(($(du -sm "$latest/full" | cut -f1) * 12 / 10))
  else size=$(($(du -sm /var/lib/mysql | cut -f1) * 4 / 10)); fi
  need=$((size + ${RESERVE_GB:-5} * 1024))
  [ "$free" -ge "$need" ] && return
  echo "too little disk space: $((free)) MB free on the PC, $need MB needed for a $1 backup ($size for the backup, the rest stays free)." >&2
  echo "Nothing was started or deleted. Free some space on the disk." >&2
  exit 74
}
# A backup that turns out much bigger than expected must not fill the PC's disk: that stops Windows, Docker and MySQL.
watch_space() { # process to stop
  while sleep 2; do
    [ "$(free_mb)" -ge "${FLOOR_MB:-2048}" ] || { touch /tmp/no-space; kill "$1"; return; }
  done
}
only_one() {
  exec 9>/backups/lock
  flock -n 9 || { echo "another backup is running" >&2; exit 75; }
  local until; until=$(cat /backups/restoring 2>/dev/null || echo 0)
  [ "$until" -le "$(date +%s)" ] || { echo "a restore is reading the backups" >&2; exit 75; }
}
binlog_info() { zstd -dqc "$1/xtrabackup_binlog_info.zst"; }
lsn() { sed -n "s/^$2 = //p" "$1/xtrabackup_checkpoints"; }

# The copy must be gone before its folder is, or it would write it again.
clean_up() {
  [ -z "$watch" ] || kill "$watch" 2>/dev/null || true
  if [ -n "$copy" ]; then kill "$copy" 2>/dev/null || true; wait "$copy" 2>/dev/null || true; fi
  rm -rf "/backups/sets/${1:?}"
}
take() { # folder that is thrown away if anything fails, backup inside it, the backup it builds on or nothing
  local waste=$1 target=$2 base=${3:-} log=/tmp/log began file position tries=0 code=0
  local options=(); [ -z "$base" ] || options=(--incremental-basedir="$PWD/$base")
  trap 'clean_up "$waste_folder"' EXIT; waste_folder=$waste; copy=; watch=
  rm -f /tmp/no-space
  trap 'exit 143' TERM INT
  began=$(date +%s)
  # 8.4.0-8 knows the 8.4 file format; the check only compares the last part of the version number.
  xtrabackup --backup --host=mysql --user=shop_backup --password="$MYSQL_PWD" --datadir=/var/lib/mysql \
    --target-dir="$PWD/$target" --compress=zstd --compress-threads=4 --parallel=4 --no-server-version-check "${options[@]}" \
    2>$log & copy=$!
  watch_space $copy 9>&- >/dev/null 2>&1 & watch=$!
  wait $copy || code=$?
  copy=; kill $watch 2>/dev/null || true; watch=
  [ ! -e /tmp/no-space ] || { echo "stopped half way: less than ${FLOOR_MB:-2048} MB was left on the PC. The half backup is thrown away." >&2; exit 74; }
  [ $code = 0 ] || { tail -20 $log >&2; exit 1; }
  tail -1 $log | grep -q "completed OK" || { tail -20 $log >&2; exit 1; }
  cp $log "$target/backup.log"
  echo "$began" >"$target/started"

  # The check: every compressed file is read back against its checksum, and a daily one begins where its base ends.
  [ -s "$target/ibdata1.zst" ] || [ -s "$target/ibdata1.delta.zst" ] || { echo "the check failed: no system tablespace in the backup" >&2; exit 1; }
  find "$target" -type f -name '*.zst' -print0 | xargs -0 -P 4 -n 16 zstd -tq || { echo "the check failed: a file is damaged" >&2; exit 1; }
  [ -z "$base" ] || [ "$(lsn "$target" from_lsn)" = "$(lsn "$base" to_lsn)" ] \
    || { echo "the check failed: it does not begin where $base ends" >&2; exit 1; }
  read -r file position _ < <(binlog_info "$target")
  [ -n "$file" ] && [ -n "$position" ] || { echo "the check failed: it does not say where its binary log ends" >&2; exit 1; }
  # The backup is good without the archive, but changes after it would be lost. Say so, and keep the backup.
  note=
  until [ "$(stat -c %s "/backups/binlog/$file" 2>/dev/null || echo 0)" -ge "$position" ]; do
    [ $((tries += 1)) -le 10 ] || { note="; WARNING: the binary log archive does not follow, look at the binlog-archive service"; break; }
    sleep 1
  done
}
size() { du -sm "$1" | cut -f1; }

case $1 in
full)
  only_one; enough_space full
  rm -rf partial
  new=$(date -u +%Y-%m-%dT%H%M%SZ); start=$SECONDS
  mkdir partial
  take partial partial/full
  mv partial "$new"
  removed=
  for old in $(complete_sets | head -n -$KEEP); do rm -rf "/backups/sets/${old:?}"; removed+=", removed the older set $old"; done
  first=$(binlog_info "$(complete_sets | head -1)/full" | head -1 | cut -f1)
  for log in $(ls /backups/binlog 2>/dev/null); do
    if [[ $log < $first ]]; then rm "/backups/binlog/${log:?}"; fi
  done
  echo "full backup, set $new, in $((SECONDS - start)) s: $(size "$new") MB, checked$removed$note"
  ;;
daily)
  [ -n "$latest" ] || { echo "take a full backup first" >&2; exit 1; }
  only_one; enough_space daily
  days=$(dailies "$latest"); base=$(tail -1 <<<"$days"); base=${base:-$latest/full}
  n=$(($(grep -c . <<<"$days" || true) + 1))
  rm -rf "/backups/sets/${latest:?}/unfinished"
  start=$SECONDS
  take "$latest/unfinished" "$latest/unfinished" "$base"
  mv "$latest/unfinished" "$latest/daily-$n"
  echo "daily backup $n of set $latest, in $((SECONDS - start)) s: $(size "$latest/daily-$n") MB, checked$note"
  ;;
last)
  [ -n "$latest" ] || { echo "0 0"; exit; }
  full=$(cat "$latest/full/started" 2>/dev/null || date -u -d "$(sed -E 's/T(..)(..)(..)Z/ \1:\2:\3/' <<<"$latest")" +%s)
  day=$(dailies "$latest" | tail -1)
  # Backups from before the schedule have no "started"; their folder's time is close enough.
  if [ -n "$day" ]; then any=$(cat "$day/started" 2>/dev/null || stat -c %Y "$day"); else any=$full; fi
  echo "$full $any"
  ;;
ready) # Exit 75 when something is busy. A query, because "mysqladmin ping" is also happy when the account does not exist yet.
  only_one
  timeout 10 mysql -hmysql -ushop_backup --connect-timeout=5 -N -e "SELECT 1" >/dev/null ;;
hold)
  exec 9>/backups/lock
  flock -w 1800 9 || { echo "a backup has been running for 30 minutes; try again later" >&2; exit 1; }
  echo $(($(date +%s) + 7200)) >/backups/restoring
  ;;
release) rm -f /backups/restoring ;;
list)
  du -sm 20*Z/* 2>/dev/null || true
  ls -l --time-style=long-iso /backups/binlog | awk 'NR>1 {print $8, int($5/1024) " KB", $6, $7}'
  df -h /backup | awk 'END {print "free on the PC:", $4}'
  ;;
*) echo "full, daily, last, ready, hold, release or list" >&2; exit 2 ;;
esac
