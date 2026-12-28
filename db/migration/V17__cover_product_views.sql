-- Replaces the index of V14. A popular product has 85,000 views, and fetching session_id from the table for
-- each of them took 48 s when they were not in memory: worse than reading the whole table. With session_id
-- in the index the table is not touched.
CREATE INDEX idx_events_product_type_session ON events (product_id, event_type, session_id);
DROP INDEX idx_events_product_type ON events;
