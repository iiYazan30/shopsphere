-- order_items, payments: the kit's sql/load.sql with every date shifted forward by 105 days (15 weeks).
-- Checks are off for speed: the generator guarantees unique keys and valid references.
SET SESSION sql_log_bin = 0;
SET SESSION foreign_key_checks = 0;
SET SESSION unique_checks = 0;
SET @shift_days = 105;

LOAD DATA LOCAL INFILE '/data/full/order_items.csv' INTO TABLE order_items
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"' ESCAPED BY '\\'
  LINES TERMINATED BY '\n' IGNORE 1 LINES
  (id, tenant_id, order_id, product_id, quantity, unit_price, line_total);

LOAD DATA LOCAL INFILE '/data/full/payments.csv' INTO TABLE payments
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"' ESCAPED BY '\\'
  LINES TERMINATED BY '\n' IGNORE 1 LINES
  (id, tenant_id, order_id, provider, status, amount, currency, @provider_ref, @created_at)
  SET provider_ref = NULLIF(@provider_ref, ''),
      created_at = @created_at + INTERVAL @shift_days DAY;
