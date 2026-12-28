SELECT VERSION() AS version, @@innodb_buffer_pool_size DIV 1048576 AS buffer_pool_mb;

SELECT 'tenants' AS tbl, COUNT(*) AS row_count FROM tenants
UNION ALL SELECT 'stores',      COUNT(*) FROM stores
UNION ALL SELECT 'products',    COUNT(*) FROM products
UNION ALL SELECT 'customers',   COUNT(*) FROM customers
UNION ALL SELECT 'orders',      COUNT(*) FROM orders
UNION ALL SELECT 'order_items', COUNT(*) FROM order_items
UNION ALL SELECT 'payments',    COUNT(*) FROM payments
UNION ALL SELECT 'events',      COUNT(*) FROM events;

SELECT 'orders' AS tbl, MIN(created_at) AS first_date, MAX(created_at) AS last_date FROM orders
UNION ALL SELECT 'payments', MIN(created_at), MAX(created_at) FROM payments
UNION ALL SELECT 'events', MIN(occurred_at), MAX(occurred_at) FROM events;

-- The kit makes Friday and Saturday the busiest days. A shift by whole weeks must keep that.
SELECT DAYNAME(created_at) AS weekday, COUNT(*) AS orders_ FROM orders
GROUP BY weekday ORDER BY orders_ DESC;

SELECT store_id, COUNT(*) AS orders_, ROUND(100 * COUNT(*) / SUM(COUNT(*)) OVER (), 2) AS pct
FROM orders GROUP BY store_id ORDER BY orders_ DESC LIMIT 5;

SELECT table_name, ROUND(data_length / 1048576) AS data_mb, ROUND(index_length / 1048576) AS index_mb,
       ROUND((data_length + index_length) / 1048576) AS total_mb
FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY total_mb DESC;

SELECT table_name, index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS columns_
FROM information_schema.statistics WHERE table_schema = DATABASE()
GROUP BY table_name, index_name ORDER BY table_name, index_name;
