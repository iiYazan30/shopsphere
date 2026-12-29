#!/usr/bin/env bash
# Shows on the full data that one merchant cannot reach another. Start the backend with the demo profile first
# (see backend/README.md), then from the repo root:   bash backend/isolation-demo.sh
set -euo pipefail
API=${API:-http://localhost:8081}
PASSWORD=$(grep '^DEMO_PASSWORD=' .env | cut -d= -f2 | tr -d '\r')
dir=$(mktemp -d); trap 'rm -rf "$dir"' EXIT
failed=0

sign_in() { # name
  curl -s -o /dev/null -c "$dir/$1" "$API/api/auth/me"
  curl -s -o /dev/null -D "$dir/$1.headers" -b "$dir/$1" -c "$dir/$1" "$API/api/auth/login" \
    -H "X-XSRF-TOKEN: $(token "$1")" -H 'Content-Type: application/json' \
    -d "{\"email\":\"$1@demo.test\",\"password\":\"$PASSWORD\"}"
}
token() { awk '$6 == "XSRF-TOKEN" {print $7}' "$dir/$1"; }
check() { # expected status, who, what it shows, path
  local out; out=$(curl -s -o /dev/null -w '%{http_code} %{time_total}' ${2:+-b "$dir/$2"} "$API$4")
  local verdict=ok; [ "${out% *}" = "$1" ] || { verdict=WRONG; failed=1; }
  printf '%-6s %-10s %-45s %-44s %s  %4.0f ms\n' "$verdict" "${2:-guest}" "$3" "$4" "${out% *}" "$(awk "BEGIN{print ${out#* }*1000}")"
}
row() { MSYS_NO_PATHCONV=1 docker compose exec -T mysql bash -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N shopdb_full -e "$1"' _ "$1" </dev/null | tr -d '\r'; }

mine_order=$(row "SELECT MAX(id) FROM orders WHERE store_id=1"); other_order=$(row "SELECT MAX(id) FROM orders WHERE store_id=2")
mine_product=$(row "SELECT MIN(id) FROM products WHERE store_id=1"); other_product=$(row "SELECT MIN(id) FROM products WHERE store_id=2")
for who in merchant1 merchant2 customer admin; do sign_in $who; done

S=/api/merchant/stores
check 200 merchant1 "their stores"                       $S
check 200 merchant1 "their store"                        $S/1
check 200 merchant1 "their second store"                 $S/181
check 200 merchant1 "their product"                      $S/1/products/$mine_product
check 200 merchant1 "their order"                        $S/1/orders/$mine_order
check 404 merchant1 "store of merchant 2"                $S/2
check 404 merchant1 "order of merchant 2 in their store" $S/2/orders/$other_order
check 404 merchant1 "order of merchant 2, own store id"  $S/1/orders/$other_order
check 404 merchant1 "product of merchant 2, own store id" $S/1/products/$other_product
check 404 merchant1 "a store that does not exist"        $S/999999
check 200 merchant2 "the same order, by its owner"       $S/2/orders/$other_order
check 403 customer  "a customer opens merchant pages"    $S
check 403 merchant1 "a merchant opens admin pages"       /api/admin/stores
check 200 admin     "the admin opens them"               /api/admin/stores
check 401 ""        "no sign-in"                         $S

if grep -i '^set-cookie: SESSION=.*HttpOnly.*SameSite=Lax' "$dir/merchant1.headers" >/dev/null; then
  echo "ok     the session cookie is HttpOnly and SameSite=Lax"
else echo "WRONG  session cookie flags"; failed=1; fi
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST -b "$dir/merchant1" -H "X-XSRF-TOKEN: $(token merchant1)" "$API/api/auth/logout")
[ "$code" = 204 ] && echo "ok     merchant1 signs out: 204" || { echo "WRONG  sign out: $code"; failed=1; }
check 401 merchant1 "the old cookie after signing out"   $S
[ $failed = 0 ] && echo "== all as expected" || { echo "== SOMETHING IS WRONG"; exit 1; }
