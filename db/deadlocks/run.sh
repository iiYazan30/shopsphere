#!/usr/bin/env bash
# The deadlock experiment, from nothing, in shopdb_test. Run from the repo root:   bash db/deadlocks/run.sh
# Afterwards it prints MySQL's own report of the last deadlock and its deadlock counter.
set -euo pipefail
export MSYS_NO_PATHCONV=1
root() { docker compose exec -T mysql bash -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N -r -e "$1"' _ "$1" </dev/null; }
counter() { root "SELECT count FROM information_schema.innodb_metrics WHERE name = 'lock_deadlocks'" | tr -d '\r'; }
trap 'bash db/test-db.sh drop' EXIT
bash db/test-db.sh create | tail -1
before=$(counter)
docker compose run --rm -T tools python - < db/deadlocks/experiment.py
echo "MySQL's own counter of deadlocks went up by $(($(counter) - before))"
echo; echo "The last one, from SHOW ENGINE INNODB STATUS:"
root "SHOW ENGINE INNODB STATUS" | sed -n '/LATEST DETECTED DEADLOCK/,/^TRANSACTIONS$/p' | grep -E '^\*\*\*|UPDATE|^RECORD LOCKS|WE ROLL BACK' | cut -c1-180
