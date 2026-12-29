#!/usr/bin/env bash
# Proves that the migrations build the whole schema from nothing and that the limits hold.
# Works in shopdb_test, which it creates and drops. Run from the repo root:   bash db/test-migrations.sh
set -euo pipefail
export MSYS_NO_PATHCONV=1
export SHOP_DB=shopdb_test
in_mysql() { docker compose exec -T mysql bash "$@"; }
root() { in_mysql -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N "$@"' _ "$@"; }
failed=0
# as ACCOUNT SQL: runs it through that account's own login
as() {
  case $1 in app) p=APP_DB_PASSWORD;; shop_report) p=REPORT_DB_PASSWORD;; esac
  in_mysql -c 'MYSQL_PWD=${!1} exec mysql -h127.0.0.1 --ssl-mode=REQUIRED -N -u"$2" "$3" -e "$4" 2>&1' _ "$p" "$1" "${DB:-$SHOP_DB}" "$2" </dev/null || true
}
check() { # description, expected text, actual output
  if [[ "$3" == *"$2"* ]]; then echo "PASS  $1  ->  ${3:0:110}"
  else echo "FAIL  $1  ->  expected '$2', got '$3'"; failed=1; fi
}

echo "== every migration, on an empty database"
bash db/test-db.sh create

echo "== same schema as shopdb_full"
describe() { root -e "
  SELECT 'column', table_name, ordinal_position, column_name, column_type, is_nullable, column_default, extra FROM information_schema.columns WHERE table_schema='$1'
  UNION ALL SELECT 'index', table_name, seq_in_index, index_name, column_name, non_unique, is_visible, '' FROM information_schema.statistics WHERE table_schema='$1'
  UNION ALL SELECT 'constraint', table_name, '', constraint_name, constraint_type, enforced, '', '' FROM information_schema.table_constraints WHERE table_schema='$1'
  UNION ALL SELECT 'trigger', event_object_table, '', trigger_name, MD5(action_statement), action_timing, event_manipulation, '' FROM information_schema.triggers WHERE trigger_schema='$1'
  UNION ALL SELECT DISTINCT 'partitions', table_name, '', partition_method, partition_expression, '', '', '' FROM information_schema.partitions WHERE table_schema='$1' AND partition_name IS NOT NULL
  ORDER BY 1,2,4,3,5" | grep -v flyway_schema_history; }
if difference=$(diff <(describe shopdb_full) <(describe shopdb_test)); then echo "PASS  $(describe shopdb_test | wc -l) columns, indexes, constraints and triggers are identical"
else echo "FAIL  they differ (< shopdb_full, > built from the migrations):"; echo "$difference"; failed=1; fi

check "next month can be added to events" "added p2027_07 (up to 2027-08-01)" "$(in_mysql /db/partitions/add-month.sh shopdb_test 2>&1)"

echo "== the application account does its job"
as app "
INSERT INTO tenants (id,name,country_code,created_at) VALUES (1,'Test','PS',NOW());
INSERT INTO stores (id,tenant_id,name,slug,created_at) VALUES (1,1,'Test','test',NOW());
INSERT INTO products (id,tenant_id,store_id,sku,title,category,price,stock_qty,created_at) VALUES (1,1,1,'A','Thobe','Fashion',100,5,NOW());
INSERT INTO users (id,email,password_hash,full_name,role,tenant_id) VALUES (1,'m@example.test','x','Merchant','merchant',1),(2,'c@example.test','x','Customer','customer',NULL);
INSERT INTO customers (id,tenant_id,store_id,user_id,email,first_name,last_name,country_code,created_at) VALUES (1,1,1,2,'c@example.test','C','C','PS',NOW());
INSERT INTO orders (id,tenant_id,store_id,customer_id,order_number,status,channel,currency,subtotal,total,item_count,shipping_country,created_at,updated_at) VALUES (1,1,1,1,'S001-1','pending','web','USD',100,100,1,'PS',NOW(),NOW());"
check "price change is recorded with who did it" '1	merchant	products	100.00	120.00' "$(as app "
SET @app_user_id=1, @app_role='merchant'; UPDATE products SET price=120 WHERE id=1;
SELECT actor_user_id, actor_role, table_name, old_values->>'\$.price', new_values->>'\$.price' FROM audit_log")"
check "checkout's stock change is not repeated in the log" "stock 4, log rows 1" "$(as app "
SET @app_user_id=2, @app_role='customer'; UPDATE products SET stock_qty=stock_qty-1 WHERE id=1;
SELECT CONCAT('stock ',stock_qty,', log rows ',(SELECT COUNT(*) FROM audit_log)) FROM products")"
check "merchant's stock change is recorded" "2" "$(as app "
SET @app_user_id=1, @app_role='merchant'; UPDATE products SET stock_qty=9 WHERE id=1; SELECT COUNT(*) FROM audit_log")"
check "search hears about: new product, new price; not about plain sales" "2" "$(as app "SELECT COUNT(*) FROM search_changes")"
check "search hears about selling out and coming back" "4" "$(as app "
UPDATE products SET stock_qty=0 WHERE id=1; UPDATE products SET stock_qty=7 WHERE id=1; UPDATE products SET stock_qty=6 WHERE id=1; SELECT COUNT(*) FROM search_changes")"
check "search hears about a suspended store" "1	NULL" "$(as app "
UPDATE stores SET status='suspended' WHERE id=1; SELECT store_id, product_id FROM search_changes ORDER BY id DESC LIMIT 1")"
check "a change that is rolled back is not sent" "5" "$(as app "
START TRANSACTION; UPDATE products SET price=1 WHERE id=1; ROLLBACK; SELECT COUNT(*) FROM search_changes")"
check "order status change is recorded" "pending	paid" "$(as app "
UPDATE orders SET status='paid' WHERE id=1; SELECT old_values->>'\$.status', new_values->>'\$.status' FROM audit_log WHERE table_name='orders'")"

echo "== and nothing more"
check "app: stock below zero"                 "ERROR 3819" "$(as app "UPDATE products SET stock_qty=-1 WHERE id=1")"
check "app: merchant without a business"      "ERROR 3819" "$(as app "INSERT INTO users (email,password_hash,full_name,role) VALUES ('x@example.test','x','X','merchant')")"
check "app: order item without its store"     "ERROR 1364" "$(as app "INSERT INTO order_items (tenant_id,order_id,product_id,quantity,unit_price,line_total) VALUES (1,1,1,1,1,1)")"
check "app: DROP TABLE"                       "ERROR 1142" "$(as app "DROP TABLE products")"
check "app: ALTER TABLE"                      "ERROR 1142" "$(as app "ALTER TABLE products ADD x INT")"
check "app: DELETE"                           "ERROR 1142" "$(as app "DELETE FROM orders")"
check "app: rewriting the audit log"          "ERROR 1142" "$(as app "UPDATE audit_log SET actor_user_id=2")"
check "app: CREATE USER"                      "ERROR 1227" "$(as app "CREATE USER x")"
# This table does not exist, so the check is harmless: MySQL answers 1142 only if the right is missing.
check "app: DROP TABLE in shopdb_full"        "ERROR 1142" "$(DB=shopdb_full as app "DROP TABLE no_such_table")"
check "report: reads orders"                  "1"          "$(as shop_report "SELECT COUNT(*) FROM orders")"
check "report: customer emails"               "ERROR 1143" "$(as shop_report "SELECT email FROM customers")"
check "report: users"                         "ERROR 1142" "$(as shop_report "SELECT * FROM users")"
check "report: UPDATE"                        "ERROR 1142" "$(as shop_report "UPDATE orders SET total=0")"

bash db/test-db.sh drop
if [ $failed = 0 ]; then echo "== all passed"; else echo "== FAILED"; exit 1; fi
