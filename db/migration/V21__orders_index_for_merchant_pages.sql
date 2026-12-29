-- The merchant's order list goes by date and then id, and the old index (store_id, created_at, total) did not keep
-- that order, so the biggest store sorted all its 720,000 orders for every page. With id right after the date the
-- page is read as it lies. With status and total behind it, the dashboard's sums need the index only.
-- Two statements, so the store_id foreign key always has an index.
ALTER TABLE orders ADD INDEX idx_orders_store_created (store_id, created_at, id, status, total), ALGORITHM = INPLACE, LOCK = NONE;
ALTER TABLE orders DROP INDEX idx_orders_store_created_total;
