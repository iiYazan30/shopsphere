# The scenes

SQL runs in **DBeaver**, from one file for each speaker ([setup, in Arabic](dbeaver/README.md)): cursor in the statement, then Ctrl+Enter.
Scripts run in **Git Bash, in the repository folder**. Start with [CHECKLIST.md](CHECKLIST.md): each block needs different
servers. Text in ⟨brackets⟩ is a number to read from your screen.

**Speaker 1:** Mohammed Abdulrahman (12325046) · **Speaker 2:** Yazan Mallah (12323508) · **Speaker 3:** Emad Atout (12323509)

| # | Scene | Speaker | Time | Ends at | Block | Windows |
|--:|---|:-:|--:|--:|:-:|---|
| 1 | The project and its size | 1 Mohammed | 0:45 | 0:45 | A | Chrome, DBeaver |
| 2 | A shopper buys | 2 Yazan | 1:35 | 2:20 | A | Chrome |
| 3 | A merchant manages a store | 2 Yazan | 1:05 | 3:25 | A | Chrome |
| 4 | One store cannot reach another | 2 Yazan | 0:40 | 4:05 | A | Git Bash, Chrome |
| 5 | The same order inside the database | 2 Yazan | 0:30 | 4:35 | A | DBeaver |
| 6 | Schema and ERD | 1 Mohammed | 0:40 | 5:15 | A | Report, DBeaver |
| 7 | T01: the slowest queries | 1 Mohammed | 1:10 | 6:25 | A | Evidence file, DBeaver |
| 8 | T02: indexes and their cost | 1 Mohammed | 1:05 | 7:30 | A | DBeaver, evidence file |
| 9 | T06: partitions | 1 Mohammed | 1:00 | 8:30 | A | DBeaver |
| 10 | T04, T05: transactions and deadlocks | 2 Yazan | 1:20 | 9:50 | A | Code, Git Bash, DBeaver |
| 11 | T07: the backup schedule | 3 Emad | 0:50 | 10:40 | B | Git Bash |
| 12 | T07: a mistake, and the way back | 3 Emad | 1:35 | 12:15 | B | Git Bash, DBeaver |
| 13 | T08: the replica | 3 Emad | 0:55 | 13:10 | B | DBeaver, Git Bash, chart |
| 14 | T09: Kibana and an alert | 3 Emad | 1:10 | 14:20 | C | Chrome, Git Bash |
| 15 | Limits and end | 3 Emad | 0:15 | 14:35 | C | Chrome |

---

## Scene 1. The project and its size (Speaker 1, 0:45)

**On screen:** Chrome with the shop wall, <http://localhost:5173>, for 25 seconds. Move the mouse slowly over a few shelves: each one
lights up. Then **DBeaver**, [1-database.sql](dbeaver/1-database.sql), statement **SCENE 1**. Start it before you speak.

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
**Before it:** run statement 0 of the file. It makes this session read-only.

**ملاحظة:** شغّلوا استعلام العدّ مرة قبل التسجيل، لأن أول مرة أبطأ بكثير. الحيط صورة مولّدة بالكمبيوتر، احكوها زي ما هي مكتوبة.

---

## Scene 2. A shopper buys (Speaker 2, 1:35)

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

## Scene 3. A merchant manages a store (Speaker 2, 1:05)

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
**If it fails:** not found yet: wait two seconds and search again. After **scene 5**, put the old title back and take away 5.
**Not tried yet:** saving the name and the stock, and the search after it, because they change data. Try them in the rehearsal.

**ملاحظة:** الاسم الأصلي `Travel Steel Seeds Pack` والمخزون 0. رجّعوهم بعد المشهد 5، مش قبله. كلمة السر بتطلع نقاط، بس ما تفتحوا ملف `.env` وقت التسجيل.

---

## Scene 4. One store cannot reach another (Speaker 2, 0:40)

**On screen:** Git Bash, then the merchant's browser console (still merchant 1: the header shows **My stores**).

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

## Scene 5. The same order inside the database (Speaker 2, 0:30)

**On screen:** **DBeaver**, [2-application.sql](dbeaver/2-application.sql), the two statements **SCENE 5**. Statement 0 was run before recording.

**Say:**
> This is my order from the website, in MySQL. One query joins four tables: the order, its line, the payment, and the stock
> that is left. The payment is the same as the total.
>
> And this is the audit log. A trigger wrote these rows when the merchant changed the product: who, when, the old value and the new
> one.

