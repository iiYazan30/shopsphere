#!/usr/bin/env bash
# Step 17 from start to end: full backup, changes, daily backup, more changes, restore on the second server, compare.
# Changes the price of product 1 three times and puts it back. Stop the backend first; takes about ten minutes.
# Run from the repo root:   bash backup/restore-demo.sh [--keep-full]     (uses the full backup that exists)
set -euo pipefail
export MSYS_NO_PATHCONV=1
sql() { docker compose exec -T mysql sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N shopdb_full -e "$1"' _ "$1" </dev/null; }
quiet() { "$@" 2>&1 | { grep -vE "^ (Container|Volume|Network) " || true; }; }
[ "${1:-}" = --keep-full ] || quiet bash backup/backup.sh full
price=$(sql "SELECT price FROM products WHERE id=1")
sql "UPDATE products SET price=price+1 WHERE id=1"
quiet bash backup/backup.sh daily
sql "UPDATE products SET price=price+1 WHERE id=1"          # only the binary log knows about these two
sql "UPDATE products SET price=$price WHERE id=1"
sleep 2
quiet bash backup/restore.sh
bash backup/compare.sh
