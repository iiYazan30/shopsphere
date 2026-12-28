#!/usr/bin/env bash
# Measures the course workload on shopdb_full and ranks its queries. Run from the repo root:
#
#   bash db/baseline/measure.sh evidence/03-before
#
# 5 minutes, 8 threads, fixed random seed: run it again after a change to compare.
set -euo pipefail
export MSYS_NO_PATHCONV=1
out=${1:?output folder}
mkdir -p "$out"
sql() { docker compose exec -T mysql bash -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD mysql -uroot shopdb_full "$@"' _ "$@"; }

last_event=$(sql -N -e "SELECT MAX(id) FROM events")
sql -e "TRUNCATE TABLE performance_schema.events_statements_summary_by_digest"
docker compose run --rm -T tools sh -c \
  'python run_workload.py --host mysql --target full --password "$APP_DB_PASSWORD" --threads 8 --duration "$1"' \
  _ "${DURATION:-300}" > "$out/workload.txt"
sql --table < db/baseline/top10.sql > "$out/top10.txt"
sql --batch < db/baseline/top10.sql > "$out/top10.tsv"
# The workload inserts page_view events. Remove them so the dataset stays the same for every run.
sql -e "DELETE FROM events WHERE id > $last_event"
