#!/usr/bin/env bash
# Draws the ERD (Mermaid) from the live schema. Run from the repo root:   bash db/erd.sh > docs/erd.md
set -euo pipefail
export MSYS_NO_PATHCONV=1
sql() { docker compose exec -T mysql bash -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N -r shopdb_full -e "$1"' _ "$1" </dev/null; }
cat <<'MD'
# Entity relationship diagram

Generated from the live schema by `db/erd.sh`; the full DDL is in [`db/migration/`](../db/migration).
Solid lines are foreign keys the database enforces. Dashed lines are references it does not enforce:
`tenant_id` and `order_items.store_id` are copies that keep each store's data together, and `events` is an
append-only log without foreign keys. `search_changes` is a queue that empties itself, so it has none either.

```mermaid
erDiagram
MD
# A nullable foreign key means the child may have no parent (|o), otherwise exactly one (||).
sql "SELECT CONCAT('  ', k.referenced_table_name, IF(c.is_nullable='YES',' |o',' ||'), '--o{ ', k.table_name, ' : \"', k.column_name, '\"')
     FROM information_schema.key_column_usage k
     JOIN information_schema.columns c USING (table_schema, table_name, column_name)
     WHERE k.table_schema='shopdb_full' AND k.referenced_table_name IS NOT NULL ORDER BY k.referenced_table_name, k.table_name"
cat <<'MD'
  stores ||..o{ order_items : "store_id"
  stores ||..o{ events : "store_id"
  customers |o..o{ events : "customer_id"
  products |o..o{ events : "product_id"
  orders |o..o{ events : "order_id"
  users |o..o{ audit_log : "actor_user_id"
  stores ||..o{ search_changes : "store_id"
  products |o..o{ search_changes : "product_id"
MD
sql "SET SESSION group_concat_max_len=100000;
     SELECT CONCAT('  ', c.table_name, ' {\n', GROUP_CONCAT('    ', c.data_type, ' ', c.column_name,
         CASE WHEN c.column_key='PRI' THEN ' PK'
              WHEN EXISTS (SELECT 1 FROM information_schema.key_column_usage k WHERE k.table_schema=c.table_schema AND k.table_name=c.table_name
                           AND k.column_name=c.column_name AND k.referenced_table_name IS NOT NULL) THEN ' FK'
              WHEN c.column_key='UNI' THEN ' UK' ELSE '' END,
         IF(c.is_nullable='YES',' \"optional\"','') ORDER BY c.ordinal_position SEPARATOR '\n'), '\n  }')
     FROM information_schema.columns c WHERE c.table_schema='shopdb_full' AND c.table_name <> 'flyway_schema_history'
     GROUP BY c.table_name ORDER BY c.table_name"
echo '```'
