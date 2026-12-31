-- Speaker 1: database design and speed. Connection: "ShopSphere main (read only)".
-- Put the cursor in one statement, press Ctrl+Enter, read the result, go to the next one. Do not run the whole file.

-- 0. FIRST: this session can only read. MySQL itself refuses every change.                     Expect: no result, no error
SET SESSION TRANSACTION READ ONLY;

-- SCENE 1. How many rows the shop holds now.
-- Expect: 200 stores, 60001 products, about 1500000 customers, a little over 6000000 orders, 43999992 events.
-- Wait: 33 s the first time, 6 s later. Run it once before recording.
SELECT 'stores' AS what, COUNT(*) AS row_count FROM stores
UNION ALL SELECT 'products', COUNT(*) FROM products
UNION ALL SELECT 'customers', COUNT(*) FROM customers
UNION ALL SELECT 'orders', COUNT(*) FROM orders
UNION ALL SELECT 'order_items', COUNT(*) FROM order_items
UNION ALL SELECT 'payments', COUNT(*) FROM payments
UNION ALL SELECT 'events', COUNT(*) FROM events;

-- SCENE 6. The numbered files that built the schema.                          Expect: 22 rows, newest first, 22 = search changes
SELECT version, description, installed_on, success
FROM flyway_schema_history
ORDER BY installed_rank DESC;

-- SCENE 7. The slowest queries of today, by total time, from performance_schema.
-- Needs the one-minute workload of the checklist since MySQL last started, or the result is empty.
-- Expect: 10 rows, timeouts 0 in all of them. Saved run: highest avg_ms 356.9.
SELECT ROW_NUMBER() OVER (ORDER BY SUM_TIMER_WAIT DESC) AS place,
       COUNT_STAR AS runs,
       SUM_ERRORS AS timeouts,
       ROUND(SUM_TIMER_WAIT / 1e12, 1) AS total_s,
       ROUND(AVG_TIMER_WAIT / 1e9, 1) AS avg_ms,
       ROUND(SUM_ROWS_EXAMINED / COUNT_STAR) AS rows_examined,
       LEFT(TRIM(SUBSTRING_INDEX(DIGEST_TEXT, '*/', -1)), 110) AS query_text
FROM performance_schema.events_statements_summary_by_digest
WHERE SCHEMA_NAME = 'shopdb_full' AND DIGEST_TEXT LIKE 'SELECT%MAX_EXECUTION_TIME%'
ORDER BY SUM_TIMER_WAIT DESC
LIMIT 10;

-- SCENE 8. The same query without and with its index. IGNORE INDEX hides the index from this one query only.
-- The plan is one cell with many lines: press F7 and read it in the panel. A line "Limit: 200 row(s)" on top comes from DBeaver.

-- 8a. One order by its number, WITHOUT the index.              Expect: "Table scan on orders", rows=6e+6.     Wait: 5 to 9 s
EXPLAIN ANALYZE SELECT id, store_id, status, total, created_at
FROM orders IGNORE INDEX (uq_orders_number)
WHERE order_number = 'S001-00500000';

-- 8b. WITH the index.                                  Expect: "Rows fetched before execution", rows=1, under 1 ms
EXPLAIN ANALYZE SELECT id, store_id, status, total, created_at
FROM orders
WHERE order_number = 'S001-00500000';

-- 8c. Refunds of 90 days, WITHOUT the index.                   Expect: "Table scan on p", rows=5.98e+6.       Wait: 5 to 7 s
EXPLAIN ANALYZE SELECT o.store_id, COUNT(*) AS n, SUM(p.amount) AS refunded
FROM payments p IGNORE INDEX (idx_payments_status_created)
JOIN orders o ON o.id = p.order_id
WHERE p.status = 'refunded' AND p.created_at >= DATE_SUB('2026-12-27', INTERVAL 90 DAY)
GROUP BY o.store_id ORDER BY refunded DESC LIMIT 20;

-- 8d. WITH the index.            Expect: "Covering index range scan on p using idx_payments_status_created", rows=26893, about 0.1 s
EXPLAIN ANALYZE SELECT o.store_id, COUNT(*) AS n, SUM(p.amount) AS refunded
FROM payments p
JOIN orders o ON o.id = p.order_id
WHERE p.status = 'refunded' AND p.created_at >= DATE_SUB('2026-12-27', INTERVAL 90 DAY)
GROUP BY o.store_id ORDER BY refunded DESC LIMIT 20;

-- SCENE 9. Which partitions of events a question opens. Read the column "partitions". EXPLAIN does not run the query.

-- 9a. Seven days of one store.                                                               Expect: p2026_12 only
EXPLAIN SELECT event_type, COUNT(*) FROM events
WHERE store_id = 1 AND occurred_at >= '2026-12-20' AND occurred_at < '2026-12-28'
GROUP BY event_type;

-- 9b. One session, no date.                                                                  Expect: all 32 partitions
EXPLAIN SELECT id, event_type, product_id, occurred_at FROM events
WHERE session_id = '0123456789abcdef0123456789abcdef'
ORDER BY occurred_at;

-- 9c. The same session, with the day.                                                        Expect: p2026_12 only
EXPLAIN SELECT id, event_type, product_id, occurred_at FROM events
WHERE session_id = '0123456789abcdef0123456789abcdef' AND occurred_at >= '2026-12-20' AND occurred_at < '2026-12-22'
ORDER BY occurred_at;

-- FOR THE LIVE CHECK, not in the video: how many rows and gigabytes each month holds (estimates).   Expect: 32 rows
SELECT partition_name, table_rows, ROUND((data_length + index_length) / 1024 / 1024 / 1024, 2) AS gb
FROM information_schema.partitions
WHERE table_schema = 'shopdb_full' AND table_name = 'events'
ORDER BY partition_ordinal_position;
