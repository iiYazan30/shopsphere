# Shared by speed-check.sh and merchant-speed-check.sh.
API=${API:-http://localhost:8081}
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

sign_in() { # name of a demo account
  : > "$dir/cookies"
  send -o /dev/null "$API/api/auth/me"
  send -o /dev/null "$API/api/auth/login" -d "{\"email\":\"$1@demo.test\",\"password\":\"$PASSWORD\"}"
}
finish() { [ $failed = 0 ] && echo "== every request under $LIMIT_MS ms" || { echo "== SOMETHING IS WRONG"; exit 1; }; }
