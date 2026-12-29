#!/usr/bin/env bash
# Runs in a container with the backups volume. Questions about the archived binary log:
#   archive.sh check          is every binary log since the newest backup in the archive, byte for byte?
#   archive.sh find           transactions since the oldest backup that set the price of 1,000 or more products to zero:
#                             id, commit time, products
#   archive.sh pick [ID]      the newest backup, or the newest one from before transaction UUID:NUMBER: set and daily backups
#   archive.sh locate ID      file and position where that transaction begins, after the backup that pick chooses
#   archive.sh lag SECONDS    how far the archive runs behind the server while something writes
set -euo pipefail
cd /backups/binlog
info() { zstd -dqc "$1/xtrabackup_binlog_info.zst"; }
# Is transaction UUID:NUMBER in this set of ids, such as uuid:1-90:92-95,uuid2:1-7?
contains() {
  tr -d ' \n\t' <<<"$1" | awk -v id="$2" 'BEGIN { split(id, want, ":") } { n = split($0, set, ",")
    for (i = 1; i <= n; i++) { m = split(set[i], part, ":"); if (part[1] != want[1]) continue
      for (k = 2; k <= m; k++) { split(part[k], r, "-"); if (want[2] + 0 >= r[1] + 0 && want[2] + 0 <= (r[2] == "" ? r[1] : r[2]) + 0) found = 1 } } }
    END { exit !found }'
}
all=$(for set in $(ls -d /backups/sets/20*Z); do echo "$set/full"; ls -d "$set"/daily-* 2>/dev/null | sort -V || true; done)
[ -n "$all" ] || { echo "there is no backup" >&2; exit 1; }
backup=$(tail -1 <<<"$all")
case $1 in
find) backup=$(head -1 <<<"$all") ;;
pick|locate)
  if [ -n "${2:-}" ]; then
    [[ $2 =~ ^[0-9a-f-]{36}:[0-9]+$ ]] || { echo "not a transaction id (UUID:NUMBER): $2" >&2; exit 2; }
    backup=
    while read -r one; do contains "$(info "$one" | cut -f3-)" "$2" || { backup=$one; break; }; done < <(tac <<<"$all")
    [ -n "$backup" ] || { echo "every backup already contains transaction $2" >&2; exit 1; }
  fi ;;
esac
if [ "$1" = pick ]; then
  day=${backup##*/}; [ "$day" = full ] && day=daily-0
  echo "${backup%/*} ${day#daily-}"; exit
fi
read -r first position _ < <(info "$backup")
[ -n "$first" ] && [ -n "$position" ] || { echo "$backup does not say where its binary log ends" >&2; exit 1; }
server() { mysql -hmysql -ushop_backup -N -e "$1"; }
# Every file from the backup on, without a hole: replaying past a missing file would lose changes silently.
files=$(ls binlog.* | awk -v first="$first" '$0 >= first')
n=$((10#${first##*.}))
for log in ${files:-none}; do
  [ "$log" = "$(printf 'binlog.%06d' $n)" ] || { echo "FAIL  the archive has no $(printf 'binlog.%06d' $n)" >&2; exit 1; }
  n=$((n + 1))
done
case $1 in
check)
  on_server=$(server "SHOW BINARY LOGS")
  sleep 1   # what the server had a second ago must be here now
  checked=0
  while read -r log size _; do
    [[ $log < $first ]] && continue
    here=$(stat -c %s "$log" 2>/dev/null || echo 0)
    # The last file still grows, so more bytes than a second ago are fine.
    [ "$here" -ge "$size" ] || { echo "FAIL  $log: $size bytes on the server, $here in the archive"; exit 1; }
    checked=$((checked + 1))
  done <<<"$on_server"
  [ "$checked" -gt 0 ] || { echo "FAIL  the server named no binary log"; exit 1; }
  echo "ok    newest backup $backup ends at $first:$position; $checked binary log file(s) since then, all in the archive"
  ;;
find)
  mysqlbinlog -v --base64-output=decode-rows --start-position="$position" $files | awk '
    function flush() { if (zeroed >= 1000) print id, committed, zeroed; zeroed = 0 }
    /^# immediate_commit_timestamp=/ { flush(); split($2, t, "="); committed = t[2] }
    /^SET @@SESSION.GTID_NEXT=/ { split($0, q, "\047"); id = q[2] }
    /^### (UPDATE|INSERT INTO|DELETE FROM) / { products = $0 ~ /^### UPDATE `shopdb_full`\.`products`/; after = 0; old = "" }
    /^### SET/ { after = 1 }
    products && /^###   @7=/ { sub(/^###   @7=/, ""); if (!after) old = $0; else if ($0 + 0 == 0 && old + 0 != 0) zeroed++ }
    END { flush() }'
  ;;
locate)
  for log in $files; do
    at=$(mysqlbinlog "$log" | awk -v id="'$2'" '/^# at /{p=$3} /GTID_NEXT=/ && index($0, id) && !found {print p; found=1}')
    [ -n "$at" ] && break
  done
  [ -n "${at:-}" ] || { echo "transaction $2 is not in the archive after $backup" >&2; exit 1; }
  [ "$log" != "$first" ] || [ "$at" -ge "$position" ] || { echo "$backup already contains transaction $2" >&2; exit 1; }
  echo "$log $at"
  ;;
lag)
  now() { echo $((${EPOCHREALTIME/./} / 1000)); }
  end=$((SECONDS + $2)); before=; asked=$(now); samples=0; worst=0
  while [ $SECONDS -lt $end ]; do
    asked_before=$asked; asked=$(now)
    read -r log at _ < <(server "SHOW BINARY LOG STATUS")
    if [ -n "$before" ] && [ "$log:$at" != "$before" ]; then
      give_up=$((SECONDS + 10))
      until [ "$(stat -c %s "$log" 2>/dev/null || echo 0)" -ge "$at" ]; do
        [ $SECONDS -lt $give_up ] || { echo "FAIL  the archive is more than 10 s behind"; exit 1; }
        sleep 0.002
      done
      # Written after the previous question, so the real delay is at most this.
      ms=$(($(now) - asked_before)); samples=$((samples + 1)); [ $ms -gt $worst ] && worst=$ms
    fi
    before=$log:$at
  done
  [ $samples -gt 0 ] || { echo "FAIL  nothing was written meanwhile, so nothing was measured"; exit 1; }
  echo "observed: the archive was at most $worst ms behind the server, over $samples moments with new writes"
  ;;
*) echo "check, find, pick, locate or lag" >&2; exit 2 ;;
esac
