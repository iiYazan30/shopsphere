#!/usr/bin/env bash
# Step 20 from start to end, on the running replica: healthy, read-only, how far it falls behind under load, a restart, and
# the same data in every table. The load runs in shopdb_test, which is made for it and dropped again; shopdb_full is
# only read. Stop the backend and Kibana first. The replica must exist (bash replication/setup.sh).
# Run from the repo root:   bash replication/demo.sh           results in data/replication, outside Git
#                           bash replication/demo.sh --save    also replaces the ones in evidence/20-replication
set -euo pipefail
export MSYS_NO_PATHCONV=1
case "${1:-}" in "") out=data/replication ;; --save) out=evidence/20-replication ;; *) echo "unknown option $1" >&2; exit 2 ;; esac
mkdir -p "$out"
say() { printf '\n[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
die() { echo "FAIL  $*" >&2; exit 1; }
quiet() { "$@" 2>&1 | { grep -vE "^ *(Container|Volume|Network) " || true; }; }
# server, database, statement
root() { docker compose exec -T "$1" sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N "$1" -e "$2"' _ "$2" "$3" </dev/null | tr -d '\r'; }
caught_up() { bash replication/status.sh --wait "$1" >"$work/state" || { cat "$work/state"; return 1; }; head -1 "$work/state"; }
load() { docker compose run --rm -T tools python - "$1" <replication/load.py; }

work=$(mktemp -d); sampler=; test_db=
# Node on Windows needs a Windows path, and MSYS_NO_PATHCONV above keeps Git Bash from translating it.
if command -v cygpath >/dev/null; then work=$(cygpath -m "$work"); fi
# A sampler that does not hear "stop" must not hold everything up.
stop_sampler() {
  touch "$work/stop"
  for _ in $(seq 20); do kill -0 "$sampler" 2>/dev/null || break; sleep 1; done
  if kill -0 "$sampler" 2>/dev/null; then echo "the sampler did not stop" >&2; kill "$sampler"; fi
  wait "$sampler"
}
finish() {
  code=$?
  [ -z "$sampler" ] || stop_sampler || true
  [ -z "$test_db" ] || bash db/test-db.sh drop || echo "shopdb_test is still there: bash db/test-db.sh drop" >&2
  rm -rf "$work"; exit $code
}
trap finish EXIT

say "1. Both replication threads run, without errors"
bash replication/status.sh --wait 60

say "2. The replica refuses a write, even from root"
refused=$(root mysql2 shopdb_full "UPDATE products SET price = price WHERE id = 1" 2>&1) && die "the replica accepted a write"
echo "$refused"
grep -q "ERROR 1290.*super-read-only" <<<"$refused" || die "refused for another reason"

say "3. A throwaway shop for the load, which the replica copies by itself"
test_db=1
quiet bash db/test-db.sh create | tail -1
quiet load seed
caught_up 120

say "4. Lag: 8 s quiet, 40 s of orders with one price change of 100,000 products in the middle, then quiet"
rm -f "$out/lag.csv" "$out/marks.csv" "$out/lag.svg"
node replication/lag.mjs sample --out "$out/lag.csv" --stop-file "$work/stop" & sampler=$!
sleep 8
load run 2>"$work/load" >"$out/marks.csv" || { cat "$work/load"; die "the load failed"; }
grep -E "^(orders|price change):" "$work/load"
caught_up 300
sleep 5
stop_sampler || die "the sampler failed"; sampler=
node replication/lag.mjs chart --in "$out/lag.csv" --marks "$out/marks.csv" --out "$out/lag.svg" | tee "$out/lag.txt"

say "5. The replica is stopped while the first server keeps writing, then started"
quiet docker compose --profile second stop mysql2
root mysql shopdb_test "UPDATE products SET title = 'Written while the replica was off' WHERE id = 1"
quiet docker compose --profile second up -d --no-deps --wait mysql2
bash replication/status.sh --wait 120
title=$(root mysql2 shopdb_test "SELECT title FROM products WHERE id = 1")
[ "$title" = "Written while the replica was off" ] || die "the change did not arrive: $title"
echo "the replica now has: $title"

say "6. The load's database goes away, on both servers"
bash db/test-db.sh drop; test_db=
caught_up 120
[ -z "$(root mysql2 mysql "SHOW DATABASES LIKE 'shopdb_test'")" ] || die "shopdb_test is still on the replica"

say "7. Nothing writes now: is every table of the shop the same on both?"
bash backup/compare.sh
say "PASSED"
