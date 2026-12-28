# ShopSphere backend

From `backend/`, use Maven and JDK 21 or newer.

```sh
mvn spring-boot:run
mvn -q -B test
```

`GET /api/ping` returns the service status. `GET /actuator/health`
shows the `db` and `redis` component statuses. The application and tests
start without MySQL or Redis. An unavailable dependency reports `DOWN`
in the health response.

| Environment variable | Default |
| --- | --- |
| `SERVER_PORT` | `8081` |
| `DB_HOST` | `127.0.0.1` |
| `DB_PORT` | `3307` |
| `DB_NAME` | `shopdb_full` |
| `DB_USER` | `app` |
| `DB_PASSWORD` | `app` |
| `DB_POOL_SIZE` | `10` |
| `REDIS_HOST` | `127.0.0.1` |
| `REDIS_PORT` | `6380` |

Spring Boot's standard environment variables can override the other
properties in `src/main/resources/application.yml`.
