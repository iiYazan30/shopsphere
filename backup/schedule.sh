#!/usr/bin/env bash
# Run the weekly and daily backups, catching up after sleep. "status" checks the backups independently.
set -euo pipefail

FULL_AT=${FULL_AT-'Fri 21:00'}
DAILY_AT=${DAILY_AT-21:00}
FULL_LIMIT=${FULL_LIMIT-1800}
DAILY_LIMIT=${DAILY_LIMIT-900}
LATE_AFTER=${LATE_AFTER-600}
RETRY_AFTER=${RETRY_AFTER-1800}
TRIES=${TRIES-3}
TICK=${TICK-20}
STATE=${STATE-/backups/schedule}
TAKE=${TAKE-/backup/take.sh}
export TZ=${TZ-UTC0}

bad() { echo "Invalid setting: $1" >&2; exit 2; }
validate() {
  local key clock='([01][0-9]|2[0-3]):[0-5][0-9]' interval='every:[1-9][0-9]{0,8}'
  [[ $FULL_AT =~ ^((Mon|Tue|Wed|Thu|Fri|Sat|Sun)" "$clock|$interval)$ ]] || bad FULL_AT
  [[ $DAILY_AT =~ ^($clock|$interval)$ ]] || bad DAILY_AT
  for key in FULL_LIMIT DAILY_LIMIT RETRY_AFTER TRIES TICK; do
    [[ ${!key} =~ ^[1-9][0-9]{0,8}$ ]] || bad "$key"
  done
  [[ $LATE_AFTER =~ ^(0|[1-9][0-9]{0,8})$ ]] || bad LATE_AFTER
  [[ -n $STATE && ( ! -e $STATE || -d $STATE ) ]] || bad STATE
  [[ -f $TAKE && -r $TAKE ]] || bad TAKE
  local name='([a-zA-Z]{3,}|<[-+a-zA-Z0-9]{3,}>)' time='(:[0-5][0-9](:[0-5][0-9])?)?'
  local offset="[-+]?([01]?[0-9]|2[0-4])$time"
  local high='([12][0-9]{2}|3[0-5][0-9]|36[0-5])'
  local day="(M([1-9]|1[0-2])\.[1-5]\.[0-6]|J([1-9][0-9]?|$high)|[0-9]{1,2}|$high)"
  local rule="$day(/[-+]?([0-9]{1,2}|1[0-5][0-9]|16[0-7])$time)?"
  [[ $TZ == UTC || $TZ == GMT || $TZ =~ ^$name$offset($name($offset)?(,$rule,$rule)?)?$ ]] || bad TZ
}

