#!/usr/bin/env bash
# Brings a database to the newest schema. Run from the repo root:   bash db/migrate.sh [database]
set -euo pipefail
export MSYS_NO_PATHCONV=1
export SHOP_DB=${1:-shopdb_full}
in_mysql() { docker compose exec -T mysql bash "$@"; }
flyway() { docker compose run --rm -T migrate "$@"; }

in_mysql /db/accounts.sh create
flyway -target=7 migrate
in_mysql /db/backfill-order-items.sh "$SHOP_DB"   # only fills rows still NULL
flyway migrate
in_mysql /db/accounts.sh grant "$SHOP_DB"
flyway info
