-- orders: the kit's sql/load.sql with every date shifted forward by 105 days (15 weeks).
-- Checks are off for speed: the generator guarantees unique keys and valid references.
SET SESSION sql_log_bin = 0;
SET SESSION foreign_key_checks = 0;
SET SESSION unique_checks = 0;
SET @shift_days = 105;

LOAD DATA LOCAL INFILE '/data/full/orders.csv' INTO TABLE orders
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"' ESCAPED BY '\\'
  LINES TERMINATED BY '\n' IGNORE 1 LINES
  (id, tenant_id, store_id, customer_id, order_number, status, channel, currency,
   subtotal, shipping_fee, discount, total, item_count, @shipping_city, shipping_country,
   @created_at, @updated_at)
  SET shipping_city = NULLIF(@shipping_city, ''),
      created_at = @created_at + INTERVAL @shift_days DAY,
      updated_at = @updated_at + INTERVAL @shift_days DAY;
