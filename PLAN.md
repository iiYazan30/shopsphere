# ShopSphere: plan and decisions

The shared reference for Yazan, Claude and Codex. Last updated 31 December 2026, after step 26.

- **When sources disagree, the repo wins:** git log and [evidence/](evidence/) first, then this file, then the
  original [plan document](https://claude.ai/artifact/S1nG5omtafxhS9cW1MAowL) (in Arabic).
- **Keep it current:** whoever finishes a step updates its row here and adds any new decision to the log.
- How to run, test and behave in this repo: [AGENTS.md](AGENTS.md).

## Goal

A working multi-tenant marketplace on about 50 million orders and events, for Advanced Database Systems (10636415),
Fall 2026. The brief's rule: every claim comes with the evidence that shows it. Anything in the video that
cannot be reproduced live scores 0.

**Speed targets on the full data:** store pages and checkout under 1 second, search and dashboards under 2 seconds.

| Criterion | Points | Steps |
|---|--:|---|
| Milestone 1 (submitted before this plan) | 10 | |
| Marketplace flows, end to end | 15 | 8, 9, 10, 11, 13 to 16 |
| Polish, speed and responsiveness at full scale | 15 | 4, 14 to 16, 22 |
| T01, T02: query performance and indexing | 10 | 3, 6 |
| T04, T05: transactions and concurrency | 10 | 11, 12 |
| T06: partitioning | 6 | 7 |
| T07: backup and recovery | 8 | 17, 18 |
| T09: operations and dashboard | 6 | 5, 19 |
| Schema, ERD and code repository | 10 | 5, 23 |
| Video and report | 10 | 23 |
| **Bonus, 5 each:** Elasticsearch, Kibana, replication (T08), sharding (T06) | +20 | 10, 19, 20, 21 |

**To submit:** a video of at most 15 minutes, the Git repository with a README, the full DDL and an ERD, a PDF report
of at most 10 pages, and a contribution table.

## Stack

| Part | Choice |
|---|---|
| Database | MySQL 8.4 in Docker (8.4.13 when measured), 3 GB buffer pool, 5 GB memory limit |
| Backend | Java 21, Spring Boot 4.2.1, plain SQL through `JdbcClient` |
| Frontend | React 19, Vite 8, TypeScript 7 |
| Cart and sessions | Redis 8 |
| Migrations | Flyway 13.15.0 |
| Search | Elasticsearch 9.5.9 |
| Backup | Percona XtraBackup 8.4, started by our own scheduler service in Docker Compose |
| Monitoring | Kibana 9.5.9 on the free licence, and our own collector on Node 24 |

Everything runs on Yazan's PC: 16 GB of RAM, with WSL capped at 10 GB.

## Steps

Each step adds one thing, passes its check, and gets its own commit before the next step that needs it begins.

| # | Step | Check | Owner | Status |
|--:|---|---|---|---|
| | **Phase 1: foundation** | | | |
| 1 | Git, Docker Compose with MySQL and Redis, WSL memory | Server answers; data survives a restart | Claude | Done, `eed66ae` (no evidence folder) |
| 2 | Load the kit's `full` scale, dates shifted | 6M orders, 44M events, last date near today | Claude | Done, `9fd2429`, [evidence](evidence/02-load/README.md) |
| 3 | "Before" baseline | Ten slowest queries, `EXPLAIN ANALYZE`, cause of each | Claude | Done, `d02b3fd`, [evidence](evidence/03-before/README.md) |
| 4 | Visual theme | Yazan picks one of three directions | Claude | Done, `8d9cb68`. Replaced by the shop wall in step 24 |
| | **Phase 2: database** | | | |
| 5 | Flyway, missing tables, limited accounts, ERD | Migrations run on an empty database; `app` cannot `DROP TABLE` | Claude | Done, `e7ddc5a`, [evidence](evidence/05-schema/README.md) |
| 6 | Indexes, one at a time | Time, rows, size and insert cost of each | Claude | Done, `497a9fc`, [evidence](evidence/06-indexes/README.md) |
| 7 | `events` partitioned by month | A 7-day report opens one or two partitions; a session search opens all | Claude | Done, `e29cdcf`, [evidence](evidence/07-partitions/README.md) |
| | **Phase 3: backend** | | | |
| 8 | Sign-in, roles, tenant isolation in one place | Another merchant's data gives 404, tested on every endpoint | Claude | Done, `3cd267a`, [evidence](evidence/08-auth/README.md) |
| 9 | Browsing, my orders, cart in Redis | Every request under 1 s on the full data | Codex | Done, `196aa66`, [evidence](evidence/09-shopping/README.md) |
| 10 | Search in Elasticsearch, kept in sync, and the search page | Search and filters under 2 s; an edit shows within seconds | Codex | Done, `a319f7e`, [evidence](evidence/10-search/README.md) |
| 11 | Checkout as one transaction | 320 attempts on 100 pieces give 100 orders and 0 stock | Claude | Done, `0c00c9a`, [evidence](evidence/11-checkout/README.md) |
| 12 | Deadlock shown, then removed | 8 workers: deadlocks before, zero after | Claude | Done, `687518c`, [evidence](evidence/12-deadlocks/README.md) |
| 13 | Merchant API, store suspension by the admin | Dashboard of the biggest store under 2 s | Codex | Done, `c795ba5`, [evidence](evidence/13-merchant/README.md) |
| | **Phase 4: pages** | | | |
| 14 | Browsing, product and account pages | Matches the theme; no empty page without a message | Codex | Done, `a988a99`, [evidence](evidence/14-storefront/README.md). The search page moved to step 10 |
| 15 | Cart, checkout, my orders | A whole order in the browser without errors | Codex | Done, `e422621`, [evidence](evidence/15-cart-checkout/README.md) |
| 16 | Merchant pages and admin page | Merchant edits a product and sees sales; admin suspends a store | Codex | Done, `d6c494b`, [evidence](evidence/16-merchant-admin/README.md) |
| | **Phase 5: operations** | | | |
| 17 | Weekly full and daily backup, binary log copied continuously, restore trial | `CHECKSUM TABLE` equal on the second server; time measured | Claude | Done, commit "Step 17", [evidence](evidence/17-backup/README.md). Runs by itself since commit "Step 17, schedule", [evidence](evidence/17-schedule/README.md) |
| 18 | Point-in-time restore after setting all prices to zero by mistake | Prices back, later orders kept, RPO and RTO in numbers | Claude | Done, commit "Step 18", [evidence](evidence/18-pitr/README.md) |
| 19 | Kibana health board and three alerts | A long transaction really raises an alert | Codex | Done, commit "Step 19", [evidence](evidence/19-monitoring/README.md) |
| 20 | Second server becomes a replica (bonus) | Threads running, checksums equal, lag drawn under load | Claude, Codex | Done, commit "Step 20", [evidence](evidence/20-replication/README.md) |
| 21 | Sharding on smaller data, two servers (bonus, optional) | One store's query goes to one server, a platform report to both | Claude | Not started. First to drop if time is short, then 20 |
| | **Phase 6: delivery** | | | |
| 22 | Speed and clean-up round on the full data | Both speed targets met in the browser's Network panel | Claude, Codex | Done, commit "Step 22", [evidence](evidence/22-speed/README.md) |
| 23 | README, report, contribution table, video script | Runs on a clean machine from the README; everything in the video repeats live | Both | Report drafted and README written. README run from a fresh clone, [evidence](evidence/23-clean-start/README.md). [HANDOFF.md](HANDOFF.md) and [a prompt](video/TEAM-PROMPT.md) let each teammate run it and record. Open: contribution table, video |
| 24 | The shop wall as the front page, and its look on the whole site | All 12 shelves open the right category by mouse, touch and keyboard; home page under 1 s | Claude, Codex | Done, commit "Step 24", [evidence](evidence/24-shop-wall/README.md), [spec](docs/theme/SPEC.md) |
| 25 | Category, search, product and store pages as shelves of product photos | All 69 types show a fitting picture; a whole order in the browser; pages under 1 s, search under 2 s | Claude, Codex | Done, commit "Step 25", [evidence](evidence/25-product-shelves/README.md) |
| 26 | Polish: suggestions, dropdowns, buttons, cards, ground, and the remaining pages | Every control by mouse, keyboard and touch; a whole order; pages under 1 s, search under 2 s | Claude, Codex | Done, commit "Step 26", [evidence](evidence/26-polish/README.md), [rules](docs/theme/SPEC.md#controls) |

Codex writes and Claude reviews, corrects and tests every Codex step.

## Decisions

Dates are when a choice was made or built, in 2026. "Rejected" is what we considered or could have done instead. A dash means no alternative was recorded.

### Data and schema

| Date | Decision | Why | Rejected |
|---|---|---|---|
| 28 Dec | Keep the proposal's stack and add Docker Compose | Restore and replica need a second MySQL server; Spring Boot 3.x left free support in June 2026 | Spring Boot 3.x |
| 28 Dec | Use the course kit's `full` scale | It already has 6M orders and 44M events | Writing our own generator |
| 28 Dec | Shift every date by 105 days while loading | The kit ends on 13 September 2026, so a 30-day dashboard would be empty. 105 days is 15 whole weeks, so weekdays stay right | Leaving the dates |
| 28 Dec | Measure the baseline before any index | Otherwise the "before" proof is lost | Indexing first |
| 28 Dec | Add `users` with roles, linked to `customers`, plus store status and an audit log | The course schema has no passwords, roles or store status, and ties a customer to one store | Changing the course tables more than needed |
| 28 Dec | Isolate on `tenant_id`, with a store switcher | 20 merchants own two stores; the proposal assumed one each | One store per merchant |
| 28 Dec | Change the schema only through numbered Flyway files; `app` has no `DELETE` and cannot alter structure | Same schema everywhere, and a bug in the app cannot drop data | `ALTER TABLE` by hand |
| 29 Dec | Partition `events` by month | It only grows, reports ask for recent days, and old months can be dropped whole | `orders`: MySQL refuses because of its foreign keys. `store_id` as key: store 1 alone has 12% of orders |
| 29 Dec | Every query on `events` gives a date range | Without one it opens all 32 partitions; one undated lookup cut the workload from 576 to 434 statements/s | — |

### Indexes

Seven were kept in step 6. Step 13 replaced one of them, so these seven exist now:

| Table | Index | Serves |
|---|---|---|
| `orders` | `uq_orders_number` (order_number) | Finding an order by number |
| `orders` | `idx_orders_store_created` (store_id, created_at, id, status, total) | Merchant order pages, dashboard, best sellers |
| `orders` | `idx_orders_created_status_total` (created_at, status, total) | Platform revenue per day |
| `payments` | `idx_payments_status_created` (status, created_at, order_id, amount) | Refunds report |
| `events` | `idx_events_session` (session_id) | One visitor's session |
| `events` | `idx_events_store_time_type` (store_id, occurred_at, event_type) | A store's traffic |
| `events` | `idx_events_product_type_session` (product_id, event_type, session_id) | Product view funnel |

| Rejected or replaced | Why |
|---|---|
| `orders` (store_id, status, created_at) | The store and date index already made it fast, and this one is rewritten at every status change |
| `customers` (store_id, last_name) | Already fast: 3 ms without it |
| `events` (product_id, event_type) | 48 s from disk for a popular product; the wider index needs no table reads |
| `orders` (store_id, created_at, total) | Replaced in step 13 ([V21](db/migration/V21__orders_index_for_merchant_pages.sql)): without `id` after the date, every page sorted all of the biggest store's orders |

### Application

| Date | Decision | Why | Rejected |
|---|---|---|---|
| 28 Dec | Palestinian embroidery theme, chosen by Yazan. **Its motifs are our own drawings: never call them heritage patterns** in the report or video | It gives each of the 200 stores its own pattern, which shows the multi-tenant idea | Cut paper, blueprint |
| 31 Dec | A shop wall as the front page, with 12 shelves that open the categories, approved by Yazan. **Its pictures are computer-generated: never call them real photos** in the report or video | The embroidered pictures did not show what is sold | Keeping the embroidery; the drawn first version of the wall |
| 31 Dec | Real product photos from Amazon Berkeley Objects (CC BY 4.0, credited in the footer and README), one per product by its type and id. Computer-generated ones, marked in the manifest and on the product page, for the types the dataset lacks | Shoppers see what is sold; a product never changes its picture; the database stays as it is | A picture column in `products`; the embroidery drawings, now removed |
| 31 Dec | Oak grain at 15% as the ground of every page, and dropdowns that stay real `<select>` elements | It comes from the shop itself and stays behind the products. A real `<select>` keeps the keyboard, screen readers and the phone's own list | Plaster (invisible), brass lines (competed with the product), a dropdown library |
| 29 Dec | Another merchant's data answers 404, not 403 | It does not reveal that the row exists | 403 |
| 29 Dec | Pages continue from the last row | Page 21 costs the same as page 1 | `OFFSET` |
| 29 Dec | The cart holds product ids and quantities only, from one store | Prices and stock always come fresh from MySQL | Storing prices |
| 29 Dec | `innodb_flush_log_at_trx_commit` back to 1 | With 2, a power cut can lose about a second of confirmed orders. The kit uses 2 to load faster | Staying on 2 |
| 29 Dec | Checkout is one transaction, with an idempotency key | Stock, order, lines and payment are saved together or not at all; pressing twice gives one order | — |
| 29 Dec | Lock products in ascending id, and retry on deadlock | Deadlocks went from 762 to 0; the retry covers unknown cases | Retry alone: still lost 31 of 1,200 orders |
| 29 Dec | Sort by price only inside one store | The market has ten currencies | Sorting the whole market by price |
| 29 Dec | Triggers put product changes in a queue table; a worker sends them to Elasticsearch | A change that commits is never forgotten, even while search is down | Writing to both from the application |
| 29 Dec | Search returns ids, and MySQL gives the price, stock and visibility | A price in search is never old | Showing Elasticsearch's copy |
| 29 Dec | `app` may `DELETE` in `search_changes` only | The queue is emptied as it is sent | — |

### Operations and work

| Date | Decision | Why | Rejected |
|---|---|---|---|
| 28 Dec | Work on Yazan's PC. Yazan confirmed on 29 Dec: all work stays there for now | No shared team server was confirmed | Waiting for one |
| 29 Dec | The group is 3 students, confirmed by Yazan | The course brief says groups of 4 | — |
| 28 Dec | One second MySQL server: first the restore target (17, 18), then the replica (20) | The database is not stored three times | A separate server for each |
| 28 Dec | XtraBackup for backups | Supports MySQL 8.4 and restores much faster than `mysqldump`, by the T07 slides | `mysqldump` |
| 29 Dec | Transaction ids (GTID) on the server, and one backup set kept (two since the schedule, below) | A restore can skip one transaction, and the replica finds its place; the disk has no room for more sets | Binary log positions only |
| 29 Dec | A small bash service in Compose starts the backups: full on Friday 21:00, daily at 21:00 | It asks the backups themselves what is due, so a run missed while the PC slept or was off is reported and caught up. The image already has what it needs | cron: skips a missed run silently, and the image has none. Windows Task Scheduler: outside the project |
| 29 Dec | Two backup sets kept, about 12.5 GB | A scheduled backup can now run between a mistake and its repair; the older set still allows the repair | One set: that backup would have removed the only good one |
| 29 Dec | A backup is refused when the PC has too little free space, and never deletes a good set to make room | Docker's disk file does not shrink, so deleting a set would not give Windows any space | Deleting the older set first |
| 29 Dec | Undo a mistake by restoring the second server to just before it, then copying only the ruined column back | The shop stays open and later orders and price edits stay | Rolling the shop back: loses later orders. Skipping the one transaction: later orders wrote the zero price again |
| 29 Dec | Kibana's own rules raise the alerts and write them to an index that the board shows | The free licence includes this; email and Slack are paid | Our collector deciding the alerts |
| 29 Dec | Kibana and the collector start only with the `monitoring` profile | Kibana needs about 1 GB, and the second MySQL server needs that memory | Always on |
| 29 Dec | Alert limits: transaction open 30 s, p95 above 1 s, 5xx above 1% | Checkout waits at most 5 s and reports stop at 20 s; 1 s is our page target; both request alerts need 20 requests a minute | — |
| 29 Dec | The replica is not read by the shop yet | It was up to 12 s behind under load: a customer could miss their own new order | Sending all reads to it |
| 29 Dec | The replica starts again by itself, so MySQL keeps its password readable on that server | It must survive a restart. The account can only read the binary log | Giving the password by hand at every start |
| 29 Dec | Do not compact Docker's disk file | Its roughly 12 GB of free space is reused by new data; compacting only hands it back to Windows. Yazan frees space on C: | Compacting, which stops Docker and WSL |
| 29 Dec | One thread per task, in the shape below | Yazan's choice: more exact work, easier review | One long thread for many steps |

## Results

Measured on Yazan's PC. "Store 1" is the biggest store, with 12% of all orders.

| What | Before | After | Evidence |
|---|--:|--:|---|
| Rows loaded, all eight tables | | 71,932,236 | [02](evidence/02-load/verify.txt) |
| Course workload, after the indexes | 5 statements/s | 576 | [03](evidence/03-before/README.md), [06](evidence/06-indexes/README.md) |
| Course workload, after partitions and one dated query | 5 statements/s | 599 | [07](evidence/07-partitions/README.md) |
| Runs stopped at the 20-second limit | 78 | 0 | [06](evidence/06-indexes/README.md) |
| Find an order by its number | 1,221 ms | 0.4 ms | [06](evidence/06-indexes/README.md) |
| Events of one session | 25,044 ms | 0.7 ms | [06](evidence/06-indexes/README.md) |
| Partitions opened by a store's 7-day report | | 1 of 32 | [07](evidence/07-partitions/explain.txt) |
| Inserts into `events`, same indexes | 265 rows/s | 13,725 (runs vary: 5,808 to 28,770) | [07](evidence/07-partitions/README.md) |
| Store 1's newest orders, one page (median) | 1,102 ms | 22 ms | [13](evidence/13-merchant/README.md) |
| Store 1's 90-day dashboard, slowest of ten | | 1,265 ms | [13](evidence/13-merchant/speed-check.txt) |
| Slowest shopping request, all under the 1 s target | | 437 ms | [11](evidence/11-checkout/speed-check.txt) |
| Slowest search on the full data | | 106 ms | [10](evidence/10-search/search-check.txt) |
| In the browser: slowest store, product, cart or checkout page (target 1 s) | | 442 ms | [22](evidence/22-speed/README.md) |
| In the browser: home page, the shop wall (target 1 s) | | 414 ms | [24](evidence/24-shop-wall/README.md) |
| In the browser: slowest load of the pages with product photos, built site (targets 1 s, search 2 s) | | 507 ms, search 401 ms | [25](evidence/25-product-shelves/README.md) |
| The same after the polish of step 26 | | 704 ms, search 505 ms | [26](evidence/26-polish/README.md) |
| In the browser: slowest search (target 2 s) | | 340 ms | [22](evidence/22-speed/README.md) |
| In the browser: slowest merchant or admin page (target 2 s) | | 684 ms | [22](evidence/22-speed/README.md) |
| A merchant's edit appears in search | | 0.4 s | [10](evidence/10-search/search-check.txt) |
| Full backup, 6.1 GB compressed | | 69 s | [17](evidence/17-backup/restore-demo.txt) |
| Restore on the second server, all 13 tables equal | | 298 s | [17](evidence/17-backup/restore-demo.txt) |
| All 60,001 prices back after a mistake (RTO) | | 494 s | [18](evidence/18-pitr/pitr-demo.txt) |
| Orders lost in it, of 65 | | 0 | [18](evidence/18-pitr/pitr-demo.txt) |
| Binary log archive behind the server, worst seen | | 271 ms | [18](evidence/18-pitr/pitr-demo.txt) |
| A transaction left open raises an alert (limit 30 s) | | 45 to 50 s after opening | [19](evidence/19-monitoring/alerts.txt) |
| Replica behind the first server under a write load, peak | | 12.2 s | [20](evidence/20-replication/lag.txt) |
| Replica caught up after the last write | | 10.7 s | [20](evidence/20-replication/lag.txt) |
| MySQL time used by monitoring | | 3.8 ms per 5 s (median) | [19](evidence/19-monitoring/README.md) |
| 320 customers, last 100 pieces | | 100 orders, 0 left | [11](evidence/11-checkout/oversell-demo.txt) |
| Orders lost to deadlocks, of 1,200 | 762 | 0 | [12](evidence/12-deadlocks/experiment.txt) |

**What it cost:** the seven indexes of step 6 added 6.8 GB. Partitioning blocked writes to `events` for 34 minutes.
One product sells to one customer at a time, about 25 to 30 orders a second.

**Disk:** the tables took 7.9 GB when loaded. The whole database was about 22 GB on 29 December, about 15 of them
`events`. That later figure was measured during the work but has no file in `evidence/`.

## Working method

Set by Yazan on 29 December 2026.

1. **One thread per task.** It holds that task and its review, then it is closed. The next step gets a new thread.
2. **Every prompt follows the template below, in English.** Yazan gets to see each prompt that is sent to a thread.
3. **Independent tasks run in parallel,** as smaller tasks that do not touch the same files.
   Heavy loads and timings run one at a time: there are 16 GB of RAM and one shared database.
4. **Codex takes every task it can.** Claude owns the schema, transactions, partitioning, backup and all reviews.
5. **Done means checked:** the step's check passes, the evidence is saved, the code is reviewed, and there is one commit.

### Prompt template

```markdown
# <verb + result>

**Goal:** the result wanted, and why it matters.
**Context:** the files, decisions and numbers needed. Start with PLAN.md and AGENTS.md.
**Scope:** may touch: <paths>. May not touch: <paths, containers, data>.
**Constraints:** project rules, versions, limits, what else is running now.
**Done when:** checks that pass or fail, each with its command. Not "looks good".
**Deliverable:** the commit, evidence/<step>/, and a short report: result, what was checked, what is still open.
```

It extends the four parts OpenAI recommends for Codex (goal, context, constraints, done when) with scope and
deliverable. Source: [Codex best practices](https://learn.chatgpt.com/docs/learn/best-practices).

## Open points

- **Contribution table:** how the work is split between the 3 members is still to do (step 23).
- **Disk:** the weekly full backup needs about 12.5 GB free on C:, a daily one 5.5 GB, or it is refused with a clear line.
  Free space moved between 6.5 and 24 GB on the evening of 29 December. Check it before Friday, 1 January 2027, 21:00.
- **Test data in `shopdb_full`:** 122 test orders counted after step 22 ([how](evidence/22-speed/README.md)), and three more: 7409104
  from step 25, 7409105 and 7409106 from step 26.
  Every run of a checkout check adds more, so count again before quoting row totals in the video.
- **Clean start:** the README was followed from a fresh clone with 1% of the data, up to an order in the browser
  ([evidence](evidence/23-clean-start/README.md)). Again on 31 December for the
  teammates' [HANDOFF.md](HANDOFF.md), with every scene's scripts ([evidence](evidence/23-clean-start/handoff.md)). It has not been tried on another computer.
- **Oversell test and search:** its backend writes its product 1, "The last mugs", into the shop's search index, because search sync stays on. MySQL is not touched. Not fixed in the
  script; the repair is in [HANDOFF.md](HANDOFF.md#scene-10-transactions-and-deadlocks-120--words). `SEARCH_SYNC_ENABLED=false` in `backend/oversell-demo.sh` would prevent it.
- **Partitions** exist until June 2027. Add the next month before then ([how](db/README.md)).
- **Git remote:** `main` is on the private repository [iiYazan30/shopsphere](https://github.com/iiYazan30/shopsphere). Scan
  new commits for secrets before each push. Commits carry the author's email address, so keep it private.
