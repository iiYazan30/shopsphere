# Entity relationship diagram

Generated from the live schema by `db/erd.sh`; the full DDL is in [`db/migration/`](../db/migration).
Solid lines are foreign keys the database enforces. Dashed lines are references it does not enforce:
`tenant_id` and `order_items.store_id` are copies that keep each store's data together, and `events` is an
append-only log without foreign keys. `search_changes` is a queue that empties itself, so it has none either.

```mermaid
erDiagram
  customers ||--o{ orders : "customer_id"
  orders |o--o{ checkout_requests : "order_id"
  orders ||--o{ order_items : "order_id"
  orders ||--o{ payments : "order_id"
  products ||--o{ order_items : "product_id"
  stores ||--o{ customers : "store_id"
  stores ||--o{ orders : "store_id"
  stores ||--o{ products : "store_id"
  tenants ||--o{ stores : "tenant_id"
  tenants |o--o{ users : "tenant_id"
  users ||--o{ checkout_requests : "user_id"
  users |o--o{ customers : "user_id"
  stores ||..o{ order_items : "store_id"
  stores ||..o{ events : "store_id"
  customers |o..o{ events : "customer_id"
  products |o..o{ events : "product_id"
  orders |o..o{ events : "order_id"
  users |o..o{ audit_log : "actor_user_id"
  stores ||..o{ search_changes : "store_id"
  products |o..o{ search_changes : "product_id"
  audit_log {
    bigint id PK
    datetime changed_at
    bigint actor_user_id "optional"
    varchar actor_role "optional"
    varchar db_account
    int tenant_id "optional"
    int store_id "optional"
    varchar table_name
    bigint row_id
    json old_values
    json new_values
  }
  checkout_requests {
    bigint user_id PK
    varchar request_key PK
    bigint order_id FK "optional"
    datetime created_at
  }
  customers {
    bigint id PK
    int tenant_id
    int store_id FK
    bigint user_id FK "optional"
    varchar email
    varchar first_name
    varchar last_name
    varchar phone "optional"
    varchar city "optional"
    char country_code
    datetime created_at
  }
  events {
    bigint id PK
    int tenant_id
    int store_id
    bigint customer_id "optional"
    char session_id
    enum event_type
    bigint product_id "optional"
    bigint order_id "optional"
    enum device
    char country_code
    json properties "optional"
    datetime occurred_at PK
  }
  order_items {
    bigint id PK
    int tenant_id
    int store_id
    bigint order_id FK
    bigint product_id FK
    smallint quantity
    decimal unit_price
    decimal line_total
  }
  orders {
    bigint id PK
    int tenant_id
    int store_id FK
    bigint customer_id FK
    varchar order_number UK
    enum status
    enum channel
    char currency
    decimal subtotal
    decimal shipping_fee
    decimal discount
    decimal total
    smallint item_count
    varchar shipping_city "optional"
    char shipping_country
    datetime created_at
    datetime updated_at
  }
  payments {
    bigint id PK
    int tenant_id
    bigint order_id FK
    enum provider
    enum status
    decimal amount
    char currency
    varchar provider_ref "optional"
    datetime created_at
  }
  products {
    bigint id PK
    int tenant_id
    int store_id FK
    varchar sku
    varchar title
    varchar category
    decimal price
    int stock_qty
    tinyint is_active
    datetime created_at
  }
  search_changes {
    bigint id PK
    int store_id
    bigint product_id "optional"
    datetime created_at
  }
  stores {
    int id PK
    int tenant_id FK
    varchar name
    varchar slug UK
    char currency
    enum status
    datetime created_at
  }
  tenants {
    int id PK
    varchar name
    enum plan
    char country_code
    datetime created_at
  }
  users {
    bigint id PK
    varchar email UK
    varchar password_hash
    varchar full_name
    enum role
    int tenant_id FK "optional"
    enum status
    datetime created_at
    datetime updated_at
  }
```
