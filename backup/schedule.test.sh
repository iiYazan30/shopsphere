#!/usr/bin/env bash
# Exercise the scheduler with a fake backup volume and real child processes.
# Run from the repo root:   bash backup/schedule.test.sh     (in a container of its own: no volume, no network, no MySQL)
set -euo pipefail
if [ ! -e /.dockerenv ]; then
  MSYS_NO_PATHCONV=1 exec docker run --rm --network none --user root --entrypoint bash \
    -v "$(pwd -W 2>/dev/null || pwd)/backup:/backup:ro" percona/percona-xtrabackup:8.4.0-8.1 /backup/schedule.test.sh
fi
cd "$(dirname "$0")"
tmp=$(mktemp -d)
pid=
cleanup() {
  if [[ -n $pid ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" || true; fi
  rm -rf "${tmp:?}"
}
trap cleanup EXIT
export TAKE=$tmp/take.sh STATE=$tmp/state TZ='EET-2EEST,M3.4.4/50,M10.4.4/50'
export FULL_AT=every:10080 DAILY_AT=every:1440 TICK=1 FULL_LIMIT=5 DAILY_LIMIT=5
export LATE_AFTER=0 RETRY_AFTER=1 TRIES=2
export MYSQL_PWD=stub-secret
mkdir "$STATE"
cat >"$TAKE" <<'STUB'
set -eu
cd "${TAKE%/*}/state"
case $1 in
  last) cat last;;
  ready) [[ ! -f offline ]];;
  full|daily)
    echo "$1" >>calls
    read -r full any <last
    start=$EPOCHSECONDS
    case $(cat "$1" 2>/dev/null || true) in
      slow) echo "$BASHPID" >worker; exec sleep 20;;
      busy) echo "another backup is busy" >&2; exit 75;;
      disk) echo "too little disk space: 1 MB free" >&2; exit 74;;
      fail) echo "error $MYSQL_PWD" >&2; echo "copy failed" >&2; exit 9;;
    esac
    if [[ $1 == full ]]; then full=$start; fi
    echo "$full $start" >last
    echo "progress"
    echo "$1 checked"
    ;;
esac
STUB
source ./schedule.sh
fail() { echo "FAIL $*" >&2; cat "$STATE/history.log" >&2 2>/dev/null || true; exit 1; }
ok() { echo "ok $*"; }
equal() { [[ $1 == "$2" ]] || fail "$3 (got $1, expected $2)"; ok "$3"; }
has() { grep -Eq "$1" "$2" || fail "$3"; ok "$3"; }
check_slots() {
  equal "$(due_slot "$1" "$2")" "$3" "$5 due"
  equal "$(next_slot "$1" "$2")" "$4" "$5 next"
}
check_slots every:7 1259 840 1260 "epoch interval"
check_slots every:7 1260 1260 1680 "exact interval"
# 21:00 local on the Fridays and Saturdays around the two 2027 changes.
check_slots 'Fri 21:00' 1806087600 1806087600 1806688800 "spring week"
check_slots 'Fri 21:00' 1824922800 1824832800 1825441200 "autumn week"
check_slots 21:00 1806170399 1806087600 1806170400 "23 hour day"
check_slots 21:00 1824922799 1824832800 1824922800 "25 hour day"
check_slots 21:00 1824922800 1824922800 1825009200 "exact daily"
equal "$(missed_count 21:00 1806087600 1806256800)" 2 "spring count"
equal "$(missed_count 'Fri 21:00' 1824832799 1825441200)" 2 "autumn count"

