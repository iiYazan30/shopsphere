#!/usr/bin/env bash
# Creates the four limited accounts and resets their rights. Runs inside the mysql container.
#   accounts.sh create               before migrating: the accounts, and the migrator's rights
#   accounts.sh grant DB [DB...]     after migrating: table rights of the application and of reports
# Table rights need the tables to exist, which is why there are two parts.
set -euo pipefail
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
: "${APP_DB_PASSWORD:?}" "${MIGRATOR_DB_PASSWORD:?}" "${REPORT_DB_PASSWORD:?}" "${BACKUP_DB_PASSWORD:?}"
sql() { mysql -uroot "$@"; }

case "${1:-}" in
create)
  sql <<SQL
CREATE USER IF NOT EXISTS 'app'@'%', 'shop_migrator'@'%', 'shop_report'@'%', 'shop_backup'@'%';
ALTER USER 'app'@'%' IDENTIFIED BY '$APP_DB_PASSWORD',
           'shop_migrator'@'%' IDENTIFIED BY '$MIGRATOR_DB_PASSWORD',
           'shop_report'@'%' IDENTIFIED BY '$REPORT_DB_PASSWORD',
           'shop_backup'@'%' IDENTIFIED BY '$BACKUP_DB_PASSWORD';
-- Copies files and the binary log. Cannot read the shop's tables with SELECT.
GRANT BACKUP_ADMIN, PROCESS, RELOAD, LOCK TABLES, REPLICATION CLIENT, REPLICATION SLAVE ON *.* TO 'shop_backup'@'%';
GRANT SELECT ON performance_schema.log_status TO 'shop_backup'@'%';
GRANT SELECT ON performance_schema.keyring_component_status TO 'shop_backup'@'%';
GRANT SELECT ON performance_schema.replication_group_members TO 'shop_backup'@'%';
-- Changes structure. Used only while migrating.
GRANT ALL ON shopdb_full.* TO 'shop_migrator'@'%';
GRANT ALL ON shopdb_test.* TO 'shop_migrator'@'%';
SQL
  ;;
grant)
  shift
  {
    echo "REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'app'@'%', 'shop_report'@'%';"
    for db in "$@"; do cat <<SQL
-- The web application: rows only, never structure, and no DELETE except in the search queue (things are deactivated instead).
GRANT SELECT, INSERT, UPDATE ON $db.tenants   TO 'app'@'%';
GRANT SELECT, INSERT, UPDATE ON $db.users     TO 'app'@'%';
GRANT SELECT, INSERT, UPDATE ON $db.stores    TO 'app'@'%';
GRANT SELECT, INSERT, UPDATE ON $db.products  TO 'app'@'%';
GRANT SELECT, INSERT, UPDATE ON $db.customers TO 'app'@'%';
GRANT SELECT, INSERT, UPDATE ON $db.orders    TO 'app'@'%';
GRANT SELECT, INSERT, UPDATE ON $db.payments  TO 'app'@'%';
GRANT SELECT, INSERT, UPDATE ON $db.checkout_requests TO 'app'@'%';
GRANT SELECT, DELETE ON $db.search_changes TO 'app'@'%';
GRANT SELECT, INSERT ON $db.order_items TO 'app'@'%';
GRANT SELECT, INSERT ON $db.events      TO 'app'@'%';
GRANT SELECT ON $db.audit_log TO 'app'@'%';
-- Reports: read only, without names, emails, phones or password hashes.
GRANT SELECT ON $db.tenants     TO 'shop_report'@'%';
GRANT SELECT ON $db.stores      TO 'shop_report'@'%';
GRANT SELECT ON $db.products    TO 'shop_report'@'%';
GRANT SELECT ON $db.orders      TO 'shop_report'@'%';
GRANT SELECT ON $db.order_items TO 'shop_report'@'%';
GRANT SELECT ON $db.payments    TO 'shop_report'@'%';
GRANT SELECT ON $db.events      TO 'shop_report'@'%';
GRANT SELECT (id, tenant_id, store_id, city, country_code, created_at) ON $db.customers TO 'shop_report'@'%';
SQL
    done
  } | sql
  ;;
*) echo "usage: accounts.sh create | grant DB..." >&2; exit 2 ;;
esac
