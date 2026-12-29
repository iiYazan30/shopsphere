#!/usr/bin/env bash
# Times every shopping request on the full data, for the biggest store and a small one. Fails if any takes over 1 second.
# Start the backend with the demo profile first (see backend/README.md), then from the repo root:
#   bash backend/speed-check.sh
set -euo pipefail
API=${API:-http://localhost:8081}
LIMIT_MS=${LIMIT_MS:-1000}
RUNS=${RUNS:-10}
PASSWORD=$(grep '^DEMO_PASSWORD=' .env | cut -d= -f2 | tr -d '\r')
dir=$(mktemp -d); trap 'rm -rf "$dir"' EXIT
failed=0; : > "$dir/cookies"
token() { awk '$6 == "XSRF-TOKEN" {print $7}' "$dir/cookies"; }
send() { curl -s -b "$dir/cookies" -c "$dir/cookies" -H "X-XSRF-TOKEN: $(token)" -H 'Content-Type: application/json' "$@"; }
json() { node -pe "JSON.parse(require('fs').readFileSync(0,'utf8'))$1"; }
row() { MSYS_NO_PATHCONV=1 docker compose exec -T mysql bash -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N shopdb_full -e "$1"' _ "$1" </dev/null | tr -d '\r'; }

time_it() { # description, curl arguments...
  local what=$1; shift
  for _ in $(seq "$RUNS"); do send -o /dev/null -w '%{http_code} %{time_total} %{size_download}\n' "$@"; done |
    awk -v what="$what" -v limit="$LIMIT_MS" '
      { ms[NR] = $2 * 1000; if ($2 * 1000 > worst) worst = $2 * 1000; if ($1 != 200) bad = $1; size = $3 }
      END { first = ms[1]; n = asort_(ms, NR); verdict = bad ? "HTTP " bad : worst > limit ? "SLOW" : "ok"
            printf "%-8s %-52s first %4.0f   median %4.0f   slowest %4.0f ms   %5.1f KB\n", verdict, what, first, ms[int((NR + 1) / 2)], worst, size / 1024
            exit verdict != "ok" }
      function asort_(a, n,  i, j, t) { for (i = 2; i <= n; i++) for (j = i; j > 1 && a[j] < a[j-1]; j--) { t = a[j]; a[j] = a[j-1]; a[j-1] = t }; return n }' ||
    failed=1
}

send -o /dev/null "$API/api/auth/me"
send -o /dev/null "$API/api/auth/login" -d "{\"email\":\"customer@demo.test\",\"password\":\"$PASSWORD\"}"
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
[ $failed = 0 ] && echo "== every request under $LIMIT_MS ms" || { echo "== SOMETHING IS WRONG"; exit 1; }
