#!/usr/bin/env bash
# Search on the full data: times every kind of search (fails over 2 seconds), then edits a product as its merchant and
# measures how long search takes to know, with Elasticsearch running and after it was down. Restores the product.
# Start the backend with the demo profile first, then from the repo root:   bash backend/search-check.sh
set -euo pipefail
source backend/speed-lib.sh
LIMIT_MS=${LIMIT_MS:-2000}
now() { date +%s%3N; }

echo "== speed"
status() { sign_in admin; send "$API/api/admin/search"; echo; }
status
S="$API/api/search"
time_it "one word"                                   "$S?q=mug"
time_it "two words"                                  "$S?q=leather%20bag"
time_it "a typo"                                     "$S?q=lether%20bag"
time_it "the beginning of a word"                    "$S?q=bamb"
time_it "a word in thousands of products, 48 of them" "$S?q=home&limit=48"
time_it "category, currency, price range, in stock"  "$S?q=bag&category=Sports&currency=USD&minPrice=10&maxPrice=200&inStock=true"
time_it "cheapest first"                             "$S?q=bag&currency=USD&sort=price_asc"
cursor=
for _ in 1 2 3 4 5; do cursor=$(send "$S?q=home&limit=48${cursor:+&cursor=$cursor}" | json .nextCursor); done
time_it "page 6"                                     "$S?q=home&limit=48&cursor=$cursor"
time_it "nothing found"                              "$S?q=zzzzqqqq"

echo "== an edit reaches search"
sign_in merchant1
id=$(row "SELECT id FROM products WHERE store_id=1 AND is_active=1 ORDER BY id LIMIT 1")
P="$API/api/merchant/stores/1/products/$id"
original=$(send "$P" | node -pe 'const p=JSON.parse(require("fs").readFileSync(0));JSON.stringify({title:p.title,category:p.category,price:p.price,active:p.active})')
retitle() { send -f -o /dev/null -X PUT "$P" -d "$(node -pe 'JSON.stringify({...JSON.parse(process.argv[1]),title:process.argv[2]})' "$original" "$1")"; }
trap 'docker compose start elasticsearch >/dev/null 2>&1; send -f -o /dev/null -X PUT "$P" -d "$original" && echo "product $id restored"; rm -rf "${dir:?}"' EXIT
wait_for() { # word, seconds
  local start; start=$(now)
  until [ "$(send "$S?q=$1" | json .total)" = 1 ]; do
    (( $(now) - start < $2 * 1000 )) || { echo "FAIL  '$1' not found after $2 s"; exit 1; }
    sleep 0.1
  done
  echo "PASS  '$1' found after $(( $(now) - start )) ms"
}
retitle "Quillwort Basket"; wait_for quillwort 10

echo "== Elasticsearch is down"
docker compose stop elasticsearch >/dev/null 2>&1
retitle "Saxifrage Basket"; echo "PASS  the merchant can still edit"
code=$(send -o /dev/null -w '%{http_code}' "$S?q=mug"); [ "$code" = 503 ] && echo "PASS  search answers 503" || { echo "FAIL  search answered $code"; exit 1; }
code=$(send -o /dev/null -w '%{http_code}' "$API/api/products"); [ "$code" = 200 ] && echo "PASS  the catalogue still answers" || { echo "FAIL  catalogue $code"; exit 1; }
echo "changes waiting: $(row "SELECT COUNT(*) FROM search_changes")"
docker compose up -d --wait elasticsearch >/dev/null 2>&1
wait_for saxifrage 30
status
finish