**Expect:** first the order you just placed, `paid` and `captured`. Then your two edits of scene 3 on top, by `merchant1@demo.test`: the new
title, and the stock from 0 to 5. Both queries answer at once. Tried on 31 December with order 7409107 and with older edits.
**If it fails:** an older order: scene 2 was not finished. Old edits: scene 3 was already undone. **Undo scene 3 only after this scene.**

**ملاحظة:** الوقت بالقاعدة UTC، يعني ساعتين أقل من ساعتكم. وإذا سأل الدكتور عن السرعة: `bash backend/speed-check.sh` بيقيس كل الطلبات بحوالي 20 ثانية.

---

## Scene 6. Schema and ERD (Speaker 1, 0:40)

**On screen:** the ERD, page 2 of [the report](../report/DB102-Final-08-ShopSphere.pdf), full screen. Then **DBeaver**,
[1-database.sql](dbeaver/1-database.sql), statement **SCENE 6**.

**Say:**
> This is our schema: twelve tables. Eight come from the course. We added users, an audit log, checkout requests, and the
> queue for search. Almost every table carries the tenant or the store, so each row has an owner.
>
> The schema changes only through numbered files. MySQL remembers each one: twenty-two, and together they are the full DDL. The
> application has a limited account: MySQL itself refuses it to drop a table or delete an order.

**Expect:** 22 rows, version 22 on top, `success` 1 everywhere. The files are in `db/migration/`. Source: [erd.md](../docs/erd.md), [test-migrations.txt](../evidence/05-schema/test-migrations.txt).
**If it fails:** show [docs/erd.md](../docs/erd.md) in an editor that draws Mermaid.
**Why not the diagram of DBeaver:** it draws lines only from foreign keys, and `events` has none because it is partitioned. The one in the report
is arranged to be read.

**ملاحظة:** كبّروا الـ ERD لحد ما تنقرأ أسماء الجداول، ومش لازم تشرحوا كل عمود.

---

## Scene 7. T01: the slowest queries (Speaker 1, 1:10)

**On screen:** the table of the ten slowest queries with their causes in [evidence/03-before/README.md](../evidence/03-before/README.md).
Then **DBeaver**, [1-database.sql](dbeaver/1-database.sql), statement **SCENE 7**: the ranking of today, live.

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

