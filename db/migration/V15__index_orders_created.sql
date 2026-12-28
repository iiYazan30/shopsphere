-- Revenue per day for the whole platform. Without it the report reads all 6M orders and pushes useful
-- pages out of memory for everyone. New rows always go to its right end, so it costs inserts little.
CREATE INDEX idx_orders_created_status_total ON orders (created_at, status, total) INVISIBLE;
