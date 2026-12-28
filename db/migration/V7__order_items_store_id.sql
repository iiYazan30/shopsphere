-- Lets a store's sales be read without joining 14.4M items to orders first. Same idea as the
-- kit's tenant_id: a copy of a value that never changes after the order is placed.
-- Expand: the column starts empty, which is instant. db/backfill-order-items.sh then fills it in small
-- batches, and V8 makes it required.
ALTER TABLE order_items
  ADD COLUMN store_id INT UNSIGNED NULL AFTER tenant_id, ALGORITHM=INSTANT;
