-- tenants, stores, products, customers: the kit's sql/load.sql with every date shifted forward by 105 days (15 weeks).
-- Checks are off for speed: the generator guarantees unique keys and valid references.
SET SESSION sql_log_bin = 0;
SET SESSION foreign_key_checks = 0;
SET SESSION unique_checks = 0;
SET @shift_days = 105;

LOAD DATA LOCAL INFILE '/data/full/tenants.csv' INTO TABLE tenants
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"' ESCAPED BY '\\'
  LINES TERMINATED BY '\n' IGNORE 1 LINES
  (id, name, plan, country_code, @created_at)
  SET created_at = @created_at + INTERVAL @shift_days DAY;

LOAD DATA LOCAL INFILE '/data/full/stores.csv' INTO TABLE stores
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"' ESCAPED BY '\\'
  LINES TERMINATED BY '\n' IGNORE 1 LINES
  (id, tenant_id, name, slug, currency, @created_at)
  SET created_at = @created_at + INTERVAL @shift_days DAY;

LOAD DATA LOCAL INFILE '/data/full/products.csv' INTO TABLE products
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"' ESCAPED BY '\\'
  LINES TERMINATED BY '\n' IGNORE 1 LINES
  (id, tenant_id, store_id, sku, title, category, price, stock_qty, is_active, @created_at)
  SET created_at = @created_at + INTERVAL @shift_days DAY;

LOAD DATA LOCAL INFILE '/data/full/customers.csv' INTO TABLE customers
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"' ESCAPED BY '\\'
  LINES TERMINATED BY '\n' IGNORE 1 LINES
  (id, tenant_id, store_id, email, first_name, last_name, @phone, @city, country_code, @created_at)
  SET phone = NULLIF(@phone, ''), city = NULLIF(@city, ''),
      created_at = @created_at + INTERVAL @shift_days DAY;
