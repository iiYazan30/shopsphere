-- Who viewed a product.
CREATE INDEX idx_events_product_type ON events (product_id, event_type) INVISIBLE;
