-- Measured in evidence/06-indexes, now used by everyone. Undo any of them at once with ... INVISIBLE.
ALTER TABLE orders
  ALTER INDEX uq_orders_number VISIBLE,
  ALTER INDEX idx_orders_store_created_total VISIBLE,
  ALTER INDEX idx_orders_created_status_total VISIBLE;
ALTER TABLE payments ALTER INDEX idx_payments_status_created VISIBLE;
ALTER TABLE events
  ALTER INDEX idx_events_session VISIBLE,
  ALTER INDEX idx_events_store_time_type VISIBLE,
  ALTER INDEX idx_events_product_type VISIBLE;

-- Nothing to drop: when V10 added an index that also starts with store_id, MySQL removed the plain
-- fk_orders_store index it had made by itself for the foreign key.
