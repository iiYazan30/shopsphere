# The scenes

Commands are for **Git Bash, in the repository folder**. Start with [CHECKLIST.md](CHECKLIST.md): each block needs different
servers. Text in ⟨brackets⟩ is a number to read from your screen.

| # | Scene | Speaker | Time | Ends at | Block |
|--:|---|:-:|--:|--:|:-:|
| 1 | The project and its size | 1 | 0:45 | 0:45 | A |
| 2 | A shopper buys | 2 | 1:40 | 2:25 | A |
| 3 | A merchant manages a store | 2 | 1:10 | 3:35 | A |
| 4 | One store cannot reach another | 2 | 0:40 | 4:15 | A |
| 5 | Every request timed | 1 | 0:20 | 4:35 | A |
| 6 | Schema and ERD | 1 | 0:40 | 5:15 | A |
| 7 | T01: the slowest queries | 1 | 1:10 | 6:25 | A |
| 8 | T02: indexes and their cost | 1 | 1:05 | 7:30 | A |
| 9 | T06: partitions | 1 | 1:00 | 8:30 | A |
| 10 | T04, T05: transactions and deadlocks | 2 | 1:20 | 9:50 | A |
| 11 | T07: the backup schedule | 3 | 0:50 | 10:40 | B |
| 12 | T07: a mistake, and the way back | 3 | 1:30 | 12:10 | B |
| 13 | T08: the replica | 3 | 0:50 | 13:00 | B |
| 14 | T09: Kibana and an alert | 3 | 1:10 | 14:10 | C |
| 15 | Limits and end | 3 | 0:15 | 14:25 | C |

---

## Scene 1. The project and its size (Speaker 1, 0:45)

**On screen:** the shop wall, <http://localhost:5173>, for 25 seconds. Move the mouse slowly over a few shelves: each one lights up.
Start the command in the terminal **before** you speak, then switch to its result.

```sh
docker compose exec -T mysql sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -t shopdb_full' < video/counts.sql
```

**Say:**
> Hello, we are group eight, and this is ShopSphere: one website with two hundred independent stores, in one MySQL database.
> The front page is a shop wall. Each of the twelve shelves is a category. This wall is a computer-generated picture.
>
> Now we count the rows live. We have ⟨six million⟩ orders and ⟨forty-four million⟩ events, about seventy-two million rows
> in all tables. Everything you will see runs on this full data, on one computer.

**Expect:** 200 stores, 60,001 products, 43,999,992 events, and a little over 6,000,000 orders, because our tests added some.
Source: [verify.txt](../evidence/02-load/verify.txt).
**If it fails:** "service is not running": `docker compose up -d --wait`.
**Cut:** the wait for the count, if you see it. It took 33 s the first time, then 18 s, then 6 s.

**ملاحظة:** شغّلوا أمر العدّ مرة قبل التسجيل، لأن أول مرة أبطأ بكثير. الحيط صورة مولّدة بالكمبيوتر، احكوها زي ما هي مكتوبة.

---

## Scene 2. A shopper buys (Speaker 2, 1:40)

**On screen:** the shopper's Chrome, signed in as `customer@demo.test`, cart empty, on the shop wall. The header
shows **My orders** and **Cart (0)**; no account name is shown. The Network panel is open at the
bottom, with the filter **Fetch/XHR**.

1. Click the lamp on the **Home** shelf. The camera moves in, and the category page opens.
2. Click **Shop wall** in the header, beside **All products** and **All stores**.
3. Type `mu` in the search box. The Home shelf lights up. Click the suggestion **Mug**, "in Home".
4. On the left: tick **In stock only**, then **Currency** → `ILS`. Then **Sort by** → **Price, low to high**.
5. Press **+** on the second product. The notice "Added to your cart" opens. Press **Checkout** in it.
6. City `Nablus`, Country **Palestine**, keep the card. Press **Place order**. Point at the `checkout` line in the Network panel.
7. Press **My orders**.

