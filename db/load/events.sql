-- events: the kit's sql/load.sql with every date shifted forward by 105 days (15 weeks).
-- Checks are off for speed: the generator guarantees unique keys and valid references.
SET SESSION sql_log_bin = 0;
SET SESSION foreign_key_checks = 0;
SET SESSION unique_checks = 0;
SET @shift_days = 105;

LOAD DATA LOCAL INFILE '/data/full/events.csv' INTO TABLE events
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"' ESCAPED BY '\\'
  LINES TERMINATED BY '\n' IGNORE 1 LINES
  (id, tenant_id, store_id, @customer_id, session_id, event_type, @product_id, @order_id,
   device, country_code, @properties, @occurred_at)
  SET customer_id = NULLIF(@customer_id, ''),
      product_id  = NULLIF(@product_id, ''),
      order_id    = NULLIF(@order_id, ''),
      properties  = NULLIF(@properties, ''),
      occurred_at = @occurred_at + INTERVAL @shift_days DAY;