slot() {
  local spec=$1 now=$2 next=$3 period day weekday shift=0 step=1 target at
  if [[ $spec == every:* ]]; then
    period=$((60 * ${spec#*:}))
    echo $((now - now % period + next * period))
    return
  fi
  printf -v day '%(%F)T' "$now"
  if [[ $spec == *" "* ]]; then
    printf -v weekday '%(%w)T' "$now"
    local -A dow=([Sun]=0 [Mon]=1 [Tue]=2 [Wed]=3 [Thu]=4 [Fri]=5 [Sat]=6)
    shift=$((dow[${spec% *}] - weekday))
    step=7
  fi
  # Move by calendar dates. A repeated hour gets one slot, a missing hour moves past the gap.
  while :; do
    target=$(date -u -d "$day $shift days" +%F) || return 1
    at=$(date -d "$target ${spec##* }" +%s 2>/dev/null) ||
      at=$(date -d "$target ${spec##* } $(date -d "$target 00:00" +%z)" +%s) || return 1
    if (( next ? at > now : at <= now )); then echo "$at"; return; fi
    shift=$((shift + (next ? step : -step)))
  done
}
due_slot() { slot "$1" "$2" 0; }
next_slot() { slot "$1" "$2" 1; }

missed_count() {
  local spec=$1 last=$2 due=$3 first a b days
  if (( !last )); then echo 1; return; fi
  if [[ $spec == every:* ]]; then
    echo $(((due - last - 1) / (60 * ${spec#*:}) + 1))
    return
  fi
  first=$(next_slot "$spec" "$last")
  printf -v a '%(%F)T' "$first"
  printf -v b '%(%F)T' "$due"
  # Count calendar dates in UTC so a short or long local day still counts once.
  days=$(( ($(date -u -d "$b" +%s) - $(date -u -d "$a" +%s)) / 86400 ))
  [[ $spec != *" "* ]] || days=$((days / 7))
  echo $((days + 1))
}

stamp() { printf '%(%F %T %z)T' "$1"; }
trim_history() {
  if (( lines > 2000 )); then
    tail -2000 "$STATE/history.log" >"$STATE/history.tmp"
    mv "$STATE/history.tmp" "$STATE/history.log"
    lines=2000
  fi
}
log() {
  local line secret
  printf -v line '%(%F %T %z)T  %s  %s' -1 "$1" "${2//$'\n'/ }"
  for secret in "${MYSQL_PWD-}" "${BACKUP_DB_PASSWORD-}" "${MYSQL_PASSWORD-}" "${MYSQL_ROOT_PASSWORD-}"; do
    [[ -z $secret ]] || line=${line//"$secret"/[redacted]}
  done
  printf '%s\n' "$line" | tee -a "$STATE/history.log"
  (( ++lines ))
  trim_history
}

latest() {
  local pair
  pair=$(bash "$TAKE" last 2>/dev/null) || return 1
  [[ $pair =~ ^(0|[1-9][0-9]{0,11})" "(0|[1-9][0-9]{0,11})$ ]] || return 1
  read -r full any <<<"$pair"
  (( any >= full ))
}

duration() {
  if (( $1 < 120 )); then echo "$1 s"; elif (( $1 < 7200 )); then echo "$(($1 / 60)) min"; else echo "$(($1 / 3600)) h"; fi
}
age() {
  if (( $1 )); then echo "$(stamp "$1") ($(duration $((now - $1))) ago)"; else echo never; fi
}
report() {
  local f d
  f=$(next_slot "$FULL_AT" "$now")
  d=$(next_slot "$DAILY_AT" "$now")
  if [[ -n $full ]]; then
    printf 'last full %s, last backup %s, ' "$(age "$full")" "$(age "$any")"
  else
    printf 'last backups unknown, '
  fi
  echo "next full $(stamp "$f"), next daily $(stamp "$d")"
}
status() {
  local now=$EPOCHSECONDS full any
  latest || { echo "Cannot read last backups" >&2; return 2; }
  report
  if [[ -f $STATE/running ]]; then echo "running $(<"$STATE/running")"; fi
  if [[ -f $STATE/history.log ]]; then
    awk '$4 ~ /^(MISSED|FAILED|INTERRUPTED)$/ || ($4=="GAVE" && $5=="UP")' "$STATE/history.log" | tail -5
  fi
  local f d
  f=$(due_slot "$FULL_AT" "$now")
  d=$(due_slot "$DAILY_AT" "$now")
  if (( now - f > LATE_AFTER && (!full || full < f) )); then return 1; fi
  if (( now - d > LATE_AFTER && (!any || any < d) )); then return 1; fi
  return 0
}

declare -A current attempts retry missed waiting remind
wait_for() {
  local job=$1 reason=$2
  if [[ ${waiting[$job]-} != "$reason" ]] || (( EPOCHSECONDS >= ${remind[$job]:-0} )); then
    log WAITING "$job $reason"
    waiting[$job]=$reason
    remind[$job]=$((EPOCHSECONDS + 3600))
  fi
}

stop() {
  if [[ -n ${child-} ]]; then
    kill -TERM "$child" 2>/dev/null || true
    wait "$child" || true
  fi
  exit 0
}

# Said before anything runs, for both jobs: a full backup that catches up also covers missed daily ones, and hiding those
# would be a silent skip. A retry of a run that started on time is not a missed run.
announce() {
  local job=$1 spec=$2 last=$3 now=$EPOCHSECONDS due
  due=$(due_slot "$spec" "$now")
  if (( last >= due && last != 0 )) || [[ ${missed[$job]-} == "$due" ]]; then return 0; fi
  if [[ ${current[$job]-} == "$due" ]] && (( attempts[$job] > 0 )); then return 0; fi
  if (( !last )); then
    [[ $job != full ]] || log FIRST "there is no full backup yet, so one starts now"
  elif (( now - due > LATE_AFTER )); then
    log MISSED "$job backup of $(stamp "$due") did not start on time and is $(duration $((now - due))) late; $job times without a backup: $(missed_count "$spec" "$last" "$due"); the next run covers them"
  else
    return 0
  fi
  missed[$job]=$due
}

run_job() {
  local job=$1 spec=$2 limit=$3 last=$4 now=$EPOCHSECONDS due start code=0 reason
  due=$(due_slot "$spec" "$now")
  if (( last >= due && last != 0 )); then
    waiting[$job]=''
    return
  fi
  if [[ ${current[$job]-} != "$due" ]]; then
    current[$job]=$due
    attempts[$job]=0
    retry[$job]=0
  fi
  if (( attempts[$job] >= TRIES || now < retry[$job] )); then return; fi
  bash "$TAKE" ready >/dev/null 2>"$STATE/err" &
  child=$!
  wait "$child" || code=$?
  child=
  if (( code == 75 )); then wait_for "$job" "$(tail -1 "$STATE/err")"; return; fi
  if (( code )); then wait_for "$job" "MySQL not ready: $(tail -1 "$STATE/err")"; return; fi
  start=$EPOCHSECONDS
  echo "$job $(stamp "$start")" >"$STATE/running"
  log START "$job"
  # GNU timeout owns the process group and forwards TERM to the whole backup.
  timeout -k 30 "$limit" bash "$TAKE" "$job" >"$STATE/out" 2>"$STATE/err" &
  child=$!
  wait "$child" || code=$?
  child=
  if (( code != 75 )); then waiting[$job]=''; fi
  if (( code == 75 )); then
    wait_for "$job" "another backup or restore is busy"
  elif (( code == 0 )); then
    log DONE "$(tail -1 "$STATE/out")"
    [[ $job != full ]] || full=$start
    any=$start
  else
    case $code in
      124|137) reason="time limit ${limit}s";;
      74) reason=$(<"$STATE/err");;
      *) reason="exit $code $(tail -3 "$STATE/err")";;
    esac
    log FAILED "$job $reason"
    retry[$job]=$((EPOCHSECONDS + RETRY_AFTER))
    if (( ++attempts[$job] == TRIES )); then
      log "GAVE UP" "$job slot $(stamp "$due"), next $(stamp "$(next_slot "$spec" "$due")")"
    fi
  fi
  rm -f "$STATE/running" "$STATE/out" "$STATE/err"
}

tick() {
  if ! latest; then wait_for last "cannot read last backups"; return; fi
  waiting[last]=''
  announce full "$FULL_AT" "$full"
  announce daily "$DAILY_AT" "$any"
  run_job full "$FULL_AT" "$FULL_LIMIT" "$full"
  if (( full )); then run_job daily "$DAILY_AT" "$DAILY_LIMIT" "$any"; fi
}

main() {
  validate
  case ${1-} in
    status) status; return;;
    '') ;;
    *) echo "Usage: schedule.sh [status]" >&2; exit 2;;
  esac
  trap stop TERM INT
  mkdir -p "$STATE" || bad STATE
  local lines=0 child='' full any now=$EPOCHSECONDS
  if [[ -f $STATE/history.log ]]; then lines=$(wc -l <"$STATE/history.log"); fi
  trim_history
  if [[ -f $STATE/running ]]; then
    log INTERRUPTED "$(<"$STATE/running") stopped during backup"
    rm -f "$STATE/running" "$STATE/out" "$STATE/err"
  fi
  latest || full=''
  log SCHEDULE "full $FULL_AT, daily $DAILY_AT, $(report)"
  while :; do
    tick
    sleep "$TICK" &
    child=$!
    wait "$child"
    child=
  done
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then main "$@"; fi