**Say:**
> I am a shopper. I click the lamp, and the Home shelf opens, with its products from the database. The Network panel shows the
> time of every request. Our target is one second for a page, and two for search.
>
> "Shop wall" always brings me back. Now I type two letters. The right shelf lights up, and the shop suggests "Mug".
> Elasticsearch finds the products, but the price and the stock come from MySQL, so they are never old.
>
> I want mugs that are in stock, in shekels, cheapest first. Every filter is shown here, and one click removes it.
>
> I add one to the cart, and go to checkout. City, country, and a simulated card. Place order. The checkout request took
> ⟨seventy-five⟩ milliseconds.
>
> And these are my orders. This customer has almost four thousand, and the new one is on top.

**Expect:** heading `Results for "Mug"`, three chips (Home, In stock only, ILS), "Thank you. Your order is placed.", then the new
order on top. Slowest in the browser, built site: wall 305 ms, category 571 ms, search 505 ms, My orders 649 ms. The checkout request
alone: 74.7 ms.
Source: [wall](../evidence/24-shop-wall/speed-build.txt), [pages](../evidence/26-polish/speed.txt),
[checkout request](../evidence/22-speed/after.txt), [3,892 orders](../evidence/11-checkout/speed-check.txt).
**If it fails:** the shop says the cart holds another store: empty it. "Price, low to high" is grey: choose the currency first.
Search is unavailable: check that `elasticsearch` is healthy.

**ملاحظة:** كل تسجيل بيضيف طلب حقيقي على القاعدة، وهاد عادي. أول طلب بعد تشغيل الـ backend بيكون أبطأ، فاعملوا طلب واحد قبل التسجيل.

---

## Scene 3. A merchant manages a store (Speaker 2, 1:10)

**On screen:** the merchant's Chrome, signed out, at <http://localhost:5173/signin>. The Network panel is open.

1. Sign in as `merchant1@demo.test`. The overview opens, and the header shows **My stores** and no search box. Point at the total, the chart and the `dashboard` line in Network.
2. Open <http://localhost:5173/merchant/1/products/1>. Change **Title** to `Quillwort Seeds Pack`, press **Save**.
3. Scroll to **Stock**. It says "In stock: 0". Quantity `5`, press **Add**.
4. In the shopper's Chrome, search for `quillwort` and press Enter.

**Say:**
> Now I am a merchant. I sign in, and I see only my own store: the sales of the last thirty days, the best sellers, and what is
> running low. This store has seven hundred thousand orders, and the dashboard request took ⟨four hundred⟩ milliseconds. The
> target is two seconds.
>
> This product is sold out. I change its name to "Quillwort Seeds Pack", and save. Then I add five pieces to the stock.
>
> Back to the shopper. I search for "quillwort", and it is already there, in stock. A trigger writes every product change into a
> queue, in the same transaction. A worker sends it to Elasticsearch, so no change is forgotten.

**Expect:** "Saved.", "In stock: 5", and the product in the search result. The dashboard request took up to 400.2 ms; an edit reached
search after 371 ms. The 30-day numbers get smaller every day, because the data ends on 27 December.
Source: [after.txt](../evidence/22-speed/after.txt), [search-check.txt](../evidence/10-search/search-check.txt),
[719,310 orders](../evidence/02-load/verify.txt).
**If it fails:** not found yet: wait two seconds and search again. After the scene, **put the old title back and take away 5**.
**Not tried yet:** saving the name and the stock, and the search after it, because they change data. Try them in the rehearsal.

**ملاحظة:** الاسم الأصلي `Travel Steel Seeds Pack` والمخزون 0. رجّعوهم بعد المشهد. كلمة السر بتطلع نقاط، بس ما تفتحوا ملف `.env` وقت التسجيل.

---

## Scene 4. One store cannot reach another (Speaker 2, 0:40)

**On screen:** the terminal, then the merchant's browser console (still merchant 1: the header shows **My stores**).

```sh
bash backend/isolation-demo.sh
```

Then paste this in the browser console. It tries to change the stock of a product of merchant 2:

```js
fetch('/api/merchant/stores/2/products/2544/stock', {method: 'PATCH', headers: {'Content-Type': 'application/json', 'X-XSRF-TOKEN': decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]+)/)[1])}, body: '{"change":-1}'}).then(r => console.log(r.status))
```

**Say:**
> Can this merchant reach another store? Merchant one opens their own order: two hundred, OK. Merchant one opens an order
> of merchant two: four-oh-four, not found. The real owner opens the same order: OK.
>
> Now a write. I try to change the stock of the other store. Also four-oh-four. The merchant's identity comes from the session,
> never from the address, and we do not even say that the product exists.

