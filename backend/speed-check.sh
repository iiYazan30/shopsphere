#!/usr/bin/env bash
# Times every shopping request on the full data, for the biggest store and a small one. Fails if any takes over 1 second.
# Start the backend with the demo profile first (see backend/README.md), then from the repo root:
#   bash backend/speed-check.sh
set -euo pipefail
source backend/speed-lib.sh
LIMIT_MS=${LIMIT_MS:-1000}

sign_in customer
big=$(row "SELECT slug FROM stores WHERE id=1"); small=$(row "SELECT slug FROM stores WHERE id=190")
read -r p1 p2 < <(row "SELECT id FROM products WHERE store_id=1 AND is_active=1 AND stock_qty>=5 ORDER BY id LIMIT 2" | paste -sd' ')

time_it "stores"                                   "$API/api/stores"
time_it "categories"                               "$API/api/categories"
for store in "$big" "$small"; do
  time_it "store ${store:0:30}"                    "$API/api/stores/$store"
  time_it "  its products, newest"                 "$API/api/stores/$store/products"
  time_it "  one category, cheapest first"         "$API/api/stores/$store/products?category=Home&sort=price_asc"
done
time_it "whole market, newest"                     "$API/api/products"
time_it "whole market, one category, dearest"      "$API/api/products?category=Garden&sort=price_desc"
next=$(send "$API/api/products?sort=price_asc&limit=100" | json .nextCursor)
time_it "whole market, cheapest first, second page" "$API/api/products?sort=price_asc&limit=100&cursor=$next"
time_it "one product"                              "$API/api/products/$p1"

time_it "my orders (3,892 of them), first page"    "$API/api/my/orders"
cursor=
for _ in $(seq 20); do cursor=$(send "$API/api/my/orders?limit=100${cursor:+&cursor=$cursor}" | json .nextCursor); done
time_it "my orders, page 21 of 100"                "$API/api/my/orders?limit=100&cursor=$cursor"
order=$(send "$API/api/my/orders?limit=1" | json .items[0].id)
time_it "one of my orders"                         "$API/api/my/orders/$order"

send -o /dev/null -X DELETE "$API/api/cart"
time_it "put a product in the cart"                -X PUT "$API/api/cart/items/$p1" -d '{"quantity":2}'
time_it "put another"                              -X PUT "$API/api/cart/items/$p2" -d '{"quantity":1}'
time_it "the cart"                                 "$API/api/cart"
if [ "${CHECKOUT:-0}" = 1 ]; then # places 5 real orders, so only when asked
  for _ in 1 2 3 4 5; do
    send -o /dev/null -X PUT "$API/api/cart/items/$p1" -d "{\"quantity\":1}"
    total=$(send "$API/api/cart" | json .total)
    send -o /dev/null -w "checkout with 2 products: %{http_code} %{time_total} s\n" "$API/api/checkout" -H "Idempotency-Key: $(node -p "crypto.randomUUID()")" \
      -d "{\"paymentMethod\":\"card\",\"expectedTotal\":$total,\"city\":\"Nablus\",\"countryCode\":\"PS\"}"
    send -o /dev/null -X PUT "$API/api/cart/items/$p2" -d "{\"quantity\":1}"
  done
fi
send -o /dev/null -X DELETE "$API/api/cart"
finish
