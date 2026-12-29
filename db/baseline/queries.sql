-- The workload's slow query shapes with fixed values, one per "-- name" block.
-- :store is replaced by explain.sh. '2026-12-27' is "today" for the shifted data.

-- order_by_number
SELECT id, store_id, status, total, created_at FROM orders WHERE order_number = 'S001-00500000';

-- recent_orders_store
SELECT id, order_number, status, total, created_at FROM orders WHERE store_id = :store ORDER BY created_at DESC LIMIT 20;

-- store_orders_by_status
SELECT id, order_number, total, created_at FROM orders WHERE store_id = :store AND status = 'delivered' AND created_at >= DATE_SUB('2026-12-27', INTERVAL 30 DAY) ORDER BY created_at DESC LIMIT 50;

-- order_search_by_city
SELECT id, order_number, total, created_at FROM orders WHERE store_id = :store AND shipping_city = (SELECT city FROM customers WHERE id = 777) ORDER BY created_at DESC LIMIT 50;

-- customer_search_lastname
SELECT id, email, first_name, last_name FROM customers WHERE store_id = :store AND last_name LIKE 'Smi%' LIMIT 20;

-- store_dashboard_kpis
SELECT COUNT(*), SUM(total), AVG(total) FROM orders WHERE store_id = :store AND created_at >= DATE_SUB('2026-12-27', INTERVAL 30 DAY);

-- top_products_store
SELECT p.id, p.title, SUM(oi.quantity) AS qty FROM orders o JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id WHERE o.store_id = :store AND o.created_at >= DATE_SUB('2026-12-27', INTERVAL 30 DAY) GROUP BY p.id, p.title ORDER BY qty DESC LIMIT 10;

-- daily_revenue_platform
SELECT DATE(created_at) AS d, COUNT(*) AS orders_, SUM(total) AS revenue FROM orders WHERE created_at >= DATE_SUB('2026-12-27', INTERVAL 30 DAY) AND status IN ('paid','fulfilled','shipped','delivered') GROUP BY d ORDER BY d;

-- refunds_report
SELECT o.store_id, COUNT(*) AS n, SUM(p.amount) AS refunded FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.status = 'refunded' AND p.created_at >= DATE_SUB('2026-12-27', INTERVAL 90 DAY) GROUP BY o.store_id ORDER BY refunded DESC LIMIT 20;

-- events_for_session
SELECT id, event_type, product_id, occurred_at FROM events WHERE session_id = (SELECT session_id FROM events WHERE id = 12345) ORDER BY occurred_at;

-- events_by_type_store
SELECT event_type, COUNT(*) FROM events WHERE store_id = :store AND occurred_at >= DATE_SUB('2026-12-27', INTERVAL 7 DAY) GROUP BY event_type;

-- product_view_funnel
SELECT COUNT(DISTINCT session_id) FROM events WHERE product_id = 1 AND event_type = 'product_view';

-- abandoned_checkouts
SELECT COUNT(*) FROM events e WHERE e.store_id = :store AND e.event_type = 'checkout_started' AND e.occurred_at >= DATE_SUB('2026-12-27', INTERVAL 7 DAY) AND NOT EXISTS (SELECT 1 FROM events x WHERE x.session_id = e.session_id AND x.event_type = 'order_placed');

-- store_orders_by_status_rare
SELECT id, order_number, total, created_at FROM orders WHERE store_id = :store AND status = 'pending' AND created_at >= DATE_SUB('2026-12-27', INTERVAL 60 DAY) ORDER BY created_at DESC LIMIT 50;

-- abandoned_checkouts_dated
SELECT COUNT(*) FROM events e WHERE e.store_id = :store AND e.event_type = 'checkout_started' AND e.occurred_at >= DATE_SUB('2026-12-27', INTERVAL 7 DAY) AND NOT EXISTS (SELECT 1 FROM events x WHERE x.session_id = e.session_id AND x.event_type = 'order_placed' AND x.occurred_at >= DATE_SUB('2026-12-27', INTERVAL 7 DAY));
