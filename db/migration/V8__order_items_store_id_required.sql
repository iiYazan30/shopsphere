-- Contract: fails if the backfill has not finished. Rebuilds the table, but reads and writes continue.
ALTER TABLE order_items
  MODIFY COLUMN store_id INT UNSIGNED NOT NULL AFTER tenant_id, ALGORITHM=INPLACE, LOCK=NONE;
