#!/usr/bin/env bash
# 320 customers want the last 100 pieces at the same moment, over HTTP. From nothing, in shopdb_test, with its own
# backend on port 8082. Build first (cd backend && mvn -q -DskipTests package), then from the repo root:
#   bash backend/oversell-demo.sh
set -euo pipefail
export MSYS_NO_PATHCONV=1
sql() { docker compose exec -T mysql bash -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -t shopdb_test -e "$1"' _ "$1" </dev/null; }
log=$(mktemp); app=
finish() { [ -z "$app" ] || { kill "$app"; wait "$app" 2>/dev/null || true; }; rm -f "$log"; bash db/test-db.sh drop; }
trap finish EXIT
bash db/test-db.sh create | tail -1
sql "INSERT INTO tenants (id, name, country_code, created_at) VALUES (1, 'Test', 'PS', NOW());
     INSERT INTO stores (id, tenant_id, name, slug, currency, created_at) VALUES (1, 1, 'Test', 'test', 'ILS', NOW());
     INSERT INTO products (id, tenant_id, store_id, sku, title, category, price, stock_qty, created_at)
     VALUES (1, 1, 1, 'MUG', 'The last mugs', 'Home', 40, 100, NOW());"
DB_NAME=shopdb_test REDIS_DATABASE=1 SERVER_PORT=8082 java -jar backend/target/shopsphere-backend-0.0.1-SNAPSHOT.jar > "$log" 2>&1 &
app=$!
for _ in $(seq 60); do curl -s localhost:8082/actuator/health/readiness | grep -q '"UP"' && break; sleep 1; done
node backend/oversell-demo.mjs http://localhost:8082 320 || { grep -m5 ERROR "$log"; exit 1; }
sql "SELECT (SELECT stock_qty FROM products) AS stock_left, (SELECT COUNT(*) FROM orders) AS orders,
            (SELECT SUM(quantity) FROM order_items) AS pieces_sold, (SELECT COUNT(*) FROM payments) AS payments,
            (SELECT COUNT(*) FROM checkout_requests WHERE order_id IS NULL) AS half_finished"
