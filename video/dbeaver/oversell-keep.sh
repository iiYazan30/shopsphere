#!/usr/bin/env bash
# The same oversell test as backend/oversell-demo.sh, but it leaves the test database shopdb_test for DBeaver, with one more
# product for the deadlock by hand. Never touches shopdb_full. Run from the repo root:
#   bash video/dbeaver/oversell-keep.sh          then look at it in DBeaver
#   bash db/test-db.sh drop                      afterwards, always
set -euo pipefail
export MSYS_NO_PATHCONV=1
script=$(sed 's/; bash db\/test-db\.sh drop; }$/; }/' backend/oversell-demo.sh)
if grep -q 'test-db\.sh drop' <<<"$script"; then echo "backend/oversell-demo.sh has changed: update video/dbeaver/oversell-keep.sh" >&2; exit 1; fi
bash -c "$script"
docker compose exec -T mysql bash -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot shopdb_test -e "$1"' _ \
  "INSERT INTO products (id, tenant_id, store_id, sku, title, category, price, stock_qty, created_at)
   VALUES (2, 1, 1, 'LAMP', 'A lamp', 'Home', 90, 100, NOW())" </dev/null
echo "shopdb_test is still there for DBeaver. When you are done: bash db/test-db.sh drop"
