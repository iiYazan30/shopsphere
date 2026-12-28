-- A store's newest orders without sorting, and its sales for a period without opening the orders (total is in the index).
CREATE INDEX idx_orders_store_created_total ON orders (store_id, created_at, total) INVISIBLE;
