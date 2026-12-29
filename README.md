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

## Start

Needs Docker Desktop, about 45 GB of free disk while loading, and 16 GB of RAM.

```sh
cp .env.example .env        # then set the five passwords
docker compose up -d --wait
```

MySQL listens on `127.0.0.1:3307` and Redis on `127.0.0.1:6380`, so they do not clash with a
MySQL or Redis already installed. On Windows, cap WSL memory in `%USERPROFILE%\.wslconfig`,
then run `wsl --shutdown` and restart Docker Desktop:

```ini
[wsl2]
memory=10GB
swap=4GB
```