**Expect:** every line starts with `ok`, the last line is `== all as expected`; the console prints `404`.
Source: [isolation-demo.txt](../evidence/08-auth/isolation-demo.txt). The write is covered by the test `EveryEndpointIsolationTest`, and
the console line answered 404 in Chrome on 31 December.
**If it fails:** `WRONG` on every line: the backend is off. 401 or 403 in the
console: sign in as merchant 1 again.

**ملاحظة:** أول مرة بتلصقوا بالـ console المتصفح بيطلب تكتبوا `allow pasting`. اعملوها قبل التسجيل.

---

## Scene 5. Every request timed (Speaker 1, 0:20)

```sh
bash backend/speed-check.sh
```

**Say:**
> This script sends every shopping request ten times, on the biggest store and on a small one. It fails if one of them takes
> more than a second. Last line: every request is under one second.

**Expect:** `== every request under 1000 ms`. It takes about 20 seconds. In the saved run the slowest was 437 ms.
Source: [speed-check.txt](../evidence/11-checkout/speed-check.txt), [backend/README.md](../backend/README.md).
**If it fails:** `SLOW` on a first request: something else is running. Close it, run once to warm up, record again. Say so if asked.

**ملاحظة:** شغّلوا الأمر أول ما تبلشوا تحكوا، لأنه بياخد تقريبًا كل وقت المشهد.

---

## Scene 6. Schema and ERD (Speaker 1, 0:40)

**On screen:** the ERD, page 2 of [the report](../report/DB102-Final-08-ShopSphere.pdf), full screen. Then the terminal:

```sh
ls db/migration
```

**Say:**
> This is our schema: twelve tables. Eight come from the course. We added users, an audit log, checkout requests, and the
> queue for search. Almost every table carries the tenant or the store, so each row has an owner.
>
> The schema changes only through these numbered files, twenty-two of them, and together they are the full DDL. The
> application has a limited account: MySQL itself refuses it to drop a table or delete an order.

**Expect:** V1 to V22. Source: [erd.md](../docs/erd.md), [test-migrations.txt](../evidence/05-schema/test-migrations.txt).
**If it fails:** show [docs/erd.md](../docs/erd.md) in an editor that draws Mermaid.

**ملاحظة:** كبّروا الـ ERD لحد ما تنقرأ أسماء الجداول، ومش لازم تشرحوا كل عمود.

---

## Scene 7. T01: the slowest queries (Speaker 1, 1:10)

**On screen:** three things, one after the other. First the saved ranking from before the indexes:

```sh
sed -E 's/SELECT .*MAX_EXECUTION_TIME \(\?\) \*\/ //' evidence/03-before/top10.txt | cut -c1-190
```

Then the table with the causes in [evidence/03-before/README.md](../evidence/03-before/README.md), and `explain.txt` beside it.
Last, the ranking of today, live from `performance_schema`:

```sh
docker compose exec -T mysql sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -t shopdb_full' < db/baseline/top10.sql | sed -E 's/SELECT .*MAX_EXECUTION_TIME \(\?\) \*\/ //' | cut -c1-190
```

**Say:**
> Before we added any index, we ran the course workload for five minutes and ranked the queries by total time, from
> performance schema. This is the saved result. The database managed five statements a second, and the queries on events were
> stopped at twenty seconds.
>
> We read EXPLAIN ANALYZE for all ten. There are three root causes. One: events had no index except its primary key, so MySQL read
> forty-four million rows to return five. Two: there was no index on the order number, or on the payment status. Three: the
> store index did not hold the date, so MySQL read all orders of a store to show twenty.
>
> And this is the ranking today, live, after one minute of the same workload. The slowest query takes about ⟨three hundred
> and sixty⟩ milliseconds on average, and nothing is stopped.