lines=0
history=$STATE/history.log
reset_case() {
  rm -f "$STATE"/{calls,full,daily,offline,worker,running}
  echo "$1 $2" >"$STATE/last"
  : >"$history"
  lines=0
  current=() attempts=() retry=() missed=() waiting=() remind=()
}
check_status() {
  local rc=0
  bash schedule.sh status >"$tmp/status" || rc=$?
  equal "$rc" "$1" "$2"
}
f=$(due_slot "$FULL_AT" "$EPOCHSECONDS")
d=$(due_slot "$DAILY_AT" "$EPOCHSECONDS")
reset_case 0 0
tick >/dev/null
equal "$(<"$STATE/calls")" full "first backup is full and covers daily"
has '  DONE  full checked$' "$history" "last stdout line"
check_status 0 "fresh status"
has 'last full .* s ago.*last backup .* s ago.*next full .*next daily' "$tmp/status" "ages and next slots"

reset_case "$((d - 4 * 86400))" "$((d - 3 * 86400))"
FULL_AT=every:$((d / 60 - 5 * 1440))
check_status 1 "overdue without a scheduler"
LATE_AFTER=86400 check_status 0 "daily within grace period"
tick >"$tmp/output"
equal "$(<"$STATE/calls")" daily "daily catch-up"
has 'MISSED  daily backup of .* late; daily times without a backup: 3; the next run' "$history" "three uncovered slots"
equal "$(<"$tmp/output")" "$(<"$history")" "stdout matches history"
FULL_AT=every:10080

reset_case "$((f - 1))" "$((f - 1))"
echo fail >"$STATE/full"
tick >/dev/null
equal "$(<"$STATE/calls")" $'full\ndaily' "full first and daily after failure"
has 'FAILED  full exit 9 error .*copy failed' "$history" "failure includes stderr"
if grep -q "$MYSQL_PWD" "$history"; then fail "password leaked"; fi
ok "password redacted"
retry[full]=$((EPOCHSECONDS + 60))
echo "$((f - 1)) $((f - 1))" >"$STATE/last"
tick >/dev/null
equal "$(tail -1 "$STATE/calls")" daily "daily during retry delay"
equal "$(grep -c '^full$' "$STATE/calls")" 1 "no early retry"
retry[full]=$EPOCHSECONDS
tick >/dev/null
echo "$((f - 1)) $((f - 1))" >"$STATE/last"
tick >/dev/null
equal "$(grep -c '^full$' "$STATE/calls")" 2 "retry up to TRIES"
equal "$(grep -c 'MISSED  full' "$history")" 1 "one late announcement"
equal "$(grep -c 'GAVE UP  full .*next ' "$history")" 1 "gave up once with next slot"
equal "$(grep -c '^daily$' "$STATE/calls")" 3 "daily after giving up"
rm "$STATE/full"
FULL_AT=every:$((f / 60 + 1)) tick >/dev/null
equal "$(tail -1 "$STATE/calls")" full "new slot gets a fresh attempt"

reset_case "$((f - 1))" "$((d - 3 * 86400))"
if (( d - 3 * 86400 < f - 1 )); then echo "$((f - 1)) $((f - 1))" >"$STATE/last"; fi
tick >/dev/null
equal "$(<"$STATE/calls")" full "a full catch-up runs alone"
equal "$(grep -c 'MISSED  ' "$history")" 2 "but the missed daily backups are reported too"

reset_case 0 0
tick >/dev/null
equal "$(grep -c 'MISSED' "$history") $(grep -c 'FIRST' "$history")" "0 1" "a first backup is not called missed"

reset_case "$f" "$((d - 1))"
echo fail >"$STATE/daily"
LATE_AFTER=$((EPOCHSECONDS - d + 1)) tick >/dev/null
sleep 2.5
LATE_AFTER=1 tick >/dev/null
equal "$(grep -c 'START' "$history") $(grep -c 'MISSED' "$history")" "2 0" "a late retry of a run that began on time is not called missed"

