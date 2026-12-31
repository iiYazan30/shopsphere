# Handoff: run ShopSphere and record your part of the video

For the AI assistant of a teammate (Emad Atout or Mohammed Abdulrahman), and readable by the teammate too. The code is finished. What is
left is a video of at most 15 minutes with three speakers. All three parts are here:
**speaker 1 is Mohammed Abdulrahman (12325046), speaker 2 is Yazan Mallah (12323508), speaker 3 is Emad Atout (12323509).**

1. [Rules](#1-rules-for-the-assistant) · 2. [The project](#2-the-project-in-five-minutes) · 3. [Setup](#3-setup) ·
4. [Before recording](#4-before-any-recording) · 5. [Speaker 1, Mohammed](#5-speaker-1-database-design-and-speed) ·
6. [Speaker 2, Yazan](#6-speaker-2-application-and-transactions) · 7. [Speaker 3, Emad](#7-speaker-3-operations) ·
8. [Different numbers](#8-what-will-differ-on-your-pc) · 9. [Problems](#9-when-something-fails)

---

## 1. Rules for the assistant

**How to work with the teammate**
- Speak Palestinian Arabic. Keep commands, file names and the English words of the video as they are.
- They have not seen this project. Work in small steps: one step, its check, then the next.
- Teach by asking. After each idea, let them say it in their own words, then correct them. Do not only summarise.
- The goal is the recording. There is no discussion with the instructor, so do not prepare one, and skip `video/QUESTIONS.md`.

**What you must not do**
- Do not change code, SQL, scripts or migrations, and do not commit or push. If something seems broken, stop and let the teammate ask Yazan.
- Never print a password or the contents of `.env`, in chat or on screen. Tell the teammate the *name* of the entry to copy.
- Do not delete Docker volumes, prune, or press "Reset to factory defaults". Ask first about anything that deletes data.
- `kit/` is the unmodified course kit. Leave it.

**Where this file and [AGENTS.md](AGENTS.md) differ:** AGENTS.md describes work on Yazan's PC. On a teammate's PC, loading `shopdb_full` as in
section 3 is the task. The other rules there still hold.

**Running commands**
- Every command is for **Bash, in the repository folder**. On Windows that is **Git Bash**. In PowerShell the word `bash` can start WSL instead, where
  these scripts were never tried. From PowerShell use the full path: `& "C:\Program Files\Git\bin\bash.exe" -c "..."`.
- Some commands start with `MSYS_NO_PATHCONV=1`. Keep it there, and never `export` it.
- Commands marked **LONG** can outlive an assistant's time limit. Let the teammate run them in their own Git Bash window, and check the result afterwards.
- One heavy job at a time.
- "In its own window" means a new Git Bash window that starts in the repository folder.
- The "Prepare" lists below replace [video/CHECKLIST.md](video/CHECKLIST.md), which was written for all three parts recorded on one PC.

---

## 2. The project in five minutes

ShopSphere is one website with **200 independent stores** in one MySQL database: about 6 million orders and 44 million events (page views, clicks,
searches). Shoppers buy, merchants manage only their own stores, an admin can suspend a store. It is the final project of Advanced Database
Systems. The website is there to show the database at work.

```
Browser ── React pages (5173) ── Spring Boot API (8081) ──┬── MySQL 8.4 (3307)      every fact: products, orders, stock, users
                                                          ├── Redis (6380)          carts and sign-in sessions
                                                          └── Elasticsearch (9200)  a copy of the products, for search
MySQL ── binlog-archive, backup-scheduler ── backups      MySQL ── mysql2 (3308): restore target or replica
MySQL + API ── collector ── Elasticsearch ── Kibana (5601): health board and alerts
```

Everything except the pages and the API runs in Docker.

| Idea | What we did | Why |
|---|---|---|
| Many stores, one database (multi-tenant) | Rows carry the store or its owner, and one class, `StoreAccess`, checks every merchant request | Another merchant's data answers 404, as if it did not exist |
| Indexes | Tried ten, kept seven | 5 statements a second became 576. Cost: 6.8 GB and slower inserts |
| Partitions | `events` is cut by month into 32 parts | A 7-day report opens one part. Every query on `events` gives a date |
| Checkout | One transaction, with a key for each attempt | All or nothing, and pressing twice gives one order |
| Deadlocks | Products are always locked in ascending id | 762 lost orders of 1,200 became 0 |
| Search | A trigger puts each product change in a queue table, and a worker sends it to Elasticsearch | A saved change is never forgotten. Prices still come from MySQL |
| Backup | Weekly full, daily changes, and the binary log copied all the time | A mistake can be undone without closing the shop |
| Replica | The second server follows the first by transaction number (GTID) | A live copy. It is not a backup: mistakes are copied too |
| Dates | Course data moved 105 days forward, so it ends on 27 December 2026 | Otherwise the 30-day dashboard would be empty |

All decisions with reasons: [PLAN.md](PLAN.md#decisions).

| Folder | In it |
|---|---|
| `backend/`, `frontend/` | The API and the pages |
| `db/` | Loading, `migration/` (the full schema, V1 to V22), indexes, partitions, deadlock experiment |
| `backup/`, `replication/`, `monitoring/`, `search/` | Operations, each with its scripts |
| `evidence/` | Saved measurements from Yazan's PC. "Saved" in the video means these |
| `video/` | [SCRIPT.md](video/SCRIPT.md) with the words to say, [CHECKLIST.md](video/CHECKLIST.md), and [dbeaver/](video/dbeaver/README.md) with the SQL files |
| `report/` | The PDF report. Its page 2 has the ERD that scene 6 shows |

---

## 3. Setup

### What the PC needs

| | Speaker 1 or 2 | Speaker 3 | Where the number comes from |
|---|---|---|---|
| Free disk before starting, SSD | **60 GB** | **90 GB** | Our sum, with room to spare; not measured on an empty PC |
| RAM | 16 GB | 16 GB | Yazan's PC. Nothing smaller was tried with the full data |
| Time for the full data | About **1 h 45 min** of loading | The same | 9 min generate + 22 min load + about 72 min schema and indexes, on Yazan's PC, added up from separate runs. A slower disk takes longer |
| Download | About 3 GB, once | The same | Docker images 2.7 GB, Maven 0.3, npm 0.1 |

The disk, measured on Yazan's PC: images 10 GB, generated files 6.5 (deleted later), database 24, two backup sets and archive 13, second server 23. While
`events` is partitioned both copies of it exist for a while. Docker's disk file grows and does not shrink by itself. It is on `C:` unless you moved it, so check the space there too when the repository is on another drive.

**A weaker PC.** With 8 GB of RAM or too little disk, use the 1% data to learn and rehearse ([smaller memory](#smaller-memory-for-practice-only)). Do **not** record
with it: the video says "six million orders". Record your part on a stronger PC, for example a teammate's or Yazan's.

**Other systems.** Everything was run on Windows 11 with Git Bash only. On **macOS and Linux nothing was tried**. Differences to expect on macOS:
`brew install bash coreutils gnu-sed`, and put the GNU versions first in `PATH`, because the scripts use GNU `sed -i`, `date -d`, `shuf` and `timeout`. The Docker images
exist for Apple chips. `MSYS_NO_PATHCONV=1` does nothing there. `.wslconfig` and `start-docker.ps1` are for Windows only.

### Stage 0. Programs

| Program | Windows | Check in a **new** Git Bash |
|---|---|---|
| Git with Git Bash | `winget install Git.Git` | `git --version` |
| Docker Desktop | `winget install Docker.DockerDesktop`, restart, open it once | `docker compose version` and `docker info` without an error |
| JDK 21 or newer | `winget install EclipseAdoptium.Temurin.21.JDK` | `java -version` |
| Maven 3.9 | Not in winget. Binary zip from <https://maven.apache.org/download.cgi>, unzip to `C:\Tools`, add its `bin` folder to `Path` | `mvn -v` shows 3.9 and Java 21 or newer |
| Node.js 24 | `winget install OpenJS.NodeJS.24` | `node -v` shows v24 |
| DBeaver Community | `winget install DBeaver.DBeaver.Community` | It opens |
| Chrome | Any recent version | |

On Windows, create `%USERPROFILE%\.wslconfig` with these lines, then run `wsl --shutdown` in PowerShell and start Docker Desktop again. If the file exists, change
only these values. The shutdown stops every WSL program and container, so ask the teammate first if they use others.

```ini
[wsl2]
memory=10GB
swap=4GB
```

Check: `docker info --format '{{.MemTotal}}'` shows about 10000000000.

If Docker says virtualization is off, it must be turned on in the BIOS. If `docker info` fails with `dockerInference`, see [section 9](#9-when-something-fails).

### Stage 1. Clone

The repository is private: accept Yazan's GitHub invitation first (email, or <https://github.com/iiYazan30/shopsphere/invitations>). Choose a short path without spaces or Arabic
letters, outside OneDrive.

```sh
git clone https://github.com/iiYazan30/shopsphere.git
cd shopsphere
```

Check: `ls HANDOFF.md compose.yaml kit/generator/generate.py` lists three files. "Repository not found" means the invitation is not accepted, or Git is
signed in as another GitHub user.

### Stage 2. Passwords

Git does not carry `.env`. This makes it, with a random password in every empty place. If a `.env` exists already, skip this stage: `cp` would replace it.

```sh
cp .env.example .env
for name in $(grep -oE '^[A-Z_]+(PASSWORD|KEY)=' .env); do sed -i -E "s/^$name\r?$/$name$(openssl rand -hex 16)/" .env; done
grep -cE '(PASSWORD|KEY)=[0-9a-f]{32}$' .env
```

Check: the last line prints `14`. Run this **once, before Stage 3**. The databases remember their first passwords, so do not make a new `.env` later.
Your passwords are your own. You do not need Yazan's.

### Stage 3. Servers

```sh
docker compose up -d --wait mysql redis elasticsearch
bash search/setup.sh
```

Check: `docker compose ps` shows three services as `healthy`, and the script prints `Search account ready.`
If a port is taken, change it in `.env` (`MYSQL_PORT`, `REDIS_PORT`, `ELASTIC_PORT`) and run it again. With another `MYSQL_PORT`, also add a line `DB_PORT=` with the same number, and use it in DBeaver instead of 3307.

### Stage 4. Data

**Quick try first (recommended, about 5 minutes).** 1% of the data shows that everything works before the long load:

```sh
MSYS_NO_PATHCONV=1 docker compose run --rm tools python generate.py --scale 0.01 --out /data/full
MSYS_NO_PATHCONV=1 docker compose exec mysql bash /db/load/load.sh
bash db/migrate.sh
```

Check: `load.sh` ends with `== loaded in`, and `migrate.sh` ends with a table whose last row is version 22, `Success`. Do Stage 5 with it, then
come back for the full data.

**Full data. LONG.** Plug the PC in, set sleep to "Never", close other programs. Stop the backend (Ctrl+C) if it runs.

```sh
docker compose stop backup-scheduler binlog-archive
rm -rf data/full
MSYS_NO_PATHCONV=1 docker compose run --rm tools python generate.py --scale 1 --out /data/full
```

Check: it ends with `done:` and `Manifest: /data/full/MANIFEST.json` (9 minutes for us), and `du -sh data/full` is about 6.5 GB. Then:

```sh
MSYS_NO_PATHCONV=1 docker compose exec mysql bash /db/load/load.sh --replace
```

`--replace` **drops the whole `shopdb_full` database** and builds it again. Here that is only the quick try. It also works when there is nothing yet.
Check: `== loaded in` (22 minutes for us). Then the schema:

```sh
bash db/migrate.sh
```

This is the longest part, about 72 minutes for us, and it is quiet for a long time: "partition events by month" alone took 34 minutes. Let it finish.
Check: version 22, `Success`. Then compare the counts:

```sh
MSYS_NO_PATHCONV=1 docker compose exec mysql bash /db/verify.sh
```

Expect 200 stores, 60,001 products, 1,500,001 customers, 6,000,000 orders, 14,395,922 order lines, 5,975,940 payments and 43,999,992 events. When they match, free 6.5 GB:

```sh
rm -r data/full
```

**If it stops half way** (sleep, power, full disk): free some space, then run the `load.sh --replace` command above, and `bash db/migrate.sh` after it. The first drops the half-finished database, so the second starts clean. If the generator itself stopped, start with that. So keep `data/full` until the counts match.

After you replace the quick try with the full data, empty the old carts and rebuild search:

```sh
docker compose exec redis redis-cli FLUSHDB
MSYS_NO_PATHCONV=1 docker compose exec elasticsearch bash -c 'for i in $(curl -s -u elastic:$ELASTIC_PASSWORD "http://127.0.0.1:9200/_cat/indices/products*?h=index"); do curl -s -u elastic:$ELASTIC_PASSWORD -X DELETE "http://127.0.0.1:9200/$i"; done'
```

The backend builds the search index again when it starts.

### Stage 5. Website

Build once, then start the backend in its own window and leave it open:

```sh
(cd backend && mvn -q -DskipTests package)
(cd frontend && npm install && npm run build)
```

```sh
cd backend && mvn spring-boot:run -Dspring-boot.run.profiles=demo
```

And the pages in a third window:

```sh
cd frontend && npx vite preview --port 5173 --strictPort
```

Check: <http://localhost:8081/actuator/health/readiness> says `UP`, <http://localhost:5173> shows the shop wall, and searching `mug` gives results. Search answers "unavailable" for a short time after the first start,
while its index is built. Then:

```sh
bash backend/isolation-demo.sh
```

Check: the last line is `== all as expected`.

| Sign in as | Is |
|---|---|
| `customer@demo.test` | A shopper with old orders |
| `merchant1@demo.test`, `merchant2@demo.test` | Owners of stores 1 and 181, and of 2 and 182 |
| `admin@demo.test` | The admin |

All use `DEMO_PASSWORD` from `.env`. The teammate opens the file and copies it; the assistant does not print it.

### Stage 6. DBeaver

Follow [video/dbeaver/README.md](video/dbeaver/README.md) (Arabic). Everybody needs the connection **main**, read-only. Speaker 3 also needs **replica**, which connects only after `replication/setup.sh`. Nobody needs **test** for the video. Nobody has tried its menus yet, so names may differ a little.
Check: `SELECT COUNT(*) FROM stores;` gives 200, and in the opened SQL file, after statement 0, `SELECT @@session.transaction_read_only;` gives 1.

### Stage 7. Backup services (speaker 3 only)

```sh
docker compose up -d --wait
```

The first full backup starts at once: about 6 GB, and it needs about 15 GB free. Check with `bash backup/backup.sh status` until it shows a time after `last full`.
Speakers 1 and 2 do not need this. If it runs anyway, stop it with `docker compose stop backup-scheduler`.

### Every day

| | |
|---|---|
| Start | Docker Desktop, then `docker compose up -d --wait mysql redis elasticsearch` (speaker 3: without the names), then the backend and pages of Stage 5 |
| Stop | Ctrl+C in both windows, then `docker compose --profile second --profile monitoring stop`. The data stays |
| Never | `docker compose down -v`. The `-v` deletes the whole database |

### Smaller memory, for practice only

For the 1% data on a weak PC. Create `compose.override.yaml` in the repository folder; Docker Compose reads it by itself. It stays on that PC: do not commit it. Then `docker compose up -d --wait mysql redis elasticsearch`.
This was tried with 1% of the data. For the full data, delete the file and run the same command again.

```yaml
services:
  mysql:
    command: ["--innodb-buffer-pool-size=256M", "--innodb-redo-log-capacity=256M", "--innodb-flush-log-at-trx-commit=1",
      "--local-infile=ON", "--slow-query-log=ON", "--slow-query-log-file=/var/lib/mysql/slow.log", "--long-query-time=0.5",
      "--log-slow-extra=ON", "--max-connections=300", "--gtid-mode=ON", "--enforce-gtid-consistency=ON",
      "--binlog-expire-logs-seconds=604800", "--log-bin-trust-function-creators=ON"]
    mem_limit: 1200m
  elasticsearch:
    environment: { ES_JAVA_OPTS: "-Xms512m -Xmx512m" }
    mem_limit: 1100m
```

---

## 4. Before any recording

**The words to say are in [video/SCRIPT.md](video/SCRIPT.md)**, under "Say" of each scene. They are kept only there, so there is one version. The tables below give the rest: what to open,
what to type, what must appear, and what it means. Practise the words until they sound like your own.

**The rule: say only what your own screen shows.** A number in ⟨brackets⟩ is read from your screen. Saved numbers from `evidence/` are from Yazan's PC: say "in our saved test".
Never show an old output as if it were live. Cut only waiting time, and write "waiting cut" on screen. If something fails, record it again.

- [ ] The **full** data is loaded and the counts of Stage 4 match.
- [ ] PC plugged in, sleep off, notifications off, other programs closed.
- [ ] `.env` closed. DBeaver connected before recording starts, so no password window opens.
- [ ] Chrome at 100% zoom and at least 1440 wide, Git Bash at least 170 columns, large fonts.
- [ ] Not around **21:00**, if the backup services run: a backup starts then.
- [ ] Every scene of your part was run once without recording.
- [ ] A screen recorder that shows the whole screen and records the microphone is tried, for example OBS Studio. Agree with Yazan on one format, such as 1080p MP4,
      one file for each scene (`scene-07.mp4`), and how you send them.
- [ ] Record soon. The data ends on 27 December 2026, so the merchant's 30-day numbers shrink every day and are empty from about 26 January 2027.

In DBeaver, always: cursor in **one** statement, **Ctrl+Enter**. Never run the whole file. A plan is one long cell: click it and press **F7**. First run statement **0** of the file (`3-replica.sql` has none).

---

## 5. Speaker 1: database design and speed

**Mohammed Abdulrahman (12325046). Scenes 1, 6, 7, 8, 9. Together 4:40.** You show how big the data is, how it is organised, and how we made it fast.

### Understand these first

1. **Table, row, key.** `orders` has six million rows. The primary key finds one row at once.
2. **Index:** like the index of a book. Without it MySQL reads every page (table scan). With it, it jumps to the place. Every index must also be updated at each insert, and takes space.
3. **`EXPLAIN`** shows MySQL's plan without running the query. **`EXPLAIN ANALYZE`** runs it and shows the real time and rows.
4. **Partition:** one table stored as parts, here one for each month. A query with a date opens only the months it needs.
5. **Migration:** a numbered SQL file that changes the schema. MySQL remembers which ones ran, so every PC gets the same schema.

Ask yourself: why not index every column? Why does a query without a date open all 32 parts?

**Read in this order:** the scenes in [SCRIPT.md](video/SCRIPT.md), [1-database.sql](video/dbeaver/1-database.sql), [evidence/03-before](evidence/03-before/README.md),
[evidence/06-indexes](evidence/06-indexes/README.md), [evidence/07-partitions](evidence/07-partitions/README.md), and page 2 of [the report](report/DB102-Final-08-ShopSphere.pdf).

### Prepare

1. Servers, backend and pages are on (Stage 5). Kibana and `mysql2` are off.
2. DBeaver: connection **main**, open `video/dbeaver/1-database.sql`, run statement 0.
3. Run the statement SCENE 1 once. The first time is slow (33 s for us), later it takes about 6 s.
4. Make the ranking for scene 7, about a minute. Then do **not** restart MySQL until scene 7 is recorded:

```sh
DATED=1 DURATION=60 bash db/baseline/measure.sh data/video/workload
```

### Scene 1. The project and its size (0:45) · [words](video/SCRIPT.md#scene-1-the-project-and-its-size-speaker-1-045)

| Window | Do | Must appear | What it means |
|---|---|---|---|
| Chrome, <http://localhost:5173> | Move the mouse slowly over some shelves | Each shelf lights up | One website; every shelf is a category |
| DBeaver, `1-database.sql` | Ctrl+Enter on **SCENE 1**, just before you talk about it | 200 stores, 60001 products, 43999992 events, 6000000 orders or a few more | The size is real and counted live. Orders grow when somebody buys |

Say that the wall is a computer-generated picture.

### Scene 6. Schema and ERD (0:40) · [words](video/SCRIPT.md#scene-6-schema-and-erd-speaker-1-040)

| Window | Do | Must appear | What it means |
|---|---|---|---|
| The report PDF, page 2, full screen | Zoom until table names can be read | The ERD with 12 tables | Eight tables from the course, four of ours: users, audit log, checkout requests, search queue |
| DBeaver | **SCENE 6** | 22 rows, version 22 on top, `success` 1 | The schema was built by 22 numbered files, never by hand |

### Scene 7. The slowest queries (1:10) · [words](video/SCRIPT.md#scene-7-t01-the-slowest-queries-speaker-1-110)

| Window | Do | Must appear | What it means |
|---|---|---|---|
| [evidence/03-before/README.md](evidence/03-before/README.md), on GitHub or in an editor preview | Point at the table of ten queries and their causes | 879.9 s in place 1 | **Saved** result from 28 December, before our indexes. Say "saved" |
| DBeaver | **SCENE 7** | 10 rows, `timeouts` 0 everywhere | The ranking **now**, on your PC, after the one-minute workload |

Read the highest `avg_ms` from your own screen; it was 356.9 on Yazan's PC. If the table is empty, MySQL was restarted: run the workload again.

### Scene 8. Indexes and their cost (1:05) · [words](video/SCRIPT.md#scene-8-t02-indexes-and-their-cost-speaker-1-105)

| Window | Do | Must appear | What it means |
|---|---|---|---|
| DBeaver | **8a**, then F7 | `Table scan on orders`, about 6e+6 rows, some seconds | The index is hidden from this one query, so MySQL reads all orders to find one |
| DBeaver | **8b**, F7 | `Rows fetched before execution`, 1 row, under 1 ms | With the index it goes straight to the row |
| DBeaver | **8c**, F7 | `Table scan on p`, about 5.98e+6 rows | The same for refunds: all payments are read |
| DBeaver | **8d**, F7 | `Covering index range scan ... idx_payments_status_created`, 26893 rows | "Covering": the index holds all needed columns of `payments` |
| [evidence/06-indexes/README.md](evidence/06-indexes/README.md) | Show "Kept" and "What the indexes cost" | 7 kept, 6.8 GB | Saved. Indexes are not free: more disk, slower inserts |

`IGNORE INDEX` changes nothing in the database. Cut the wait of 8a and 8c.

### Scene 9. Partitions (1:00) · [words](video/SCRIPT.md#scene-9-t06-partitions-speaker-1-100)

| Window | Do | Must appear in the column `partitions` | What it means |
|---|---|---|---|
| DBeaver | **9a** | `p2026_12` | Seven days of one store: MySQL opens December only |
| DBeaver | **9b**, F7 on the cell | All 32 names | No date, so it has to look everywhere |
| DBeaver | **9c** | `p2026_12` | The same question with a day: one part again |

Make the column wide before recording. `EXPLAIN` does not run the query, so the answer is immediate.

---

## 6. Speaker 2: application and transactions

**Yazan Mallah (12323508). Scenes 2, 3, 4, 5, 10. Together 5:10.** You show the shop being used, that stores are separated, and that orders stay correct when many people buy at once.

### Understand these first

1. **Transaction:** several changes that count as one. Either stock, order, lines and payment are all saved, or none of them.
2. **Lock:** while one buyer takes a piece of stock, the next one waits a moment. So the last piece is not sold twice.
3. **Deadlock:** A holds product 1 and wants 2, B holds 2 and wants 1. Nobody can go on, and MySQL cancels one. If everybody takes the lower number first, it cannot happen.
4. **Tenant isolation:** all stores are in the same tables, so the server must check at every request that the store belongs to this merchant.
5. **404 and not 403:** "not found" does not reveal that the other store's order exists.
6. **Search copy:** Elasticsearch finds products; price and stock always come from MySQL.

Ask yourself: what would go wrong if stock were taken and then the payment failed, without a transaction?

**Read in this order:** the scenes in [SCRIPT.md](video/SCRIPT.md), [2-application.sql](video/dbeaver/2-application.sql), [evidence/11-checkout](evidence/11-checkout/README.md),
[evidence/12-deadlocks](evidence/12-deadlocks/README.md), [evidence/08-auth](evidence/08-auth/README.md), and lines 47 to 112 of [OrderWriter.java](backend/src/main/java/com/shopsphere/checkout/OrderWriter.java).

### Prepare

1. Servers, backend and pages on (Stage 5), and the backend **built** (`mvn -q -DskipTests package`). Kibana and `mysql2` off.
2. Two Chrome profiles: the **shopper**, signed in as `customer@demo.test`, cart empty; the **merchant**, signed out at <http://localhost:5173/signin>.
3. In both: F12, **Network**, filter **Fetch/XHR**, panel at the bottom. In the merchant's **Console**, type `allow pasting` once.
4. DBeaver: connection **main**, open `video/dbeaver/2-application.sql`, run statement 0.
5. Search `mug`. If a product that is not a mug appears (`Travel Steel Seeds Pack`), see the note under scene 10.
6. Place one order off camera, because the first one after a start is slower. Empty the cart again.

**Record scenes 2, 3, 4 and 5 in this order.** Scene 5 shows what scenes 2 and 3 did.

### Scene 2. A shopper buys (1:35) · [words](video/SCRIPT.md#scene-2-a-shopper-buys-speaker-2-135)

Window: the shopper's Chrome, on the shop wall.

| # | Click or type | Must appear | What it means |
|--:|---|---|---|
| 1 | The lamp on the **Home** shelf | The camera moves in, the category opens | Products come from MySQL |
| 2 | **Shop wall** in the header | The wall again | |
| 3 | `mu` in the search box, then the suggestion **Mug**, "in Home" | `Results for "Mug"` | Elasticsearch found them |
| 4 | Tick **In stock only**, **Currency** → `ILS`, **Sort by** → **Price, low to high** | Three chips: Home, In stock only, ILS | Price sorting needs one currency |
| 5 | **+** on the second product, then **Checkout** in the notice | "Added to your cart", then the checkout page | The cart lives in Redis |
| 6 | City `Nablus`, Country **Palestine**, keep the card, **Place order** | "Thank you. Your order is placed." and a `checkout` line in Network | One transaction. Read its time from the panel |
| 7 | **My orders** | The new order on top | |

The payment is simulated. Every take makes a real order in your own database, which is fine. Empty the cart before each take.

### Scene 3. A merchant manages a store (1:05) · [words](video/SCRIPT.md#scene-3-a-merchant-manages-a-store-speaker-2-105)

| # | Window | Click or type | Must appear | What it means |
|--:|---|---|---|---|
| 1 | Merchant's Chrome | Sign in as `merchant1@demo.test` | The overview with sales, a chart, and a `dashboard` line in Network | A merchant sees only their own stores |
| 2 | Same | Open <http://localhost:5173/merchant/1/products/1>, **Title** → `Quillwort Seeds Pack`, **Save** | "Saved." | The trigger also puts this change in the search queue |
| 3 | Same, **Stock** | Quantity `5`, **Add** | "In stock: 0" becomes "In stock: 5" | |
| 4 | Shopper's Chrome | Search `quillwort`, Enter | The product, in stock | The change reached search. If not yet, wait two seconds |

Nobody has saved these two changes in a rehearsal yet, so try them well before recording. **After scene 5** put it back: title `Travel Steel Seeds Pack`, and **Take away** 5.

### Scene 4. One store cannot reach another (0:40) · [words](video/SCRIPT.md#scene-4-one-store-cannot-reach-another-speaker-2-040)

| Window | Type | Must appear | What it means |
|---|---|---|---|
| Git Bash | `bash backend/isolation-demo.sh` | Every line starts with `ok`, last line `== all as expected` | Merchant 1 gets 200 for their order and 404 for the order of merchant 2 |
| Merchant's Chrome, Console | The `fetch(...)` line of [scene 4 in the script](video/SCRIPT.md#scene-4-one-store-cannot-reach-another-speaker-2-040) | `404` | A write to the other store is refused too. The identity comes from the session, not the address |

401 or 403 in the console means you are not signed in as merchant 1.

### Scene 5. The same order inside the database (0:30) · [words](video/SCRIPT.md#scene-5-the-same-order-inside-the-database-speaker-2-030)

| Window | Do | Must appear | What it means |
|---|---|---|---|
| DBeaver, `2-application.sql` | First **SCENE 5** statement | Your order, `paid`, `captured`, `amount` equal to `total` | The website's order, joined from four tables |
| DBeaver | Second **SCENE 5** statement | Your two edits on top, by `merchant1@demo.test`: the title, and stock 0 to 5 | A trigger in MySQL wrote who changed what |

Times are UTC, two hours behind in winter. Now undo scene 3.

### Scene 10. Transactions and deadlocks (1:20) · [words](video/SCRIPT.md#scene-10-t04-and-t05-transactions-and-deadlocks-speaker-2-120)

One after the other, **never together**: both use the test database `shopdb_test`.

| # | Window | Do | Must appear | What it means |
|--:|---|---|---|---|
| 1 | An editor or GitHub, [OrderWriter.java](backend/src/main/java/com/shopsphere/checkout/OrderWriter.java) | Show lines 47 to 112 for 30 seconds, then the `UPDATE` in lines 114 to 118 | The steps of one order, and how stock is taken | Request key, lock, stock, total, order, lines, payment: one transaction |
| 2 | Git Bash | `bash video/dbeaver/oversell-keep.sh` (about 45 s) | `201: 100 customers`, `409: 220 customers` | 320 people want 100 pieces: exactly 100 get one |
| 3 | DBeaver, connection **main** | **SCENE 10** | 0, 100, 100, 100, 0 | No stock left, nothing sold twice, nothing half finished |
| 4 | Git Bash | `bash db/deadlocks/run.sh` (about a minute) | Last row of its table: 1200 placed, 0 deadlocks, 0 lost | Rows: cart order, only retry, then ascending id with retry |

Read the numbers of the first two rows from your screen; they change each time. Cut only the waiting. If a test stops half way: `bash db/test-db.sh drop`, then again.

**After every run of the oversell test,** search has a wrong entry for product 1: the test's backend writes its own product, "The last mugs", into the shop's search index. MySQL is not touched. Repair it before
scene 2: sign in as `merchant1@demo.test`, open <http://localhost:5173/merchant/1/products/1>, change the title, **Save**, change it back, **Save**.

---

## 7. Speaker 3: operations

**Emad Atout (12323509). Scenes 11, 12, 13, 14, 15. Together 4:45.** You show backups, a disaster and its repair, the second server, and the health board.

### Understand these first

1. **Full and daily backup:** the full one copies everything, the daily one only pages changed since the backup before it.
2. **Binary log:** MySQL's diary of every change. Backup + diary = any moment in between.
3. **GTID:** the number of a transaction. With it we can say "everything before *this* one".
4. **RPO and RTO:** how much data we can lose, and how long the repair takes.
5. **Replica:** a second server that repeats every change of the first a little later. The delay is the **lag**. A mistake is repeated too, so it is not a backup.
6. **Alert:** a rule that looks at the measurements and reports, for example a transaction that stays open for 30 seconds.

Ask yourself: if somebody sets all prices to zero, why does the replica not help, and why do we not simply put the whole shop back to yesterday?

**Read in this order:** the scenes in [SCRIPT.md](video/SCRIPT.md), [3-operations.sql](video/dbeaver/3-operations.sql), [3-replica.sql](video/dbeaver/3-replica.sql), [backup/README.md](backup/README.md),
[evidence/18-pitr](evidence/18-pitr/README.md), [evidence/20-replication](evidence/20-replication/README.md), [monitoring/README.md](monitoring/README.md).

### Prepare

The second server and Kibana do not fit in memory together, so there are two rounds: **scenes 11, 12, 13**, then **scenes 14, 15**. Do scenes 11 to 13 in this order, because each needs the one before.

For scenes 11 to 13:
1. Stages 5 and 7 are done, and the backend is built. **Stop the backend** (Ctrl+C). Kibana off: `docker compose --profile monitoring stop kibana collector`.
2. At least 20 GB free, or 45 GB if the second server was never filled: `df -h .`
3. A fresh backup makes the restore short. Two to three minutes:

```sh
bash backup/backup.sh full
bash backup/backup.sh daily
```

4. DBeaver: connection **main**, open `video/dbeaver/3-operations.sql`, run statement 0. Keep **replica** disconnected.

### Scene 11. The backup schedule (0:50) · [words](video/SCRIPT.md#scene-11-t07-the-backup-schedule-speaker-3-050)

| Window | Type | Must appear | What it means |
|---|---|---|---|
| Git Bash | `bash backup/backup.sh status` | `last full ..., last backup ..., next full ..., next daily ...` | Backups start by themselves: Friday 21:00 full, every day 21:00 |
| Git Bash | `MSYS_NO_PATHCONV=1 docker compose exec -T backup-scheduler tail -15 /backups/schedule/history.log \| cut -c1-170` | `SCHEDULE`, `FIRST`, `START`, `DONE` | The history of the scheduler. Backups you type by hand are not in it |

**Your history is not Yazan's.** The script says "the MISSED and FAILED lines are from our own test". On a new PC they are not there. Choose one:
- leave that sentence out; or
- make the lines first with `bash backup/schedule-demo.sh --no-full` (about 8 minutes). Then the sentence is true.

"At most 271 milliseconds" is from our saved test, so say "in our saved test". Your own number comes in scene 12.
Then stop the scheduler, so it does not start during scene 12: `docker compose stop backup-scheduler`. To record scene 11 again, start it with `docker compose up -d backup-scheduler`.

### Scene 12. A mistake, and the way back (1:35) · [words](video/SCRIPT.md#scene-12-t07-a-mistake-and-the-way-back-speaker-3-135)

| # | Window | Do | Must appear | What it means |
|--:|---|---|---|---|
| 1 | Git Bash | `bash backup/pitr-demo.sh` (about 10 minutes) | Step 2: `60001 products now cost 0` | The script really breaks all prices, and keeps placing orders |
| 2 | DBeaver, `3-operations.sql` | **SCENE 12** when step 5 begins | `free_products` 60000 | All but the one the merchant corrected by hand |
| 3 | Git Bash | Wait. Cut this wait; the clock on the left shows the real time | Step 4 the transaction, step 5 the restore, step 6 the prices | Restore on the **second** server to just before the mistake, copy only the prices back |
| 4 | DBeaver | The same statement after step 6 | `free_products` 0 | Repaired, and the shop never closed |
| 5 | Git Bash | Show the end | Lines with `PASS`, the RPO and RTO, `PASSED` | All orders are still there. Read **your** order count and RTO |

**Do not close the window half way:** the script is what puts the prices back. If it prints `THE SHOP STILL HAS WRONG PRICES`, run the command in that line at once.
Nobody else may order meanwhile: the script compares every new order with its own. The script runs its own copy of the backend, on port 8083.
Every run adds test orders and about 120,000 audit rows, and can use about 5 GB of disk. One rehearsal and one or two takes are fine; look at `df -h` before each.

### Scene 13. The replica (0:55) · [words](video/SCRIPT.md#scene-13-t08-the-replica-speaker-3-055)

First, off camera, turn the second server into a replica. It works only after scene 12, or after `bash backup/restore.sh`:

```sh
bash replication/setup.sh
```

| Window | Do | Must appear | What it means |
|---|---|---|---|
| DBeaver, connection **replica**, `3-replica.sql` | Statement **1** | `server` 2, `refuses_writes` 1 | You are on the second server, and it is read-only |
| Same | Statement **2** | ON, ON, 0, 0 | One thread fetches changes, one applies them, no errors |
| Same | Statement **4** | An error with `--super-read-only` | The error is what we want: even root cannot write here |
| Git Bash | `bash replication/demo.sh` (about 4 minutes) | `Peak lag`, `PASS  the transactions and all 13 tables are identical` | Under heavy load it falls behind, then catches up |
| Chrome | Open the file `data/replication/lag.svg` | The curve goes up and comes back to 0 | Your own chart. Read **your** peak |

### Scene 14. Kibana and an alert (1:10) · [words](video/SCRIPT.md#scene-14-t09-kibana-and-an-alert-speaker-3-110)

Prepare, off camera:

1. `docker compose --profile second stop mysql2`, then start the backend and the pages again (Stage 5). The backend must be on port 8081: the collector reads that one.
2. `bash monitoring/setup.sh`. Check: `ShopSphere health dashboard and rules are ready in Kibana.`
3. Open <http://127.0.0.1:5601>, sign in as `elastic` with `ELASTIC_PASSWORD`, then **Dashboards → ShopSphere health**. The oldest transaction and the alerts are in different places on the board: practise the scroll. Before another take, wait until the old alert has cleared.
4. In another Git Bash, just before recording: `node monitoring/load.mjs --seconds 180 --workers 4`

| Window | Do | Must appear | What it means |
|---|---|---|---|
| Chrome, the board | Point at traffic, response time, errors, locks | Moving lines | A small program reads MySQL and the backend every 5 seconds |
| Git Bash | `bash monitoring/long-transaction.sh` (about a minute) | `open`, then `fired` | It opens a transaction and leaves it open, on purpose |
| Chrome | Show "oldest transaction" and "Alerts, newest first" | The line crosses the red limit, a new alert row | The rule saw it after 30 seconds and reported it |
| Git Bash | Show the end | `kill`, `recovered`, `PASS \| the long transaction fired and recovered.` | The script closed it, and the alert cleared by itself |

### Scene 15. Limits and end (0:15) · [words](video/SCRIPT.md#scene-15-limits-and-end-speaker-3-015)

Chrome, the shop wall. Only the closing words: one computer, one disk, a simulated payment.

Afterwards: `docker compose --profile monitoring stop collector kibana`, and `docker compose up -d backup-scheduler` if you want the backups on again.

---

## Self-test, for every speaker

Do not record until both are true:

- [ ] I ran **every** step of my part once on my own PC, with the full data, and saw what the table says.
- [ ] I can say each scene in my own words, and explain what every number on the screen means, without reading.

Assistant: check this by asking for one scene at a time, in any order. "What do you open? What do you type? What does this number mean?"

---

## 8. What will differ on your PC

| The same after loading the full data | Different, so read your own screen |
|---|---|
| Counts after loading, store and product ids, names, the demo accounts | Every time in ms or seconds |
| Table and index names, partitions, 22 migrations | Order numbers of new orders, and the total number of orders after you buy |
| Order `S001-00500000`; product 1 `Travel Steel Seeds Pack` with stock 0 | Lost orders in the first two rows of the deadlock test |
| 100 orders of 320 attempts; 0 deadlocks in the last row | RPO, RTO, orders during scene 12, replica lag, alert seconds |
| The saved files in `evidence/` | The scheduler's history: it starts empty |

**With 1% of the data, some steps cannot look right:** product 1 has another name and stock, order `S001-00500000` does not exist, product 2544 is in another store, plans show other row counts, and the difference
between "with" and "without index" is small. That is expected, and one more reason not to record with it.

## 9. When something fails

| You see | Do |
|---|---|
| `dockerInference: The file cannot be accessed` | Quit Docker Desktop, then in PowerShell: `powershell -ExecutionPolicy Bypass -File tools/start-docker.ps1` |
| `isolation-demo.sh` prints nothing | The backend is off |
| `set it in .env` from Docker Compose | Stage 2 was skipped, or you are not in the repository folder |
| `Access denied` for MySQL | `.env` was made again after the first start. Bring the old file back. If it is gone, ask Yazan |
| `shopdb_full already has 8 tables` | Data is loaded already. Only for a fresh start: `load.sh --replace` |
| `port is already allocated` | Change the port in `.env` (Stage 3). These must be free, close what uses them: 8081 (backend), 5173 (pages), 8082 (scene 10), 8083 (scene 12) |
| A container restarts, or `Exited (137)` | Too little memory. Check `.wslconfig`, close programs, do not run Kibana and `mysql2` together |
| Paths such as `C:/Program Files/Git/data` in an error | `MSYS_NO_PATHCONV=1` is missing before that one command |
| Many scripts fail with `/tmp/...` not found | `MSYS_NO_PATHCONV` was exported. Open a new Git Bash |
| `Unable to access jarfile` | `(cd backend && mvn -q -DskipTests package)` |
| `Port 5173 is already in use` | Another copy of the pages runs. Stop it |
| Search is unavailable | `docker compose ps`: is `elasticsearch` healthy? Then `bash search/setup.sh`. After a first start wait a minute |
| `too little disk space` from a backup | It needs about 15 GB free the first time. Free some space; nothing was deleted |
| `mysql2 is not an unbroken older state` | `bash backup/restore.sh`, then `bash replication/setup.sh` |
| `Start the monitoring collector first` | `bash monitoring/setup.sh`, with the backend running |

Anything else: read the message together, look in the README of that folder, and if the fix would change code or delete data, stop and ask Yazan.
