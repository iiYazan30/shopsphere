# ShopSphere

A multi-tenant marketplace on MySQL 8.4, built for the Advanced Database course (DB-102).
The database is the course capstone dataset at full scale: 6M orders and 44M clickstream events.

| Folder | What is in it |
|---|---|
| `kit/` | Unmodified course kit: schema, data generator, workload |
| `db/` | Load scripts, migrations and accounts ([how to use them](db/README.md)), and the [ERD](docs/erd.md) |
| `tools/` | Container that runs the kit's Python programs |
| `evidence/` | Measurements, with the commands that produced them |
| `backend/` | Spring Boot API |
| `frontend/` | React application |
| `search/` | Sets up the search account in Elasticsearch |
| `backup/` | Backup, restore and comparison scripts ([how to use them](backup/README.md)) |
| `monitoring/` | [Health board and alert replay](monitoring/README.md) |
| `replication/` | The live second server: [setup, status and demo](replication/README.md) |

## Start

Needs Docker Desktop, about 45 GB of free disk while loading, and 16 GB of RAM.

```sh
cp .env.example .env        # then set the eight passwords
docker compose up -d --wait
bash search/setup.sh        # once: the account the backend searches with
```

Monitoring uses four additional passwords and an encryption key. See [Monitoring](monitoring/README.md). The replica uses
one more: [Replica](replication/README.md).

If Docker Desktop stops with "dockerInference: The file cannot be accessed by the system", press Quit and never
"Reset to factory defaults", which erases every database and backup. Then run this, which moves the leftover socket files
aside and starts Docker:

```sh
powershell -ExecutionPolicy Bypass -File tools/start-docker.ps1
```

MySQL listens on `127.0.0.1:3307`, Redis on `127.0.0.1:6380` and Elasticsearch on `127.0.0.1:9200`, so MySQL and Redis
do not clash with ones already installed. On Windows, cap WSL memory in `%USERPROFILE%\.wslconfig`,
then run `wsl --shutdown` and restart Docker Desktop:

```ini
[wsl2]
memory=10GB
swap=4GB
```
