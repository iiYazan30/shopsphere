# ShopSphere backend

Spring Boot 4.2 on Java 21, with plain SQL through `JdbcClient`. Needs MySQL and Redis from `docker compose up -d`
and the passwords in `../.env`. Product search uses Elasticsearch 9.5.

```sh
cd backend && mvn spring-boot:run -Dspring-boot.run.profiles=demo   # http://localhost:8081
bash backend/test.sh                                                # all tests, from the repo root
bash backend/isolation-demo.sh                                      # needs the running demo profile
bash backend/oversell-demo.sh                                       # 320 customers, 100 pieces; needs the built jar
bash backend/speed-check.sh                                         # the same, about 20 seconds
bash backend/merchant-speed-check.sh                                # the merchant's and admin's pages
```

The `demo` profile creates four accounts once: `admin@demo.test`, `merchant1@demo.test` (stores 1 and 181),
`merchant2@demo.test` (stores 2 and 182) and `customer@demo.test`. Their password is `DEMO_PASSWORD` in `.env`.

The tests run on `shopdb_test`, which `test.sh` builds from the migrations and drops, and on Redis database 1.
Search tests use a fresh `test-products-*` index prefix and remove their indexes afterwards. The test profile turns
off scheduled sync so tests can call the worker directly.

## Where things are

| Package | What it does |
|---|---|
| `auth` | Accounts, sign-in, sessions in Redis, and `SecurityConfig`: which role may call which address |
| `tenancy` | `StoreAccess`: the one place that decides whether a store belongs to the signed-in merchant |
| `audit` | Tells MySQL who is acting, for the `audit_log` triggers |
| `catalog`, `orders`, `cart` | Browsing, "my orders", and the cart in Redis |
| `checkout` | The order transaction (`OrderWriter`) and repeated requests |
| `merchant`, `admin` | Endpoints of each role |
| `search` | Product search, change queue processing, and admin status and rebuilds |
| `error` | Every error as `application/problem+json` |

## Rules for a new endpoint

1. **Merchant:** put it under `/api/merchant/stores/{storeId}/` and declare a `MerchantStore` parameter. The store is
   checked before the method runs. Pass that object to the repository and filter by `store.id()` in every query.
2. **Customer:** put it under `/api/my/` or `/api/cart`, and filter by the signed-in `AppUser`, never by an id
   from the request.
3. **Public:** add it to the list in `SecurityConfig`. Anything not listed needs signing in.
4. **Not yours means 404,** the same answer as "does not exist". 403 is only for the wrong role.
5. **Writing:** use `@Transactional`, otherwise the audit log does not know who made the change.
6. **Locking several rows:** lock products in ascending id, and add `@RetryOnDeadlock` above `@Transactional`.
7. `EveryEndpointIsolationTest` finds new endpoints by itself. Give it a value for a new path variable in `fill()`,
   and a valid body in `BODIES` when the endpoint takes one.
8. **Search writes:** change products and stores in MySQL. Triggers append to `search_changes` in the same transaction.
   The worker reads committed product data after locking the queue rows and acknowledges them after successful bulk
   indexing. Keep Elasticsearch calls out of merchant and checkout transactions.

## Endpoints

| Who | Endpoint |
|---|---|
| Anyone | `POST /api/auth/register`, `/register-merchant`, `/login`, `/logout`; `GET /api/ping`, `/actuator/health` |
| Signed in | `GET /api/auth/me` |
| Merchant | `GET`, `POST /api/merchant/stores`; `GET /api/merchant/stores/{storeId}` |
| Merchant, under that store | `GET`, `POST /products`; `GET`, `PUT /products/{productId}`; `PATCH /products/{productId}/stock`; `GET /orders`, `/orders/{orderId}`; `PATCH /orders/{orderId}/status`; `GET /dashboard?days=` |
| Admin | `GET /api/admin/stores?after=&limit=&status=&q=`; `PATCH /api/admin/stores/{storeId}/status` |
| Admin | `GET /api/admin/search`; `POST /api/admin/search/rebuild` |
| Anyone | `GET /api/search?q=&category=&storeId=&currency=&minPrice=&maxPrice=&inStock=&sort=&cursor=&limit=` |
| Anyone | `GET /api/categories`, `/api/stores?after=&limit=`, `/api/stores/{slug}`, `/api/stores/{slug}/products?category=&sort=&cursor=&limit=`, `/api/products?category=&sort=&cursor=&limit=`, `/api/products/{productId}` |
| Customer | `GET /api/my/orders?cursor=&limit=`, `/api/my/orders/{orderId}` |
| Customer | `GET`, `DELETE /api/cart`; `PUT /api/cart/items/{productId}?replace=true`; `DELETE /api/cart/items/{productId}` |
| Customer | `POST /api/checkout` with an `Idempotency-Key` header |

A `POST`, `PUT`, `PATCH` or `DELETE` must repeat the `XSRF-TOKEN` cookie in the `X-XSRF-TOKEN` header.

`SERVER_PORT`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `APP_DB_PASSWORD`, `DB_POOL_SIZE`, `REDIS_HOST`,
`REDIS_PORT` and `REDIS_DATABASE` override the defaults in `application.yml`.

`GET /actuator/prometheus` uses HTTP Basic with user `monitor` and `METRICS_PASSWORD` from `../.env`.
Set the password before starting the backend to enable access. See [Monitoring](../monitoring/README.md).

## Product search

The worker uses the `products` alias and builds it from MySQL if missing. It swaps the alias after a rebuild, removes
older indexes, and replays changes queued during the build. Elasticsearch defaults to `127.0.0.1:9200` as
`shop`. Set `ELASTIC_PORT` and `SEARCH_APP_PASSWORD` in `../.env`. Search outages return 503 on `/api/search`.
The catalogue and `/actuator/health/readiness` stay available independently of search.

Search requires a trimmed query of 1 to 100 characters and accepts a limit of 1 to 48 (default 24). Sorting defaults to
`relevance`. Price filters need a currency, and `price_asc` and `price_desc` need a currency or store. Reuse the returned
`nextCursor` with the same search and filters. Totals and facets reflect the index. Product rows come from MySQL and
reflect current visibility, prices, and stock. Category and currency counts are computed without their own filters.
Price bounds also come off for currency counts.

Admin status reports `documents`, `waitingChanges`, `oldestWaitingSeconds`, and `available`. A rebuild returns 202
while it runs in the background. Another rebuild request during that time returns 409.