**Expect:** saved table: 879.9 s in place 1. Live table: `timeouts` is 0 everywhere, the highest `avg_ms` was 356.9 in the saved run.
Source: [03-before](../evidence/03-before/README.md), [today's kind of run](../evidence/13-merchant/workload-dated/top10.txt).
**If it fails:** the live table is empty: MySQL was restarted since the workload. Run the workload of the checklist again.

**ملاحظة:** احكوا بوضوح إن الجدول الأول محفوظ من 28/12 ومش مباشر. اللي بـ DBeaver هو المباشر.

---

## Scene 8. T02: indexes and their cost (Speaker 1, 1:05)

**On screen:** **DBeaver**, [1-database.sql](dbeaver/1-database.sql), statements **8a, 8b, 8c, 8d**. The plan is one cell: press **F7** to read it in the
panel. Then the tables "Kept" and "What the indexes cost" in [evidence/06-indexes/README.md](../evidence/06-indexes/README.md).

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
5 to 9 s down to under 1 ms for the order; 4.5 to 6.8 s down to 84 to 119 ms for refunds. The saved run was faster without the index, because
the table was in memory: 1,221 ms, and 1,252 to 63 ms with 53,804 rows examined (payments and their orders). Inserts into `events` fell from 156,237 to 261 rows a second.
Source: [06-indexes](../evidence/06-indexes/README.md), [plans.txt](../evidence/06-indexes/plans.txt).
**If it fails:** if the refunds plan differs, show only the first pair. **Cut:** the wait; 8a takes 5 to 9 seconds and 8c 5 to 7.

**ملاحظة:** `IGNORE INDEX` بيخبي الـ index عن هالاستعلام بس، وما بيغيّر إشي بالقاعدة. هاد جوابكم إذا سأل الدكتور.

---

## Scene 9. T06: partitions (Speaker 1, 1:00)

**On screen:** **DBeaver**, [1-database.sql](dbeaver/1-database.sql), statements **9a, 9b, 9c**. Point at the column `partitions`.

**Say:**
> The events table has thirty-two partitions, by month. Why the date? Events only grow, reports ask about recent days, and
> an old month can be dropped at once. Why not the store? Store one alone has twelve percent of the orders, so the parts would
> be unequal.
>
> Here is EXPLAIN. Seven days of one store: one partition, December. Now one session without a date: it opens all
> thirty-two. That is a cross-partition query. With the day added, it is one partition again.
>
> So our rule is: every query on events gives a date. And inserts became about fifty times faster than on one table with the
> same indexes.

**Expect:** the column `partitions`: `p2026_12` for 9a and 9c, the long list for 9b. Inserts went from 265 to
13,725 rows a second, and runs vary a lot (5,808 to 28,770).
Source: [explain.txt](../evidence/07-partitions/explain.txt), [07-partitions](../evidence/07-partitions/README.md).
**If it fails:** the list is cut in the grid: click the cell and press F7.

**ملاحظة:** وسّعوا عمود `partitions` قبل التسجيل. `EXPLAIN` ما بيشغّل الاستعلام، فالنتيجة بتطلع فورًا.

---

## Scene 10. T04 and T05: transactions and deadlocks (Speaker 2, 1:20)

**On screen:** [OrderWriter.java](../backend/src/main/java/com/shopsphere/checkout/OrderWriter.java), lines 47 to 112, for 30 seconds.
Then the two tests, **one after the other**, because both use the database `shopdb_test`:

```sh
bash video/dbeaver/oversell-keep.sh
```

The result in **DBeaver**, [2-application.sql](dbeaver/2-application.sql), statement **SCENE 10**. Then the second test:

```sh
bash db/deadlocks/run.sh
```

**Say:**
> Checkout is one transaction. It saves the request key, so pressing the button twice gives one order. It locks the store row, takes the
> stock, and checks the total. Then it writes the order, its lines and the payment. All of it, or nothing. Checking and
> taking the stock is one UPDATE, so nobody can come in between.
>
> The test: three hundred and twenty customers want the last hundred pieces at the same moment. Exactly one hundred get an order,
> two hundred twenty hear "sold out". In the database: stock zero, one hundred orders, one hundred payments, nothing half finished.
>
> Now a deadlock. Eight workers buy the same five products, half of them in reverse order. In cart order we lose ⟨seven
> hundred and sixty-two⟩ of twelve hundred orders. With retry only, we still lose ⟨thirty-one⟩. When everybody locks the products in
> ascending id, there are zero deadlocks, and all orders are placed.

**Expect:** `201: 100 customers`, `409: 220 customers`; in DBeaver `stock_left` 0, 100, 100, 100, `half_finished` 0. Then the last row of the second test:
1200 placed, 0 deadlocks, 0 lost. The first two rows change a little each time; the last does not.
Source: [oversell-demo.txt](../evidence/11-checkout/oversell-demo.txt), [experiment.txt](../evidence/12-deadlocks/experiment.txt).
**If it fails:** `Unable to access jarfile`: build the backend. If a test stops half way: `bash db/test-db.sh drop`, then again.
**Cut:** the preparation of both tests. The first takes about 45 seconds, the second about a minute.
**Not in the video:** a deadlock by hand, in two DBeaver windows, for the live check ([steps](dbeaver/README.md)). It takes about a minute and a half,
and the script shows more: three ways of locking, compared.

**ملاحظة:** ممنوع تشغلوا الاثنين مع بعض. شغّلوا الأول، شوفوا نتيجته بـ DBeaver، وبعدها الثاني، لأن الثاني بيمسح قاعدة التجربة. قصّوا الانتظار بس.

---

## Scene 11. T07: the backup schedule (Speaker 3, 0:50)

**On screen:** Git Bash. The scheduler must be running. The first command answers in seconds:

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

**On another PC** the history has no `MISSED` or `FAILED` lines from a test: leave that sentence out, or run `bash backup/schedule-demo.sh --no-full` first.

**ملاحظة:** سطور `MISSED` و`FAILED` بالسجل من تجربتنا يوم 29/12 على كمبيوتر يزن، احكوها بصراحة. وإذا الجدولة كانت موقوفة الساعة 9 المسا، رح يطلع سطر `MISSED` جديد وهاد طبيعي.

---

## Scene 12. T07: a mistake, and the way back (Speaker 3, 1:35)

**On screen:** Git Bash and **DBeaver** side by side, [3-operations.sql](dbeaver/3-operations.sql), statement **SCENE 12**. Start the script. Run the
statement once when step 5 begins, and again after step 6. Cut the wait inside step 5. The clock times show the real length.

```sh
bash backup/pitr-demo.sh
```

**Say:**
> Now we make a real mistake on the full database: UPDATE products, set price to zero, and we forget the WHERE. Sixty thousand
> products now cost nothing. The shop stays open. A merchant corrects one price by hand, and customers keep ordering. We ask the
> database: ⟨sixty thousand⟩ free products.
>
> Step four: in the copied binary log we find the exact transaction, by its GTID.
>
> Step five: on a second server we restore the full backup, the daily backup, and the binary log up to just before the mistake.
> We cut the waiting. Look at the clock on the left.
>
> Step six: we copy back only the prices that are still zero. We do not roll back the shop, because that would lose the new
> orders. The same question again: zero free products.
>
> The check: every price is right, the merchant's own correction is still there, and all ⟨sixty-five⟩ orders are there. The RTO was
> ⟨four hundred ninety-four⟩ seconds, about eight minutes. For this mistake we lost zero transactions.

**Expect:** in DBeaver `free_products` 60000 during step 5 (all 60,001, except the one the merchant corrected), and 0 after step 6. In Git Bash two
lines with `PASS ... prices`/`PASS ... product`, one with `PASS  all ... orders`, then the numbers and `PASSED`.
Saved run: 22 s to find it, 461 s to restore, 11 s to repair, 494 s in total. The whole script took under 10 minutes.
Source: [pitr-demo.txt](../evidence/18-pitr/pitr-demo.txt), [18-pitr](../evidence/18-pitr/README.md).
**If it fails:** the script puts the prices back by itself. If it prints `THE SHOP STILL HAS WRONG PRICES`, run the command in that
line before anything else.

**ملاحظة:** لا تسكّروا التيرمينال بالنص. رقم 60000 محسوب من التجربة المحفوظة، شوفوه بعينكم بالبروفة. كل تشغيلة بتضيف طلبات تجربة وحوالي 120 ألف سطر بالـ audit log، فخلّوها مرة أو مرتين بالكثير.

---

## Scene 13. T08: the replica (Speaker 3, 0:55)

**On screen:** **DBeaver** on the connection **replica**, [3-replica.sql](dbeaver/3-replica.sql), statements **1, 2, 4**. Then Git Bash, and the chart
`data/replication/lag.svg` in Chrome.

```sh
bash replication/demo.sh
```

**Say:**
> The same second server is now a live replica. It follows the first server by GTID: every transaction has a number, so it knows
> what is missing. Both threads are on, without errors. And it is read-only: I try an UPDATE as root, and MySQL
> refuses it.
>
> Here is the lag while customers order without a pause and one transaction changes a hundred thousand prices. The peak
> is ⟨twelve⟩ seconds, and then it catches up. So the shop does not read from the replica yet. At the end, all tables have the same checksum
> on both servers.

**Expect:** in DBeaver server 2, `refuses_writes` 1; ON, ON, 0, 0; then the error with `--super-read-only`. In Git Bash `Peak lag` and `PASS  the transactions and all 13 tables are identical`.
Saved run: peak 12.2 s, caught up 10.7 s after the last write, about 4 minutes in total.
Source: [demo.txt](../evidence/20-replication/demo.txt), [20-replication](../evidence/20-replication/README.md).
**If it fails:** server 1 instead of 2: wrong connection, stop. `READ ONLY transaction` instead of `--super-read-only`: this connection has the lock of the
main one, remove it. `not a healthy read-only replica`: run `bash replication/setup.sh` first. The backend and Kibana must be off.

**ملاحظة:** شغّلوا الـ demo كامل وقصّوا الانتظار. افتحوا الرسمة الجديدة من `data/replication`، مش القديمة من `evidence`.

---

## Scene 14. T09: Kibana and an alert (Speaker 3, 1:10)

**On screen:** Chrome with the board **ShopSphere health** at <http://127.0.0.1:5601>, already signed in, with traffic running. Git Bash beside it.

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
