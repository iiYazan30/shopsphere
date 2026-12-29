#!/usr/bin/env bash
# Creates the account the backend uses: it can touch the product indexes and nothing else. Safe to run again.
# Run from the repo root:   bash search/setup.sh
set -euo pipefail
MSYS_NO_PATHCONV=1 docker compose exec -T elasticsearch bash -s <<'IN'
set -euo pipefail
put() { curl -sf -u "elastic:$ELASTIC_PASSWORD" -H 'Content-Type: application/json' -X PUT "http://127.0.0.1:9200/_security/$1" -d @- >/dev/null; }
put role/shop_search <<'J'
{"cluster": ["monitor"], "indices": [{"names": ["products*", "test-products*"], "privileges": ["all"]}]}
J
put user/shop <<J
{"password": "$SEARCH_APP_PASSWORD", "roles": ["shop_search"]}
J
IN
echo "Search account ready."
