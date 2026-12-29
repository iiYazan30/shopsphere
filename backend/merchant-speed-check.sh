#!/usr/bin/env bash
# Times the merchant's and the admin's pages on the full data, for the biggest store (12% of all orders) and a small
# one. Fails if any takes over 2 seconds. Changes nothing. Start the backend with the demo profile first, then from
# the repo root:   bash backend/merchant-speed-check.sh
set -euo pipefail
source backend/speed-lib.sh
LIMIT_MS=${LIMIT_MS:-2000}

sign_in merchant1
for store in 1 181; do
  base=$API/api/merchant/stores/$store
  echo "store $store"
  time_it "  dashboard, 30 days"                   "$base/dashboard"
  time_it "  dashboard, 90 days"                   "$base/dashboard?days=90"
  time_it "  orders, newest"                       "$base/orders"
  next=$(send "$base/orders?limit=100" | json .nextCursor)
  time_it "  orders, second page of 100"           "$base/orders?limit=100&cursor=$next"
  time_it "  orders waiting (pending)"             "$base/orders?status=pending"
  time_it "  refunded orders"                      "$base/orders?status=refunded"
  order=$(send "$base/orders?limit=1" | json .items[0].id)
  time_it "  one order"                            "$base/orders/$order"
  time_it "  products"                             "$base/products"
  time_it "  products running out"                 "$base/products?lowStock=true"
done
sign_in admin
echo "admin"
time_it "  stores"                                 "$API/api/admin/stores"
time_it "  suspended stores, by name"              "$API/api/admin/stores?status=suspended&q=market"
finish
