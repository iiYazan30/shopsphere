#!/usr/bin/env bash
# Is the second server the same as the first? Compares the transactions both have and CHECKSUM TABLE of every table.
# Nothing may write meanwhile (stop the backend). Run from the repo root:   bash backup/compare.sh
set -euo pipefail
export MSYS_NO_PATHCONV=1
on() { docker compose exec -T "$1" sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N shopdb_full -e "$1"' _ "$2" </dev/null; }
tables=$(on mysql "SELECT GROUP_CONCAT('\`', table_name, '\`' ORDER BY table_name) FROM information_schema.tables WHERE table_schema='shopdb_full' AND table_type='BASE TABLE'")
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
[ -n "$tables" ] || { echo "FAIL  the first server has no tables" >&2; exit 1; }
# events is most of the data, so each server reads it beside the other tables.
rest=${tables/'`events`,'/}
[ "$rest" != "$tables" ] || { echo "FAIL  the first server has no events table" >&2; exit 1; }
jobs=()
for server in mysql mysql2; do
  on $server "SELECT 'transactions', REPLACE(@@gtid_executed, '\n', ''); CHECKSUM TABLE $rest" >"$work/$server.rest" & jobs+=($!)
  on $server "CHECKSUM TABLE events" >"$work/$server.events" & jobs+=($!)
done
# One by one, because a plain wait forgets failures. An empty or missing answer must never count as equal.
for job in "${jobs[@]}"; do wait "$job"; done
for server in mysql mysql2; do cat "$work/$server.rest" "$work/$server.events" >"$work/$server"; done
expected=$(($(tr -cd , <<<"$tables" | wc -c) + 2))
for server in mysql mysql2; do
  [ "$(wc -l <"$work/$server")" = "$expected" ] && ! grep -q NULL "$work/$server" \
    || { echo "FAIL  $server did not answer for every table"; exit 1; }
done
if diff "$work/mysql" "$work/mysql2"; then echo "PASS  the transactions and all $(($(wc -l <"$work/mysql") - 1)) tables are identical:"; cat "$work/mysql"
else echo "FAIL  different (< first server, > second server)"; exit 1; fi
