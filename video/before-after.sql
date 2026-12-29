-- Scene 8: the same query without and with its index. IGNORE INDEX hides the index from this one query only: nothing in the
-- database changes. Queries order_by_number and refunds_report of db/baseline/queries.sql.
SELECT '1. ORDER BY ITS NUMBER, WITHOUT THE INDEX' AS '';
EXPLAIN ANALYZE SELECT id, store_id, status, total, created_at FROM orders IGNORE INDEX (uq_orders_number) WHERE order_number = 'S001-00500000';
SELECT '1. WITH THE INDEX' AS '';
EXPLAIN ANALYZE SELECT id, store_id, status, total, created_at FROM orders WHERE order_number = 'S001-00500000';
SELECT '2. REFUNDS OF 90 DAYS, WITHOUT THE INDEX' AS '';
EXPLAIN ANALYZE SELECT o.store_id, COUNT(*) AS n, SUM(p.amount) AS refunded FROM payments p IGNORE INDEX (idx_payments_status_created) JOIN orders o ON o.id = p.order_id WHERE p.status = 'refunded' AND p.created_at >= DATE_SUB('2026-12-27', INTERVAL 90 DAY) GROUP BY o.store_id ORDER BY refunded DESC LIMIT 20;
SELECT '2. WITH THE INDEX' AS '';
EXPLAIN ANALYZE SELECT o.store_id, COUNT(*) AS n, SUM(p.amount) AS refunded FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.status = 'refunded' AND p.created_at >= DATE_SUB('2026-12-27', INTERVAL 90 DAY) GROUP BY o.store_id ORDER BY refunded DESC LIMIT 20;
