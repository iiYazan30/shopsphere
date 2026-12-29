#!/usr/bin/env bash
# Step 18 from start to end: every price is set to zero by mistake while customers keep ordering. The second server is
# restored to the moment before the mistake, and the prices go back to the running shop. Nothing is rolled back there.
# Leaves behind: the test orders, and about 120,000 audit rows. The two merchant edits are undone at the end.
# Build first (cd backend && mvn -q -DskipTests package). Stop Kibana and other backends. Takes about ten minutes.
# Run from the repo root:   bash backup/pitr-demo.sh
set -euo pipefail
API=http://localhost:8083
source backend/speed-lib.sh       # send, sign_in, json, row, and $dir
before=data/pitr/before-$(date +%Y%m%d-%H%M%S).tsv; mkdir -p data/pitr   # the correct prices; outside Git
app=; shopper=; broken=
finish() {
  code=$?
  touch "$dir/stop"
  [ -z "$shopper" ] || wait "$shopper" 2>/dev/null || true
  [ -z "$app" ] || { kill "$app" 2>/dev/null; wait "$app" 2>/dev/null; } || true
  if [ -n "$broken" ]; then
    echo "STOPPED EARLY. Putting the prices back from the saved list $before" >&2
    bash backup/repair-prices.sh --from-file "$before" || echo "THE SHOP STILL HAS WRONG PRICES. Run: bash backup/repair-prices.sh --from-file $before" >&2
  fi
  rm -rf "$dir"; exit $code
}
trap finish EXIT
say() { printf '\n[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
die() { echo "FAIL  $*" >&2; exit 1; }
quiet() { "$@" 2>&1 | { grep -vE "^ *(Container|Volume|Network) " || true; }; }
archive() { MSYS_NO_PATHCONV=1 docker compose exec -T binlog-archive bash /backup/archive.sh "$@" </dev/null; }
now_us() { row "SELECT CAST(UNIX_TIMESTAMP(NOW(6)) * 1000000 AS UNSIGNED)"; }
prices() { row "SELECT id, price FROM products ORDER BY id"; }

order() { # one real order of two products of store 1; its id and total go to the given file when the app said 201
  local product total answer code
  product=$(shuf -n1 "$dir/products")
  send -o /dev/null -X DELETE "$API/api/cart"
  send -o /dev/null -X PUT "$API/api/cart/items/$product?replace=true" -d '{"quantity":1}'
  send -o /dev/null -X PUT "$API/api/cart/items/$edit2" -d '{"quantity":1}'
  total=$(send "$API/api/cart" | json .total) || die "no cart"
  answer=$(send -w '\n%{http_code}' "$API/api/checkout" -H "Idempotency-Key: $(node -p 'crypto.randomUUID()')" \
    -d "{\"paymentMethod\":\"card\",\"expectedTotal\":$total,\"city\":\"Nablus\",\"countryCode\":\"PS\"}") || die "no answer to a checkout"
  code=${answer##*$'\n'}
  if [ "$code" = 201 ]; then node -e 'const o = JSON.parse(process.argv[1]); console.log(o.id + " " + o.total)' "${answer%$'\n'*}" >>"$1"
  else echo "$code" >>"$dir/refused"; fi
}
set_price() { # merchant 1 edits one product of store 1 through the app
  send "$API/api/merchant/stores/1/products/$1" >"$dir/product"
  node -e 'const p = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))
    console.log(JSON.stringify({ title: p.title, category: p.category, price: Number(process.argv[2]), active: p.active }))' "$dir/product" "$2" >"$dir/body"
  [ "$(send -o /dev/null -w '%{http_code}' -X PUT "$API/api/merchant/stores/1/products/$1" --data-binary @- <"$dir/body")" = 200 ] || die "price edit of product $1"
}

say "1. Before: is recovery possible at all?"
archive check
[ "$(row "SELECT COUNT(*) FROM products WHERE price = 0")" = 0 ] || die "some prices are zero already"
SERVER_PORT=8083 java -jar backend/target/shopsphere-backend-0.0.1-SNAPSHOT.jar --spring.profiles.active=demo >"$dir/app.log" 2>&1 &
app=$!
for _ in $(seq 90); do curl -s $API/actuator/health/readiness | grep -q '"UP"' && break; sleep 1; done
curl -s $API/actuator/health/readiness | grep -q '"UP"' || { grep -m5 ERROR "$dir/app.log"; die "the backend did not start"; }
read -r edit1 edit2 < <(row "SELECT id FROM products WHERE store_id = 1 AND is_active = 1 AND stock_qty >= 300 ORDER BY id LIMIT 2" | paste -sd' ')
[ -n "${edit2:-}" ] || die "store 1 has no product with enough stock"
row "SELECT id FROM products WHERE store_id = 1 AND is_active = 1 AND stock_qty >= 50 AND id NOT IN ($edit1, $edit2) ORDER BY RAND() LIMIT 100" >"$dir/products"
[ -s "$dir/products" ] || die "nothing to order"
old1=$(row "SELECT price FROM products WHERE id = $edit1"); old2=$(row "SELECT price FROM products WHERE id = $edit2")
new1=$(node -p "($old1 + 1).toFixed(2)"); new2=$(node -p "($old2 + 5).toFixed(2)")
sign_in merchant1; set_price "$edit1" "$new1"
echo "merchant changed product $edit1 from $old1 to $new1: newer than the backup, only the binary log knows it"
last_order_before=$(row "SELECT MAX(id) FROM orders")
sign_in customer
archive lag 12 >"$dir/lag" & lag=$!
for _ in $(seq 12); do order "$dir/orders-before"; done
wait $lag || { cat "$dir/lag"; exit 1; }
cat "$dir/lag"
prices >"$before"
products=$(row "SELECT COUNT(*) FROM products")
[ "$products" -gt 0 ] && [ "$(wc -l <"$before")" = "$products" ] || die "the correct prices were not saved"
echo "saved $products correct prices, sum $(awk '{s+=$2} END {printf "%.2f", s}' "$before"); $(wc -l <"$dir/orders-before") orders placed so far"

say "2. The mistake: UPDATE products SET price = 0   (the WHERE was forgotten)"
broken=1
mistake_from=$(now_us)
changed=$(row "UPDATE products SET price = 0; SELECT ROW_COUNT()")
echo "$changed products now cost 0"
[ "$changed" = "$products" ] || die "the mistake changed $changed products, not $products"

say "3. The shop stays open: a merchant corrects one price by hand, customers keep ordering"
sign_in merchant1; set_price "$edit2" "$new2"
echo "merchant set product $edit2 (was $old2) to $new2; each order below has it and a product that costs 0"
mkdir "$dir/shopper"
( trap - EXIT; stop=$dir/stop; list=$dir/products; out=$dir/orders-after; refused=$dir/refused
  dir=$dir/shopper; cp "$list" "$dir/products"; sign_in customer
  while [ ! -e "$stop" ]; do order "$out"; [ ! -e "$dir/refused" ] || { cat "$dir/refused" >>"$refused"; rm "$dir/refused"; }; sleep 5; done ) &
shopper=$!

say "4. Recovery starts. Which transaction was it?"
recovery_from=$(now_us)
archive check
found=$(archive find | tail -1)
read -r mistake mistake_at zeroed <<<"$found"
[ "${zeroed:-0}" = "$products" ] && [ "$mistake_at" -ge "$mistake_from" ] || die "the mistake was not found in the archive: $found"
found_at=$(now_us)
echo "transaction $mistake, committed $(date -u -d "@$((mistake_at / 1000000))" +%H:%M:%S) UTC, set $zeroed prices to zero"

say "5. Second server: newest backup, then the binary log up to that transaction"
quiet bash backup/restore.sh --until "$mistake"
restored_at=$(now_us)

say "6. The right prices go back to the running shop"
bash backup/repair-prices.sh "$mistake"
[ "$(row "SELECT COUNT(*) FROM products WHERE price = 0")" = 0 ] || die "some prices are still zero"
repaired_at=$(now_us)
during=$(wc -l <"$dir/orders-after")
echo "waiting for search to hear about it"
for _ in $(seq 300); do waiting=$(row "SELECT COUNT(*) FROM search_changes"); [ "$waiting" = 0 ] && break; sleep 1; done
search_at=$(now_us)
sleep 6; touch "$dir/stop"; wait $shopper || die "the shopper stopped with an error"; shopper=

say "7. Check"
prices >"$dir/after"
[ "$(wc -l <"$dir/after")" = "$products" ] || die "price list after the repair is incomplete"
awk -v id="$edit2" -v price="$new2" 'BEGIN { OFS = "\t" } $1 == id { $2 = price; n++ } { print $1, $2 } END { exit n != 1 }' "$before" >"$dir/expected" || die "edited product missing"
diff "$dir/expected" "$dir/after" >"$dir/diff" || { head "$dir/diff"; die "prices differ"; }
broken=
echo "PASS  all $products prices are the saved ones, except product $edit2, which keeps the merchant's later $new2"
[ "$(awk -v id="$edit1" '$1 == id {print $2}' "$dir/after")" = "$new1" ] || die "the edit before the mistake was lost"
echo "PASS  product $edit1 has $new1, the price changed after the backup, not the backup's $old1"

[ "$during" -gt 0 ] || die "no order was placed between the mistake and the repair"
sort -n "$dir/orders-before" "$dir/orders-after" >"$dir/said"
row "SELECT CONCAT(o.id, ' ', o.total) FROM orders o JOIN payments p ON p.order_id = o.id AND p.amount = o.total
     WHERE o.id > $last_order_before AND EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id) ORDER BY o.id" >"$dir/stored"
awk '{printf "%s %.2f\n", $1, $2}' "$dir/said" >"$dir/said2"; awk '{printf "%s %.2f\n", $1, $2}' "$dir/stored" >"$dir/stored2"
[ "$(row "SELECT COUNT(*) FROM orders WHERE id > $last_order_before")" = "$(wc -l <"$dir/said")" ] || die "the order counts differ"
diff "$dir/said2" "$dir/stored2" || die "orders differ (< confirmed to the customer, > in the database)"
after=$(wc -l <"$dir/orders-after")
echo "PASS  all $(wc -l <"$dir/said") orders the app confirmed are there with lines, payment and the same total:"
echo "      $(wc -l <"$dir/orders-before") before the mistake, $after after it ($during while prices were wrong), ids $(sort -n "$dir/orders-after" | head -1 | cut -d' ' -f1) to $(sort -n "$dir/orders-after" | tail -1 | cut -d' ' -f1)"
echo "      other answers to a checkout: $([ -e "$dir/refused" ] && sort "$dir/refused" | uniq -c | paste -sd, || echo none)"
cheap=$(row "SELECT COUNT(DISTINCT order_id) FROM order_items WHERE order_id > $last_order_before AND unit_price = 0")
[ "$cheap" -gt 0 ] || die "no order has a product at price 0, so the shop was not really selling meanwhile"
echo "NOTE  $cheap of them have a product at price 0. They stay as the customer confirmed them; the owner decides about those."

say "8. Numbers"
seconds() { awk -v a="$1" -v b="$2" 'BEGIN { printf "%.0f s", (b - a) / 1e6 }'; }
echo "RPO, this mistake         0 transactions lost: the second server holds everything before it, the first was never rolled back"
echo "RPO, first server lost    $(cat "$dir/lag")"
echo "RTO, start to repaired    $(seconds "$recovery_from" "$repaired_at")"
echo "  finding the transaction $(seconds "$recovery_from" "$found_at")"
echo "  second server restored  $(seconds "$found_at" "$restored_at")"
echo "  prices back in the shop $(seconds "$restored_at" "$repaired_at")"
echo "prices were wrong for     $(seconds "$mistake_at" "$repaired_at")   (nobody had to notice it here; in real life, add that time)"
[ "$waiting" = 0 ] && echo "search index caught up    $(seconds "$repaired_at" "$search_at") after the repair" || echo "search index still had $waiting changes waiting after 300 s"

sign_in merchant1
for edit in "$edit1 $new1 $old1" "$edit2 $new2 $old2"; do
  read -r id ours old <<<"$edit"
  [ "$(row "SELECT price FROM products WHERE id = $id")" = "$ours" ] && set_price "$id" "$old" || echo "product $id was edited by somebody else meanwhile: left alone"
done
echo "the two merchant edits are undone, so the prices are as they were before this script"
quiet docker compose --profile second stop mysql2
say "PASSED"
