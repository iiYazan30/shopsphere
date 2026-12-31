# Working in this repo

ShopSphere is a multi-tenant marketplace on MySQL 8.4, for a university database course.
**Helping Emad or Mohammed to set up or record? Read [HANDOFF.md](HANDOFF.md) first;** it says which rules below change on their PC.
**Read [PLAN.md](PLAN.md) first:** steps and their status, decisions with reasons, and the prompt template.

## Run

From the repo root, in Git Bash unless noted. Setup and passwords: [README.md](README.md).

```sh
docker compose up -d --wait                                         # MySQL on 3307, Redis on 6380, search on 9200
cd backend && mvn spring-boot:run -Dspring-boot.run.profiles=demo   # API on http://localhost:8081
cd frontend && npm install && npm run dev                           # pages on http://localhost:5173
```

Docker Desktop fails on `dockerInference`? `powershell -ExecutionPolicy Bypass -File tools/start-docker.ps1`. Never reset it.

## Test

```sh
bash backend/test.sh                    # all backend tests; one class: -Dtest=CheckoutTest
bash db/test-migrations.sh              # every migration on an empty database, and account limits
cd frontend && npm test && npm run build
```

`backend/test.sh`, `db/test-migrations.sh`, `backend/oversell-demo.sh` and `db/deadlocks/run.sh` all create and drop the
same `shopdb_test`: run one at a time.

## Hard rules

1. **Schema:** only through a new file in `db/migration/`. Never edit an applied one ([how](db/README.md)).
   `db/migrate.sh` applies every file in that folder, so keep unfinished ones out of it.
2. **Tenant isolation:** merchant endpoints follow the rules in [backend/README.md](backend/README.md). Not yours means 404.
3. **`events`:** every query gives a date range.
4. **Writes:** use `@Transactional`, so the audit log knows who acted. Lock products in ascending id, with `@RetryOnDeadlock`.
5. **Data:** `shopdb_full` is the shared full dataset. Do not reload, drop or bulk-change it unless the task says so.
6. **Docker:** it also holds Yazan's other projects. Never prune, reset, or remove what is not ours.
7. **Load:** 16 GB of RAM and one database. Run one heavy job or timing at a time.
8. **Secrets:** passwords live in `.env` only. Never commit or print them.
9. **Course kit:** never edit `kit/`. Our changes go in `db/` and `tools/`.
10. **Theme:** the shop wall, [docs/theme/SPEC.md](docs/theme/SPEC.md). Its pictures, and the product pictures marked
    `generated` in `frontend/src/photos/manifest.json`, are computer-generated: never call them real photos.
11. **Git:** other sessions may share this checkout. Stage your own files by path; no stash, reset or branch switch.

## Done means

The step's check in PLAN.md passes, commands and numbers are in `evidence/<step>/`, the code is reviewed, there is one
commit for the step, and its row in PLAN.md is updated.