**Expect:** first table: 879.9 s in place 1. Live table: `timeouts` is 0 everywhere, the highest `avg_ms` was 356.9 in the saved run.
Source: [03-before](../evidence/03-before/README.md), [today's kind of run](../evidence/13-merchant/workload-dated/top10.txt).
**If it fails:** the live table is empty: MySQL was restarted since the workload. Run the workload of the checklist again.

**ملاحظة:** احكوا بوضوح إن أول جدول محفوظ من 28/12 ومش مباشر. الجدول الأخير هو المباشر.

---

## Scene 8. T02: indexes and their cost (Speaker 1, 1:05)

**On screen:** the terminal, then the tables "Kept" and "What the indexes cost" in
[evidence/06-indexes/README.md](../evidence/06-indexes/README.md).

```sh
docker compose exec -T mysql sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N --raw shopdb_full' < video/before-after.sql
```

**Say:**
> Now the same query with and without its index, live. I hide the index from this query only. Finding one order by its number:
> MySQL scans six million rows and needs ⟨five⟩ seconds. With the index it reads one row, in less than a millisecond.
>
> The refunds report: again six million rows without the index, and only the ⟨twenty-seven thousand⟩ refunds with it.
>
> We tried ten indexes and kept seven. The same workload went from five to five hundred seventy-six statements a second.
> But indexes are not free. They added six point eight gigabytes, and inserts into events became hundreds of times slower.
> The next step, partitioning, won back a part of that.

**Expect:** `Table scan on orders ... rows=6e+6`, then `Rows fetched before execution`. Tried on 31 December:
5.2 s to under 1 ms for the order; 4.5 to 6.6 s down to 84 to 119 ms for refunds. The saved run was faster without the index, because
the table was in memory: 1,221 ms, and 1,252 to 63 ms with 53,804 rows examined (payments and their orders). Inserts into `events` fell from 156,237 to 261 rows a second.
Source: [06-indexes](../evidence/06-indexes/README.md), [plans.txt](../evidence/06-indexes/plans.txt).
**If it fails:** if the refunds plan differs, show only the first pair. **Cut:** the wait; all four plans take about 13 seconds.

**ملاحظة:** `IGNORE INDEX` بيخبي الـ index عن هالاستعلام بس، وما بيغيّر إشي بالقاعدة. هاد جوابكم إذا سأل الدكتور.

---

## Scene 9. T06: partitions (Speaker 1, 1:00)

```sh
MSYS_NO_PATHCONV=1 docker compose exec -T mysql bash -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD mysql -uroot -t shopdb_full < /db/partitions/explain.sql' | cut -c1-150
```

**Say:**
> The events table has thirty-two partitions, by month. Why the date? Events only grow, reports ask about recent days, and
> an old month can be dropped at once. Why not the store? Store one alone has twelve percent of the orders, so the parts would
> be unequal.
>
> Here is EXPLAIN. Seven days of one store: one partition, December. Question four is one session without a date, and it opens
> all thirty-two. That is a cross-partition query. With the day added, in question five, it is one partition again.
>
> So our rule is: every query on events gives a date. And inserts became about fifty times faster than on one table with the
> same indexes.

**Expect:** the column `partitions`: `p2026_12` for questions 1, 3 and 5; the long list for 4 and 6. Inserts went from 265 to
13,725 rows a second, and runs vary a lot (5,808 to 28,770).
Source: [explain.txt](../evidence/07-partitions/explain.txt), [07-partitions](../evidence/07-partitions/README.md).
**If it fails:** "No such file" with a Windows path: the `MSYS_NO_PATHCONV=1` at the start is missing.

**ملاحظة:** السطور الطويلة مقصوصة عن قصد عشان الجدول يضل مرتب. أشّروا بالماوس على عمود `partitions`.

---

## Scene 10. T04 and T05: transactions and deadlocks (Speaker 2, 1:20)

**On screen:** [OrderWriter.java](../backend/src/main/java/com/shopsphere/checkout/OrderWriter.java), lines 47 to 112, for 30 seconds.
Then the two tests, **one after the other**, because both use the database `shopdb_test`:

```sh
bash backend/oversell-demo.sh
```

```sh
bash db/deadlocks/run.sh
```

**Say:**
> Checkout is one transaction. It saves the request key, so pressing the button twice gives one order. It locks the store row, takes the
> stock, and checks the total. Then it writes the order, its lines and the payment. All of it, or nothing. Checking and
> taking the stock is one UPDATE, so nobody can come in between.
>
> The test: three hundred and twenty customers want the last hundred pieces at the same moment. Exactly one hundred get an order,
> two hundred twenty hear "sold out", and the stock is zero.
>
> Now a deadlock. Eight workers buy the same five products, half of them in reverse order. In cart order we lose ⟨seven
> hundred and sixty-two⟩ of twelve hundred orders. With retry only, we still lose ⟨thirty-one⟩. When everybody locks the products in
> ascending id, there are zero deadlocks, and all orders are placed.

**Expect:** `201: 100 customers`, `409: 220 customers`, `stock_left` 0, `half_finished` 0. Then the last row of the second test:
1200 placed, 0 deadlocks, 0 lost. The first two rows change a little each time; the last does not.
Source: [oversell-demo.txt](../evidence/11-checkout/oversell-demo.txt), [experiment.txt](../evidence/12-deadlocks/experiment.txt).
**If it fails:** `Unable to access jarfile`: build the backend. If a test stops half way: `bash db/test-db.sh drop`, then again.
**Cut:** the preparation of both tests. The deadlock test takes about a minute; time the first one in the rehearsal.

**ملاحظة:** ممنوع تشغلوا الاثنين مع بعض. شغّلوا الأول، استنوه يخلص، بعدين الثاني، وقصّوا الانتظار بس.

---

## Scene 11. T07: the backup schedule (Speaker 3, 0:50)

**On screen:** the terminal. The scheduler must be running. The first command answers in seconds:

```sh
bash backup/backup.sh status
```

```sh
MSYS_NO_PATHCONV=1 docker compose exec -T backup-scheduler tail -15 /backups/schedule/history.log | cut -c1-170
```

**Say:**
> Our backups start by themselves: a full one every Friday at nine, and a daily one with only the changed
> pages. Here are the last backup and the next one.
>
> In the history, START and DONE are normal runs. The MISSED and FAILED lines are from our own test. The scheduler reports a
> problem and tries again.
>
> Another service copies the binary log all the time. So the RPO, the data we can lose, is not one day: in our test it was at most
> ⟨two hundred seventy-one⟩ milliseconds. The RTO is the time to repair the shop: that is next.

**Expect:** `last full ..., last backup ..., next full ..., next daily ...`, up to five problem lines, then the history. The first
run on the real schedule started by itself at 21:00:12 on 29 December and took 25 s; a full one took 122 s.
Source: [17-schedule](../evidence/17-schedule/README.md), [real-schedule.txt](../evidence/17-schedule/real-schedule.txt),
[pitr-demo.txt](../evidence/18-pitr/pitr-demo.txt).
**If it fails:** "The scheduler is NOT running": `docker compose up -d backup-scheduler`. If the last lines are a new `MISSED` or
`FAILED` that is not from the test, read it and say what really happened.
**Not in the video:** `bash backup/schedule-demo.sh --no-full` shows a missed and a failed run live, but takes about 8 minutes.
Keep it for the live check.

**ملاحظة:** سطور `MISSED` و`FAILED` بالسجل من تجربتنا يوم 29/12، احكوها بصراحة. وإذا الجدولة كانت موقوفة الساعة 9 المسا، رح يطلع سطر `MISSED` جديد وهاد طبيعي.

---

## Scene 12. T07: a mistake, and the way back (Speaker 3, 1:30)

**On screen:** the terminal. Start it, and cut the wait inside step 5. The clock times in the output show the real length.

```sh
bash backup/pitr-demo.sh
```

**Say:**
> Now we make a real mistake on the full database: UPDATE products, set price to zero, and we forget the WHERE. Sixty thousand
> products now cost nothing. The shop stays open. A merchant corrects one price by hand, and customers keep ordering.
>
> Step four: we search the copied binary log and find the exact transaction. Its GTID is here.
>
> Step five: on a second server we restore the full backup, the daily backup, and then the binary log up to the transaction just before
> the mistake. This takes some minutes, so we cut the waiting. Look at the clock on the left.
>
> Step six: we copy only the prices back, and only where the price is still zero. We do not roll back the shop, because that would lose
> the new orders.
>
> The check: every price is right, the merchant's own correction is still there, and all ⟨sixty-five⟩ orders are there. The RTO was
> ⟨four hundred ninety-four⟩ seconds, about eight minutes. For this mistake we lost zero transactions.

**Expect:** two lines with `PASS ... prices`/`PASS ... product`, one with `PASS  all ... orders`, then the numbers and `PASSED`.
Saved run: 22 s to find it, 461 s to restore, 11 s to repair, 494 s in total. The whole script took under 10 minutes.
Source: [pitr-demo.txt](../evidence/18-pitr/pitr-demo.txt), [18-pitr](../evidence/18-pitr/README.md).
**If it fails:** the script puts the prices back by itself. If it prints `THE SHOP STILL HAS WRONG PRICES`, run the command in that
line before anything else.

**ملاحظة:** لا تسكّروا التيرمينال بالنص. كل تشغيلة بتضيف طلبات تجربة وحوالي 120 ألف سطر بالـ audit log، فخلّوها مرة أو مرتين بالكثير.

---

## Scene 13. T08: the replica (Speaker 3, 0:50)

**On screen:** the terminal, then the chart `data/replication/lag.svg` in the browser.

```sh
bash replication/status.sh --wait 60
```

```sh
bash replication/demo.sh
```

**Say:**
> The same second server is now a live replica. It follows the first server by GTID: every transaction has a number, so it knows
> what is missing. Both threads are on, there are no errors, and it is read-only. Even root cannot write on it.
>
> Here is the lag while customers order without a pause and one transaction changes a hundred thousand prices. The peak
> is ⟨twelve⟩ seconds, and then it catches up. So the shop does not read from the replica yet. At the end, all tables have the same checksum
> on both servers.

**Expect:** `ON|ON|0|0|0|1`; `ERROR 1290 ... --super-read-only`; `Peak lag`; `PASS  the transactions and all 13 tables are identical`.
Saved run: peak 12.2 s, caught up 10.7 s after the last write, about 4 minutes in total.
Source: [demo.txt](../evidence/20-replication/demo.txt), [20-replication](../evidence/20-replication/README.md).
**If it fails:** `not a healthy read-only replica`: run `bash replication/setup.sh` first. The backend and Kibana must be off.

**ملاحظة:** شغّلوا الـ demo كامل وقصّوا الانتظار. افتحوا الرسمة الجديدة من `data/replication`، مش القديمة من `evidence`.

---

## Scene 14. T09: Kibana and an alert (Speaker 3, 1:10)

**On screen:** the board **ShopSphere health** at <http://127.0.0.1:5601>, already signed in, with traffic running. Terminal beside it.

```sh
bash monitoring/long-transaction.sh
```

**Say:**
> This is our health board in Kibana. A small program reads MySQL and the backend every five seconds. We see the traffic, the
> response time with a red line at one second, the errors, and the locks.
>
> There are three alerts: a transaction open for thirty seconds, slow requests, and server errors. Let us cause the first one for real.
> This script opens a transaction and leaves it open. That is dangerous, because it can hold locks and stop MySQL from cleaning up.
>
> Here the oldest transaction goes up and crosses the red line. The alert fired after ⟨fifty⟩ seconds, and it names the thread and the
> user. The script ends that connection, and the alert clears by itself.
>
> The free licence has no email, so the alerts appear here on the board.

**Expect:** `fired`, `kill`, `recovered`, `PASS | the long transaction fired and recovered.`; the same two rows in "Alerts, newest first".
Saved run: fired after 50 s, recovered at 68 s.
Source: [alerts.txt](../evidence/19-monitoring/alerts.txt), [19-monitoring](../evidence/19-monitoring/README.md).
**If it fails:** `Start the monitoring collector first`: `bash monitoring/setup.sh`. An empty board: check that the backend runs.
**Cut:** the wait until it fires and the wait until it clears.

**ملاحظة:** سجلوا دخول Kibana قبل التسجيل. مجموع الانتظار حوالي دقيقة، فقصّوه واكتبوا «waiting cut».

---

## Scene 15. Limits and end (Speaker 3, 0:15)

**On screen:** the shop wall.

**Say:**
> Our limits: one computer, one disk, and a simulated payment. The code, the evidence and the commands are in our repository.
> Thank you for watching.

**Source:** report, section 10. **If it fails:** nothing can fail here.

**ملاحظة:** مش لازم تعتذروا عن الحدود، بس احكوها بثقة. السؤال عنها جاي أكيد.
