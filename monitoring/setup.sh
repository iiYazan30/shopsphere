#!/usr/bin/env bash
# Run from the repo root after the backend and Elasticsearch are up.
set -euo pipefail
export MSYS_NO_PATHCONV=1

node monitoring/admin.mjs check
second=$(docker compose --profile second ps --status running -q mysql2 </dev/null)
if [[ -n "$second" ]]; then
  echo "Stop the second MySQL server before starting monitoring." >&2
  exit 1
fi

node monitoring/admin.mjs db-sql
node monitoring/admin.mjs elastic
docker compose --profile monitoring up -d --build --no-deps --wait --wait-timeout 240 kibana collector </dev/null
node monitoring/admin.mjs kibana
echo "ShopSphere health dashboard and rules are ready in Kibana."