reset_case 0 0
touch "$STATE/offline"
tick >/dev/null
tick >/dev/null
equal "$(grep -c 'WAITING  full MySQL' "$history")" 1 "MySQL wait once"
remind[full]=$EPOCHSECONDS
tick >/dev/null
equal "$(grep -c 'WAITING  full MySQL' "$history")" 2 "hourly reminder"
[[ ! -e $STATE/calls ]] || fail "ran before ready"
rm "$STATE/offline"
echo busy >"$STATE/full"
tick >/dev/null
tick >/dev/null
equal "$(grep -c 'WAITING  full .*busy' "$history")" 1 "busy once"
equal "${attempts[full]}" 0 "waiting costs no tries"
echo disk >"$STATE/full"
tick >/dev/null
has 'FAILED  full .*disk space' "$history" "disk refusal"
echo slow >"$STATE/full"
sleep 1
FULL_LIMIT=1 tick >/dev/null
has 'FAILED  full time limit 1s' "$history" "time limit after retry delay"
if grep -q daily "$STATE/calls"; then fail "daily without full"; fi
ok "no daily without a good full"

reset_case "$f" "$EPOCHSECONDS"
echo "broken" >"$STATE/last"
tick >/dev/null
has 'WAITING  last .*last backups' "$history" "unreadable last is visible"
[[ ! -e $STATE/calls ]] || fail "ran with unknown last"
echo "$EPOCHSECONDS $EPOCHSECONDS" >"$STATE/last"
tick >/dev/null
[[ ! -e $STATE/calls ]] || fail "ignored manual full"
ok "manual full covers both slots"
STATE=$tmp/absent check_status 0 "status without history"
[[ ! -e $tmp/absent ]] || fail "status created state"
ok "status is read-only"

await_line() {
  local until=$((EPOCHSECONDS + 8))
  until grep -q "$1" "$2" 2>/dev/null; do
    (( EPOCHSECONDS < until )) || fail "waiting for $1"
    sleep .1
  done
}
terminate() {
  local before=$EPOCHSECONDS
  kill -TERM "$pid"
  wait "$pid"
  pid=
  (( EPOCHSECONDS - before <= 2 )) || fail "slow TERM"
}
reset_case 0 0
echo slow >"$STATE/full"
TICK=30 FULL_LIMIT=60 bash schedule.sh >"$tmp/live" &
pid=$!
await_line '[0-9]' "$STATE/worker"
terminate
has '^full ' "$STATE/running" "TERM preserves running"
if kill -0 "$(<"$STATE/worker")" 2>/dev/null; then fail "worker survived"; fi
ok "TERM stops backup"
check_status 1 "stopped and overdue"
has 'running full' "$tmp/status" "status shows running marker"
rm "$STATE/full"
TICK=30 bash schedule.sh >"$tmp/live" &
pid=$!
await_line 'DONE  full' "$tmp/live"
sleep .2
terminate
ok "TERM while idle"
has 'INTERRUPTED  full' "$tmp/live" "interrupted run reported"
has 'SCHEDULE  full .*daily .*last full .*next full .*next daily' "$tmp/live" "startup schedule"
[[ ! -e $STATE/running ]] || fail "stale marker"
ok "interrupted backup caught up"

for ((i=1;i<=2000;i++)); do echo "2026-12-29 21:00:03 +0200  FAILED  daily $i"; done >"$history"
lines=2000
log START full >/dev/null
equal "$(wc -l <"$history")" 2000 "bounded history"
check_status 0 "caught up after restart"
equal "$(grep -c 'FAILED' "$tmp/status")" 5 "last five incidents"
has 'FAILED  daily 1996$' "$tmp/status" "oldest displayed incident"
for setting in 'FULL_AT=Foo 21:00' DAILY_AT=24:00 DAILY_AT=every:0 FULL_LIMIT=0 DAILY_LIMIT=-1 \
               LATE_AFTER=no RETRY_AFTER=-2 TRIES=08 TICK=0 TZ=bad STATE= TAKE=; do
  rc=0
  env "$setting" bash schedule.sh status >"$tmp/error" 2>&1 || rc=$?
  [[ $rc == 2 && $(<"$tmp/error") == *"${setting%%=*}"* ]] || fail "$setting"
  ok "reject $setting"
done
