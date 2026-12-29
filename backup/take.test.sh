#!/usr/bin/env bash
# Tests take.sh and "archive.sh pick" with a fake xtrabackup, in a container of its own: no volume, no network, no MySQL.
# Run from the repo root, takes a few seconds:   bash backup/take.test.sh
set -euo pipefail
if [ ! -e /.dockerenv ]; then
  MSYS_NO_PATHCONV=1 exec docker run --rm --network none --user root --entrypoint bash -e RESERVE_GB=0 -e MYSQL_PWD=x \
    -v "$(pwd -W 2>/dev/null || pwd)/backup:/backup:ro" percona/percona-xtrabackup:8.4.0-8.1 /backup/take.test.sh
fi
failed=0
check() { # name, expected, actual
  if [ "$2" = "$3" ]; then echo "ok    $1"; else echo "FAIL  $1"; echo "      expected: $2"; echo "      got:      $3"; failed=1; fi
}
mkdir -p /fake /var/lib/mysql /backups/binlog
for n in 1 2 3 4 5 6 7 8 9; do head -c 5000 /dev/zero >/backups/binlog/binlog.00000$n; done
cat >/fake/xtrabackup <<'FAKE'
#!/usr/bin/env bash
# Call N ends at log number N, binary log N and transaction N*100. MODE breaks it in one way.
for a in "$@"; do case $a in --target-dir=*) dir=${a#*=} ;; --incremental-basedir=*) base=${a#*=} ;; esac; done
n=$(($(cat /fake/n) + 1)); echo $n >/fake/n; mkdir -p "$dir"
from=0; [ -z "${base:-}" ] || from=$(sed -n 's/^to_lsn = //p' "$base/xtrabackup_checkpoints")
[ "${MODE:-}" != gap ] || from=999
printf 'backup_type = x\nfrom_lsn = %s\nto_lsn = %s\n' $from $n >"$dir/xtrabackup_checkpoints"
printf 'binlog.00000%s\t198\tu:1-%s00\n' $n $n | sed 's/u:/5ac63c5e-02ff-11f2-8625-3a153a48c44b:/' | zstd -q >"$dir/xtrabackup_binlog_info.zst"
head -c 300000 /dev/urandom | zstd -q --check >"$dir/ibdata1.zst"
case ${MODE:-} in
damaged) printf 'xxxx' | dd of="$dir/ibdata1.zst" bs=1 seek=1000 conv=notrunc status=none ;;
dies) echo "the server went away" >&2; exit 1 ;;
slow) sleep 20 ;;
esac
echo "completed OK!" >&2
FAKE
chmod +x /fake/xtrabackup; echo 0 >/fake/n; export PATH=/fake:$PATH
run() { bash /backup/take.sh "$@" >/tmp/out 2>/tmp/err && code=0 || code=$?; }
sets() { ls /backups/sets | wc -l; }
id=5ac63c5e-02ff-11f2-8625-3a153a48c44b
pick() { bash /backup/archive.sh pick "$id:$1" 2>&1 | sed 's|.*/||' || true; }

check "no backup yet" "0 0" "$(bash /backup/take.sh last)"
run daily; check "daily without a full is refused" "1 0" "$code $(sets)"
run full; one=$(ls /backups/sets); check "first full" "0 1" "$code $(sets)"
run daily; run daily; check "two daily backups" "0 daily-1 daily-2 full" "$code $(ls /backups/sets/$one | xargs)"
for mode in damaged gap dies; do
  MODE=$mode run daily; check "daily, $mode: refused, nothing left behind" "1 daily-1 daily-2 full" "$code $(ls /backups/sets/$one | xargs)"
done
echo 3 >/fake/n; sleep 1
MODE=damaged run full; check "full, damaged: the good set stays" "1 $one" "$code $(ls /backups/sets | xargs)"
echo 3 >/fake/n
run full; two=$(ls /backups/sets | tail -1); check "second full: both sets are kept" "0 $one $two" "$code $(ls /backups/sets | xargs)"
check "the binary log since the older set is kept" "binlog.000001" "$(ls /backups/binlog | head -1)"
run daily
check "pick: newest" "$two 1" "$(bash /backup/archive.sh pick | sed 's|.*/||')"
check "pick: in no backup yet" "$two 1" "$(pick 501)"
check "pick: only in the newest daily" "$two 0" "$(pick 401)"
check "pick: in the newest full, so the older set" "$one 2" "$(pick 400)"
check "pick: between the older daily backups" "$one 1" "$(pick 300)"
check "pick: in every backup" "every backup already contains transaction $id:100" "$(pick 100)"
sleep 1; run full; three=$(ls /backups/sets | tail -1)
check "third full: the oldest set goes" "0 $two $three" "$code $(ls /backups/sets | xargs)"
check "and the binary log from before it" "binlog.000004" "$(ls /backups/binlog | head -1)"
RESERVE_GB=100000 run full; check "too little space: exit 74, nothing deleted" "74 2" "$code $(sets)"
RESERVE_GB=100000 run daily; check "the same for a daily one" "74 2" "$code $(sets)"
MODE=slow FLOOR_MB=99999999 run daily
check "the disk fills up meanwhile: stopped and thrown away" "74 full" "$code $(ls /backups/sets/$three | xargs)"
flock /backups/lock sleep 2 & sleep 0.5; run daily; check "another backup is busy: exit 75" "75" "$code"
run ready; check "and ready says so" "75 another backup is running" "$code $(cat /tmp/err)"; wait
bash /backup/take.sh hold; run full; check "a restore is reading: exit 75" "75 2" "$code $(sets)"
bash /backup/take.sh release; run daily; check "after the restore it runs" "0" "$code"
echo 1 >/backups/restoring; run daily; check "a restore that died blocks 2 hours at most" "0" "$code"; rm /backups/restoring
sleep 1; MODE=slow timeout -k 5 1 bash /backup/take.sh full >/dev/null 2>&1 && code=0 || code=$?
check "time limit: stopped, half a backup thrown away" "124 $two $three" "$code $(ls /backups/sets | xargs)"
mv /backups/binlog /backups/gone; mkdir /backups/binlog; run daily
check "archive not following: backup kept, with a warning" "0 1" "$code $(grep -c WARNING /tmp/out)"
[ $failed = 0 ] && echo "PASS" || { echo "FAILED"; exit 1; }
