-- Speaker 2: application and transactions. Connection: "ShopSphere main (read only)".
-- Put the cursor in one statement, press Ctrl+Enter, read the result, go to the next one. Do not run the whole file.

-- 0. FIRST: this session can only read. MySQL itself refuses every change.                     Expect: no result, no error
SET SESSION TRANSACTION READ ONLY;

-- SCENE 5. The order you placed in scene 2: order, line, payment and the stock that is left, from four tables.
-- Expect: one row for each product in it. status "paid", payment "captured", amount = total. Times are UTC, two hours behind.
SELECT o.order_number, o.created_at, o.status, i.quantity, p.title, i.unit_price, o.shipping_fee, o.total,
       pay.status AS payment, pay.amount, p.stock_qty AS stock_left
FROM orders o
JOIN order_items i ON i.order_id = o.id
JOIN products p ON p.id = i.product_id
JOIN payments pay ON pay.order_id = o.id
WHERE o.id = (SELECT MAX(r.order_id) FROM checkout_requests r JOIN users u ON u.id = r.user_id
              WHERE u.email = 'customer@demo.test');

-- SCENE 5. The audit log: who changed product 1 in scene 3.
-- Expect: the two newest rows are yours, by merchant1@demo.test. One changes the title, one the stock from 0 to 5.
SELECT a.changed_at, a.actor_role, u.email AS changed_by,
       a.old_values->>'$.title' AS old_title, a.new_values->>'$.title' AS new_title,
       a.old_values->>'$.stock_qty' AS old_stock, a.new_values->>'$.stock_qty' AS new_stock
FROM audit_log a
LEFT JOIN users u ON u.id = a.actor_user_id
WHERE a.table_name = 'products' AND a.row_id = 1
ORDER BY a.id DESC
LIMIT 4;

-- SCENE 10. The result of the oversell test, in the test database that "bash video/dbeaver/oversell-keep.sh" leaves behind.
-- Expect: stock_left 0, orders 100, pieces_sold 100, payments 100, half_finished 0.
SELECT (SELECT stock_qty FROM shopdb_test.products WHERE id = 1) AS stock_left,
       (SELECT COUNT(*) FROM shopdb_test.orders) AS orders,
       (SELECT SUM(quantity) FROM shopdb_test.order_items) AS pieces_sold,
       (SELECT COUNT(*) FROM shopdb_test.payments) AS payments,
       (SELECT COUNT(*) FROM shopdb_test.checkout_requests WHERE order_id IS NULL) AS half_finished;

-- FOR THE LIVE CHECK, not in the video: the last deadlock MySQL saw. Run it after deadlock-A.sql and deadlock-B.sql.
-- Expect: one cell. Press F7 and look for LATEST DETECTED DEADLOCK, and "WE ROLL BACK TRANSACTION" at its end.
SHOW ENGINE INNODB STATUS;
