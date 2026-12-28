-- A store's traffic by event type for a period.
CREATE INDEX idx_events_store_time_type ON events (store_id, occurred_at, event_type) INVISIBLE;
