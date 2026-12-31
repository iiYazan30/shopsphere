-- ShopSphere: the full database schema (DDL) in one file.
-- Advanced Database Systems (10636415, DB-102), Fall 2026, group 08.
--
-- MySQL 8.4. Holds the structure only: 12 tables, their keys, indexes, checks and monthly partitions, and 9 triggers.
-- There are no stored procedures, functions, views or scheduled events. No data and no accounts are included.
-- This is the final state; in the project the same structure is built step by step by the files in db/migration/.
--
-- To run it, create an empty database and load the file into it:
--   mysql -u root -p -e "CREATE DATABASE shopsphere CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
--   mysql -u root -p shopsphere < shopsphere-schema.sql
-- With binary logging on, creating triggers needs an administrator account (or log_bin_trust_function_creators = 1).
--
-- tenant_id is repeated in most tables without a foreign key: it is a copy that keeps each business's rows easy to filter.
-- Indexes named fk_... support the foreign key of the same name.

SET NAMES utf8mb4;

-- ---------------------------------------------------------------------------------------------------------------------
-- Tables, parents before children
-- ---------------------------------------------------------------------------------------------------------------------

-- A business on the marketplace. It owns one or more stores.
CREATE TABLE tenants (
  id            INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  name          VARCHAR(120)     NOT NULL,
  plan          ENUM('basic','pro','enterprise') NOT NULL DEFAULT 'basic',
  country_code  CHAR(2)          NOT NULL,
  created_at    DATETIME         NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- One sign-in account per person, for the whole marketplace: customer, merchant or admin.
CREATE TABLE users (
  id            BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  email         VARCHAR(190)     NOT NULL,
  password_hash VARCHAR(100)     NOT NULL,            -- bcrypt, never the password
  full_name     VARCHAR(120)     NOT NULL,
  role          ENUM('customer','merchant','admin') NOT NULL DEFAULT 'customer',
  tenant_id     INT UNSIGNED     NULL,                -- the business a merchant works for
  status        ENUM('active','disabled') NOT NULL DEFAULT 'active',
  created_at    DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY fk_users_tenant (tenant_id),
  CONSTRAINT fk_users_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id),
  -- A merchant always belongs to a business, and nobody else does.
  CONSTRAINT ck_users_merchant_has_tenant CHECK ((role = 'merchant') = (tenant_id IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- A shop of one business. The platform admin can suspend it.
CREATE TABLE stores (
  id            INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  tenant_id     INT UNSIGNED     NOT NULL,
  name          VARCHAR(120)     NOT NULL,
  slug          VARCHAR(120)     NOT NULL,
  currency      CHAR(3)          NOT NULL DEFAULT 'USD',
  status        ENUM('active','suspended') NOT NULL DEFAULT 'active',
  created_at    DATETIME         NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_stores_slug (slug),
  KEY fk_stores_tenant (tenant_id),
  CONSTRAINT fk_stores_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- What a store sells. The stock check is the last line of defence against overselling.
CREATE TABLE products (
  id            BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  tenant_id     INT UNSIGNED     NOT NULL,
  store_id      INT UNSIGNED     NOT NULL,
  sku           VARCHAR(40)      NOT NULL,
  title         VARCHAR(200)     NOT NULL,
  category      VARCHAR(60)      NOT NULL,
  price         DECIMAL(10,2)    NOT NULL,
  stock_qty     INT              NOT NULL DEFAULT 0,
  is_active     TINYINT(1)       NOT NULL DEFAULT 1,
  created_at    DATETIME         NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_products_store_sku (store_id, sku),
  CONSTRAINT fk_products_store FOREIGN KEY (store_id) REFERENCES stores (id),
  CONSTRAINT ck_products_price_not_negative CHECK (price >= 0),
  CONSTRAINT ck_products_stock_not_negative CHECK (stock_qty >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- A buyer as one store knows them. Someone who buys from three stores has one users row and three rows here.
CREATE TABLE customers (
  id            BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  tenant_id     INT UNSIGNED     NOT NULL,
  store_id      INT UNSIGNED     NOT NULL,
  user_id       BIGINT UNSIGNED  NULL,                -- NULL: a customer of the course dataset, who never registered
  email         VARCHAR(190)     NOT NULL,
  first_name    VARCHAR(60)      NOT NULL,
  last_name     VARCHAR(60)      NOT NULL,
  phone         VARCHAR(30)      NULL,
  city          VARCHAR(80)      NULL,
  country_code  CHAR(2)          NOT NULL,
  created_at    DATETIME         NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_customers_store_email (store_id, email),
  UNIQUE KEY uq_customers_store_user (store_id, user_id),
  KEY fk_customers_user (user_id),
  CONSTRAINT fk_customers_store FOREIGN KEY (store_id) REFERENCES stores (id),
  CONSTRAINT fk_customers_user  FOREIGN KEY (user_id)  REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- One order from one store.
CREATE TABLE orders (
  id               BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  tenant_id        INT UNSIGNED      NOT NULL,
  store_id         INT UNSIGNED      NOT NULL,
  customer_id      BIGINT UNSIGNED   NOT NULL,
  order_number     VARCHAR(24)       NOT NULL,        -- the number the customer sees, such as 'S042-00001234'
  status           ENUM('pending','paid','fulfilled','shipped','delivered','cancelled','refunded') NOT NULL,
  channel          ENUM('web','mobile','pos','api') NOT NULL,
  currency         CHAR(3)           NOT NULL,
  subtotal         DECIMAL(12,2)     NOT NULL,
  shipping_fee     DECIMAL(10,2)     NOT NULL DEFAULT 0,
  discount         DECIMAL(10,2)     NOT NULL DEFAULT 0,
  total            DECIMAL(12,2)     NOT NULL,
  item_count       SMALLINT UNSIGNED NOT NULL,
  shipping_city    VARCHAR(80)       NULL,
  shipping_country CHAR(2)           NOT NULL,
  created_at       DATETIME          NOT NULL,
  updated_at       DATETIME          NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_orders_number (order_number),
  KEY fk_orders_customer (customer_id),
  -- Revenue per day for the whole platform, answered from the index alone.
  KEY idx_orders_created_status_total (created_at, status, total),
  -- A store's order list, newest first without sorting, and its dashboard sums.
  KEY idx_orders_store_created (store_id, created_at, id, status, total),
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers (id),
  CONSTRAINT fk_orders_store    FOREIGN KEY (store_id)    REFERENCES stores (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- The products of an order, with the price at the time of sale.
-- store_id is a copy, so a store's sales are read without joining orders first.
CREATE TABLE order_items (
  id            BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  tenant_id     INT UNSIGNED      NOT NULL,
  store_id      INT UNSIGNED      NOT NULL,
  order_id      BIGINT UNSIGNED   NOT NULL,
  product_id    BIGINT UNSIGNED   NOT NULL,
  quantity      SMALLINT UNSIGNED NOT NULL,
  unit_price    DECIMAL(10,2)     NOT NULL,
  line_total    DECIMAL(12,2)     NOT NULL,
  PRIMARY KEY (id),
  KEY fk_items_order (order_id),
  KEY fk_items_product (product_id),
  CONSTRAINT fk_items_order   FOREIGN KEY (order_id)   REFERENCES orders (id),
  CONSTRAINT fk_items_product FOREIGN KEY (product_id) REFERENCES products (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Payments and refunds of an order.
CREATE TABLE payments (
  id            BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  tenant_id     INT UNSIGNED     NOT NULL,
  order_id      BIGINT UNSIGNED  NOT NULL,
  provider      ENUM('card','paypal','cod','bank_transfer','wallet') NOT NULL,
  status        ENUM('authorized','captured','failed','refunded') NOT NULL,
  amount        DECIMAL(12,2)    NOT NULL,
  currency      CHAR(3)          NOT NULL,
  provider_ref  VARCHAR(64)      NULL,
  created_at    DATETIME         NOT NULL,
  PRIMARY KEY (id),
  KEY fk_payments_order (order_id),
  -- Refunds of a period, answered from the index alone.
  KEY idx_payments_status_created (status, created_at, order_id, amount),
  CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES orders (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- One row per checkout that became an order. The browser repeats the same key when it repeats a request,
-- and the primary key lets only one of them create an order.
CREATE TABLE checkout_requests (
  user_id       BIGINT UNSIGNED  NOT NULL,
  request_key   VARCHAR(64)      NOT NULL,
  order_id      BIGINT UNSIGNED  NULL,                -- NULL only inside the transaction that is creating the order
  created_at    DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, request_key),
  KEY fk_requests_order (order_id),
  CONSTRAINT fk_requests_order FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT fk_requests_user  FOREIGN KEY (user_id)  REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Clickstream: what visitors did in the stores. Rows are only added, never changed.
-- One partition per month, so a question about recent days skips the other months and an old month can be dropped at once.
-- MySQL does not allow foreign keys on a partitioned table, and wants the partitioning column in the primary key.
-- p_future only catches rows that arrive before the partition of their month was added.
CREATE TABLE events (
  id            BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  tenant_id     INT UNSIGNED     NOT NULL,
  store_id      INT UNSIGNED     NOT NULL,
  customer_id   BIGINT UNSIGNED  NULL,
  session_id    CHAR(32)         NOT NULL,
  event_type    ENUM('page_view','product_view','search','add_to_cart','remove_from_cart','checkout_started','order_placed') NOT NULL,
  product_id    BIGINT UNSIGNED  NULL,
  order_id      BIGINT UNSIGNED  NULL,
  device        ENUM('desktop','mobile','tablet','app') NOT NULL,
  country_code  CHAR(2)          NOT NULL,
  properties    JSON             NULL,
  occurred_at   DATETIME(3)      NOT NULL,
  PRIMARY KEY (id, occurred_at),
  -- A store's traffic by event type for a period.
  KEY idx_events_store_time_type (store_id, occurred_at, event_type),
  -- Everything one visitor did in a session.
  KEY idx_events_session (session_id),
  -- Who viewed a product, answered from the index alone.
  KEY idx_events_product_type_session (product_id, event_type, session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
PARTITION BY RANGE COLUMNS (occurred_at) (
  PARTITION p2024_12 VALUES LESS THAN ('2025-01-01'),
  PARTITION p2025_01 VALUES LESS THAN ('2025-02-01'),
  PARTITION p2025_02 VALUES LESS THAN ('2025-03-01'),
  PARTITION p2025_03 VALUES LESS THAN ('2025-04-01'),
  PARTITION p2025_04 VALUES LESS THAN ('2025-05-01'),
  PARTITION p2025_05 VALUES LESS THAN ('2025-06-01'),
  PARTITION p2025_06 VALUES LESS THAN ('2025-07-01'),
  PARTITION p2025_07 VALUES LESS THAN ('2025-08-01'),
  PARTITION p2025_08 VALUES LESS THAN ('2025-09-01'),
  PARTITION p2025_09 VALUES LESS THAN ('2025-10-01'),
  PARTITION p2025_10 VALUES LESS THAN ('2025-11-01'),
  PARTITION p2025_11 VALUES LESS THAN ('2025-12-01'),
  PARTITION p2025_12 VALUES LESS THAN ('2026-01-01'),
  PARTITION p2026_01 VALUES LESS THAN ('2026-02-01'),
  PARTITION p2026_02 VALUES LESS THAN ('2026-03-01'),
  PARTITION p2026_03 VALUES LESS THAN ('2026-04-01'),
  PARTITION p2026_04 VALUES LESS THAN ('2026-05-01'),
  PARTITION p2026_05 VALUES LESS THAN ('2026-06-01'),
  PARTITION p2026_06 VALUES LESS THAN ('2026-07-01'),
  PARTITION p2026_07 VALUES LESS THAN ('2026-08-01'),
  PARTITION p2026_08 VALUES LESS THAN ('2026-09-01'),
  PARTITION p2026_09 VALUES LESS THAN ('2026-10-01'),
  PARTITION p2026_10 VALUES LESS THAN ('2026-11-01'),
  PARTITION p2026_11 VALUES LESS THAN ('2026-12-01'),
  PARTITION p2026_12 VALUES LESS THAN ('2027-01-01'),
  PARTITION p2027_01 VALUES LESS THAN ('2027-02-01'),
  PARTITION p2027_02 VALUES LESS THAN ('2027-03-01'),
  PARTITION p2027_03 VALUES LESS THAN ('2027-04-01'),
  PARTITION p2027_04 VALUES LESS THAN ('2027-05-01'),
  PARTITION p2027_05 VALUES LESS THAN ('2027-06-01'),
  PARTITION p2027_06 VALUES LESS THAN ('2027-07-01'),
  PARTITION p_future VALUES LESS THAN (MAXVALUE)
);

-- Who changed what, with the old and the new values. Filled only by the triggers below.
-- It has no foreign keys, because the log outlives what it describes.
CREATE TABLE audit_log (
  id            BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  changed_at    DATETIME(3)      NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actor_user_id BIGINT UNSIGNED  NULL,
  actor_role    VARCHAR(20)      NULL,
  db_account    VARCHAR(288)     NOT NULL,
  tenant_id     INT UNSIGNED     NULL,
  store_id      INT UNSIGNED     NULL,
  table_name    VARCHAR(64)      NOT NULL,
  row_id        BIGINT UNSIGNED  NOT NULL,
  old_values    JSON             NOT NULL,
  new_values    JSON             NOT NULL,
  PRIMARY KEY (id),
  KEY idx_audit_row (table_name, row_id, id),
  KEY idx_audit_tenant (tenant_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Queue of product changes the search index (Elasticsearch) still has to hear about. Filled by triggers in the same
-- transaction as the change; the backend copies the products and deletes the rows.
CREATE TABLE search_changes (
  id            BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  store_id      INT UNSIGNED     NOT NULL,
  product_id    BIGINT UNSIGNED  NULL,                -- NULL: every product of the store
  created_at    DATETIME(3)      NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------------------------------------------------
-- Triggers that fill audit_log
-- The application says who is acting at the start of every transaction: SET @app_user_id = 17, @app_role = 'merchant';
-- A change made without that is still recorded, with a NULL user and the database account.
-- ---------------------------------------------------------------------------------------------------------------------

DELIMITER $$

-- Stock taken by a customer's checkout is already recorded in order_items, so it is not repeated here.
CREATE TRIGGER trg_products_audit AFTER UPDATE ON products FOR EACH ROW
BEGIN
  IF NOT (OLD.price <=> NEW.price AND OLD.title <=> NEW.title AND OLD.category <=> NEW.category
          AND OLD.is_active <=> NEW.is_active)
     OR (OLD.stock_qty <> NEW.stock_qty AND NOT (@app_role <=> 'customer')) THEN
    INSERT INTO audit_log (actor_user_id, actor_role, db_account, tenant_id, store_id, table_name, row_id, old_values, new_values)
    VALUES (@app_user_id, @app_role, USER(), NEW.tenant_id, NEW.store_id, 'products', NEW.id,
      JSON_OBJECT('price', OLD.price, 'title', OLD.title, 'category', OLD.category, 'is_active', OLD.is_active, 'stock_qty', OLD.stock_qty),
      JSON_OBJECT('price', NEW.price, 'title', NEW.title, 'category', NEW.category, 'is_active', NEW.is_active, 'stock_qty', NEW.stock_qty));
  END IF;
END$$

CREATE TRIGGER trg_stores_audit AFTER UPDATE ON stores FOR EACH ROW
BEGIN
  IF NOT (OLD.status <=> NEW.status AND OLD.name <=> NEW.name) THEN
    INSERT INTO audit_log (actor_user_id, actor_role, db_account, tenant_id, store_id, table_name, row_id, old_values, new_values)
    VALUES (@app_user_id, @app_role, USER(), NEW.tenant_id, NEW.id, 'stores', NEW.id,
      JSON_OBJECT('status', OLD.status, 'name', OLD.name),
      JSON_OBJECT('status', NEW.status, 'name', NEW.name));
  END IF;
END$$

-- The password hash is never copied here, only the fact that it changed.
CREATE TRIGGER trg_users_audit AFTER UPDATE ON users FOR EACH ROW
BEGIN
  IF NOT (OLD.role <=> NEW.role AND OLD.status <=> NEW.status AND OLD.tenant_id <=> NEW.tenant_id
          AND OLD.email <=> NEW.email AND OLD.password_hash <=> NEW.password_hash) THEN
    INSERT INTO audit_log (actor_user_id, actor_role, db_account, tenant_id, table_name, row_id, old_values, new_values)
    VALUES (@app_user_id, @app_role, USER(), NEW.tenant_id, 'users', NEW.id,
      JSON_OBJECT('role', OLD.role, 'status', OLD.status, 'tenant_id', OLD.tenant_id, 'email', OLD.email),
      JSON_OBJECT('role', NEW.role, 'status', NEW.status, 'tenant_id', NEW.tenant_id, 'email', NEW.email,
                  'password_changed', NOT (OLD.password_hash <=> NEW.password_hash)));
  END IF;
END$$

CREATE TRIGGER trg_orders_audit AFTER UPDATE ON orders FOR EACH ROW
BEGIN
  IF OLD.status <> NEW.status OR OLD.total <> NEW.total THEN
    INSERT INTO audit_log (actor_user_id, actor_role, db_account, tenant_id, store_id, table_name, row_id, old_values, new_values)
    VALUES (@app_user_id, @app_role, USER(), NEW.tenant_id, NEW.store_id, 'orders', NEW.id,
      JSON_OBJECT('status', OLD.status, 'total', OLD.total),
      JSON_OBJECT('status', NEW.status, 'total', NEW.total));
  END IF;
END$$

-- payments has no store_id; the order does.
CREATE TRIGGER trg_payments_audit AFTER UPDATE ON payments FOR EACH ROW
BEGIN
  IF OLD.status <> NEW.status OR OLD.amount <> NEW.amount THEN
    INSERT INTO audit_log (actor_user_id, actor_role, db_account, tenant_id, store_id, table_name, row_id, old_values, new_values)
    VALUES (@app_user_id, @app_role, USER(), NEW.tenant_id, (SELECT store_id FROM orders WHERE id = NEW.order_id),
      'payments', NEW.id,
      JSON_OBJECT('status', OLD.status, 'amount', OLD.amount),
      JSON_OBJECT('status', NEW.status, 'amount', NEW.amount));
  END IF;
END$$

DELIMITER ;

-- ---------------------------------------------------------------------------------------------------------------------
-- Triggers that fill search_changes
-- ---------------------------------------------------------------------------------------------------------------------

DELIMITER $$

CREATE TRIGGER trg_products_search_insert AFTER INSERT ON products FOR EACH ROW
  INSERT INTO search_changes (store_id, product_id) VALUES (NEW.store_id, NEW.id)$$

-- A sale changes the stock; search only cares when the product sells out or comes back.
CREATE TRIGGER trg_products_search_update AFTER UPDATE ON products FOR EACH ROW
BEGIN
  IF NOT (OLD.title <=> NEW.title AND OLD.category <=> NEW.category AND OLD.price <=> NEW.price
          AND OLD.is_active <=> NEW.is_active AND OLD.store_id <=> NEW.store_id
          AND (OLD.stock_qty > 0) <=> (NEW.stock_qty > 0)) THEN
    INSERT INTO search_changes (store_id, product_id) VALUES (NEW.store_id, NEW.id);
  END IF;
END$$

CREATE TRIGGER trg_products_search_delete AFTER DELETE ON products FOR EACH ROW
  INSERT INTO search_changes (store_id, product_id) VALUES (OLD.store_id, OLD.id)$$

CREATE TRIGGER trg_stores_search_update AFTER UPDATE ON stores FOR EACH ROW
BEGIN
  IF NOT (OLD.name <=> NEW.name AND OLD.status <=> NEW.status AND OLD.currency <=> NEW.currency) THEN
    INSERT INTO search_changes (store_id) VALUES (NEW.id);
  END IF;
END$$

DELIMITER ;
