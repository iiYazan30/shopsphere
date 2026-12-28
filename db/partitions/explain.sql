-- Which partitions each question about events touches.
SELECT '1. last 7 days of one store: the date is in the question' AS '';
EXPLAIN SELECT event_type, COUNT(*) FROM events WHERE store_id = 1 AND occurred_at >= DATE_SUB('2026-12-27', INTERVAL 7 DAY) AND occurred_at < '2026-12-28' GROUP BY event_type;
SELECT '2. the same, without an upper limit: also opens the empty future months' AS '';
EXPLAIN SELECT event_type, COUNT(*) FROM events WHERE store_id = 1 AND occurred_at >= DATE_SUB('2026-12-27', INTERVAL 7 DAY) GROUP BY event_type;
SELECT '3. last 7 days of the whole platform: no index fits, reads one month instead of the whole table' AS '';
EXPLAIN SELECT event_type, COUNT(*) FROM events IGNORE INDEX (idx_events_store_time_type) WHERE occurred_at >= DATE_SUB('2026-12-27', INTERVAL 7 DAY) AND occurred_at < '2026-12-28' GROUP BY event_type;
SELECT '4. one session: no date in the question, so every partition' AS '';
EXPLAIN SELECT id, event_type, product_id, occurred_at FROM events WHERE session_id = '0123456789abcdef0123456789abcdef' ORDER BY occurred_at;
SELECT '5. one session with the day it happened: one partition' AS '';
EXPLAIN SELECT id, event_type, product_id, occurred_at FROM events WHERE session_id = '0123456789abcdef0123456789abcdef' AND occurred_at >= '2026-12-20' AND occurred_at < '2026-12-22' ORDER BY occurred_at;
SELECT '6. one event by id: no date, so every partition' AS '';
EXPLAIN SELECT * FROM events WHERE id = 12345;
