#!/usr/bin/env bash
# Tries one index: measure, build it INVISIBLE, measure again. Run from the repo root:
#
#   bash db/indexes/try.sh INDEX TABLE V<number>|"(columns)" QUERY...
#
# With V<number> the index comes from that migration and stays. With "(columns)" it is an experiment and is
# dropped at the end. Results are appended to evidence/06-indexes/. BEFORE_RUNS=1 for queries that scan events.
set -euo pipefail
export MSYS_NO_PATHCONV=1
index=$1 table=$2 how=$3; shift 3
out=evidence/06-indexes
m() { docker compose exec -T -e INVISIBLE_ON -e RUNS mysql bash /db/indexes/measure.sh "$@" </dev/null; }
root() { docker compose exec -T mysql bash -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N shopdb_full -e "$1"' _ "$1" </dev/null; }

RUNS=${BEFORE_RUNS:-3} m reads before "$index" "$@" | tee -a $out/reads.tsv
m inserts before "$index" "$table" | tee -a $out/inserts.tsv
t0=$(date +%s%N)
if [[ $how == V* ]]; then docker compose run --rm -T migrate -target="${how#V}" migrate 2>&1 | grep -E "Migrating|ERROR|now at"
else root "CREATE INDEX $index ON $table $how INVISIBLE"; fi
seconds=$(( ($(date +%s%N) - t0) / 1000000000 ))
[[ $how != V* ]] || seconds=$(root "SELECT ROUND(execution_time/1000) FROM flyway_schema_history WHERE version='${how#V}'")
printf '%s\t%s\t%s\t%s\n' "$index" "$table" "$seconds" "$(m size "$index" "$table")" | tee -a $out/build.tsv
m inserts after "$index" "$table" | tee -a $out/inserts.tsv
INVISIBLE_ON=1 m reads after "$index" "$@" | tee -a $out/reads.tsv
{ echo "######## with $index"; INVISIBLE_ON=1 m plans "$@"; } >> $out/plans.txt
[[ $how == V* ]] || root "DROP INDEX $index ON $table"
