-- V18 copied the rows one by one, which left two of the indexes with half-empty pages (9.2 GB instead of 4.8).
-- Building them again sorts the keys first and fills the pages.
-- Two statements on purpose: MySQL sees a DROP and ADD of the same index in one ALTER as no change and does nothing.
-- Between them, queries by session or product have no index, so this is for a quiet hour.
ALTER TABLE events
  DROP INDEX idx_events_session,
  DROP INDEX idx_events_product_type_session;
ALTER TABLE events
  ADD INDEX idx_events_session (session_id),
  ADD INDEX idx_events_product_type_session (product_id, event_type, session_id),
  ALGORITHM=INPLACE, LOCK=NONE;
