# ShopSphere

A multi-tenant marketplace on MySQL 8.4, built for Advanced Database Systems (10636415, DB-102), Fall 2026, group 08.
200 stores share one database with 6 million orders and 44 million clickstream events. Shoppers browse, search and
order; merchants manage only their own stores; an admin can suspend a store.

**The project is finished.** What is left is the video. **Emad and Mohammed: start with [HANDOFF.md](HANDOFF.md).** It has the setup with a check after each stage,
and what each of the three speakers opens, types and sees: Mohammed is speaker 1, Yazan 2, Emad 3. The prompt for your AI assistant is in [video/TEAM-PROMPT.md](video/TEAM-PROMPT.md).

**Stack:** MySQL 8.4, Redis 8, Elasticsearch 9.5 and Kibana in Docker; Spring Boot 4.2 on Java 21; React 19 with Vite.

## What you need

- Docker Desktop, Git, JDK 21 or newer, Maven 3.9 and Node.js 24. [How to install them on Windows](HANDOFF.md#stage-0-programs).
- 16 GB of RAM, and an SSD. For the full data 60 GB of free disk, or 90 GB with backups, restore and replica. These two are sums of measured parts, with some
  room; an empty PC was not tried. The small data needs about 15 GB, most of it Docker images (an estimate).
- Tried on Windows 11 only. On macOS and Linux nothing was tried; [expected differences](HANDOFF.md#what-the-pc-needs).
- A Bash terminal, opened in the repository folder. On Windows use Git Bash. Some commands below start with
  `MSYS_NO_PATHCONV=1`: it stops Git Bash from rewriting paths such as `/data/full`, and changes nothing on other systems.
  Never `export` it: the isolation and speed scripts fail when it stays on.

On Windows, also cap Docker's memory in `%USERPROFILE%\.wslconfig`, then run `wsl --shutdown` and restart Docker Desktop:

```ini
[wsl2]
memory=10GB
swap=4GB
```

## Run it

**1. Passwords.** They live in `.env`, which Git ignores. This creates the file and fills every empty password with a
random one:

```sh
cp .env.example .env
for name in $(grep -oE '^[A-Z_]+(PASSWORD|KEY)=' .env); do sed -i -E "s/^$name\r?$/$name$(openssl rand -hex 16)/" .env; done
```

**2. Servers.** Only these three for now: the backup services need the account and tables that steps 3 and 4 create.

```sh
docker compose up -d --wait mysql redis elasticsearch
bash search/setup.sh
```

**3. Data.** Generate **one** of the two sizes, then load it. Both have the same 200 stores and use the same commands.

```sh
MSYS_NO_PATHCONV=1 docker compose run --rm tools python generate.py --scale 0.05 --out /data/full   # small: 300,000 orders, 2.2M events
MSYS_NO_PATHCONV=1 docker compose run --rm tools python generate.py --scale 1 --out /data/full      # full: 6M orders, 44M events, 6.5 GB
```

```sh
MSYS_NO_PATHCONV=1 docker compose exec mysql bash /db/load/load.sh
```

**4. Our schema.** Adds our tables, indexes, partitions and limited accounts, then starts the backup services:

```sh
bash db/migrate.sh
docker compose up -d --wait
MSYS_NO_PATHCONV=1 docker compose exec mysql bash /db/verify.sh     # optional: row counts, dates and sizes
rm -r data/full                                                     # optional: the CSV files are no longer needed
```

On our PC the full data took 9 minutes to generate, 22 to load, and about 72 for `db/migrate.sh` (the sum of its steps; partitioning `events` alone
took 34). Do not let the PC sleep. After a stop half way: `load.sh --replace`, which drops the whole database, then `db/migrate.sh` again. The
measurements in `evidence/` are all from the full data. More about loading: [db/README.md](db/README.md).

**5. Backend and pages.** Each in its own terminal:

```sh
cd backend && mvn spring-boot:run -Dspring-boot.run.profiles=demo
```

```sh
cd frontend && npm install && npm run dev
```

Open <http://localhost:5173>. The backend fills the search index by itself after its first start.

| Sign in as | To see |
|---|---|
| `customer@demo.test` | Cart, checkout and order history |
| `merchant1@demo.test`, `merchant2@demo.test` | Products, orders and dashboard of their own stores |
| `admin@demo.test` | Every store, and suspending one |

All four use the `DEMO_PASSWORD` from `.env`.

**Stop and start again.** Ctrl+C in both terminals, then `docker compose --profile second --profile monitoring stop`. The data stays. Next time:
`docker compose up -d --wait` and step 5. Never `docker compose down -v`: it deletes the database.

**Optional parts:** [Kibana health board and alerts](monitoring/README.md), [backup and restore](backup/README.md),
[live replica](replication/README.md).

## Test

With the servers of step 2 running and the schema of step 4 in place:

```sh
bash backend/test.sh                          # every backend test, on a throwaway database
bash db/test-migrations.sh                    # every migration on an empty database, and the limits of each account
cd frontend && npm test && npm run build
```

Run one at a time: the first two create and drop the same database, `shopdb_test`.

## Where things are

| Folder | What is in it |
|---|---|
| [`backend/`](backend/README.md) | Spring Boot API: endpoints, tenant isolation rules, tests, oversell demo |
| [`frontend/`](frontend/README.md) | React application |
| [`db/`](db/README.md) | Loading, migrations, accounts, indexes, partitions, deadlock experiment |
| [`docs/`](docs/erd.md) | The ERD, and the [theme specification](docs/theme/SPEC.md) |
| [`evidence/`](evidence/) | Measurements of every step, with the commands that produced them |
| [`backup/`](backup/README.md) | Backup, restore and point-in-time recovery |
| [`monitoring/`](monitoring/README.md) | Metrics collector, Kibana board, alerts |
| [`replication/`](replication/README.md) | The second server as a replica, and its lag |
| [`video/`](video/README.md) | The video script, its checklist, and the SQL files for DBeaver |
| [`report/`](report/README.md) | The final report and what builds it |
| [`search/`](search/setup.sh) | Creates the search account in Elasticsearch |
| [`kit/`](kit/SOURCE.md) | Unmodified course kit: schema, data generator, workload |
| [`tools/`](tools/Dockerfile) | Container for the kit's Python programs, and the Docker Desktop fix below |

**Full DDL:** [`db/migration/`](db/migration), in order from V1 (the course's tables) to the newest.
**Schema for hand-in:** [`schema/`](schema) has the final DDL in one file, and the ERD as PNG and PDF.
**Plan and decisions, with reasons:** [PLAN.md](PLAN.md). **Main results in one table, each with its evidence:** [PLAN.md](PLAN.md#results).

## Pictures

**Product photos** come from the [Amazon Berkeley Objects (ABO) dataset](https://amazon-berkeley-objects.s3.amazonaws.com/index.html),
licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

- Credit for the data, including all images: Amazon.com.
- Credit for building the dataset: Matthieu Guillaumin, Thomas Dideriksen, Kenan Deng, Himanshu Arora, Arnab Dhua,
  Xi (Brian) Zhang, Tomas Yago-Vicente (Amazon.com), Jasmine Collins, Shubham Goel, Jitendra Malik (UC Berkeley).
- Changes made: photos were cropped, centred on white, resized and converted to WebP. On some, a small brand mark was
  painted out or the picture was cropped to one object. [`manifest.json`](frontend/src/photos/manifest.json) lists the
  changes and the source item of each photo.
- Amazon.com and UC Berkeley do not endorse this project. A photo shows the type of product, not the exact item.
- Paper: Collins et al., "ABO: Dataset and Benchmarks for Real-World 3D Object Understanding", CVPR 2022.

**Computer-generated:** the shop wall, and 83 of the 346 product pictures, marked `"generated": true` in the same file
([which types, and how](frontend/src/photos/README.md)).

## When something is in the way

- **Ports:** MySQL 3307, Redis 6380, Elasticsearch 9200, Kibana 5601, second MySQL 3308, API 8081, pages 5173. All but
  the last two can be changed in `.env`. If you change `MYSQL_PORT`, add `DB_PORT` with the same number for the backend.
- **"set it in .env":** step 1 was skipped, or the terminal is not in the repository folder.
- **"Access denied" from MySQL:** `.env` was made again after the first start. The databases keep their first passwords, so bring the old file back.
- **Paths such as `C:/Program Files/Git/...` in an error:** `MSYS_NO_PATHCONV=1` is missing before that command.
- **Search is unavailable:** wait a minute after the first start; then check that `elasticsearch` is healthy and run `bash search/setup.sh`.
- **Out of memory (a container exits with 137):** check `.wslconfig`, and never run Kibana and the second MySQL server together.
- More, with fixes: [HANDOFF.md](HANDOFF.md#9-when-something-fails).
- **"dockerInference: The file cannot be accessed by the system":** press Quit in Docker Desktop, never "Reset to factory
  defaults", which erases every database and backup. Then run this in PowerShell. It moves leftover socket files aside
  and starts Docker:

```powershell
powershell -ExecutionPolicy Bypass -File tools/start-docker.ps1
```
