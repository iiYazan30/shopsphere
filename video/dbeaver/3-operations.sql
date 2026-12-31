-- Speaker 3: operations. Connection: "ShopSphere main (read only)". The replica has its own file, 3-replica.sql.
-- Put the cursor in one statement, press Ctrl+Enter, read the result, go to the next one. Do not run the whole file.

-- 0. FIRST: this session can only read. MySQL itself refuses every change.                     Expect: no result, no error
SET SESSION TRANSACTION READ ONLY;

-- SCENE 12. Run this SAME statement twice while "bash backup/pitr-demo.sh" runs in Git Bash.
-- During step 5 of the script: free_products 60000 (all 60001, except the one that the merchant corrected).
-- After step 6 of the script:  free_products 0.
SELECT COUNT(*) AS products, SUM(price = 0) AS free_products, MIN(price) AS lowest_price, NOW() AS server_time
FROM products;

-- FOR THE LIVE CHECK, not in the video: the price of product 1 in the audit log.
-- Expect: pairs of rows, the mistake (41.06 to 0.00) and the repair (0.00 to 41.06, role "recovery").
SELECT changed_at, actor_role, db_account, old_values->>'$.price' AS old_price, new_values->>'$.price' AS new_price
FROM audit_log
WHERE table_name = 'products' AND row_id = 1
  AND old_values->>'$.price' <> new_values->>'$.price'
ORDER BY id DESC
LIMIT 4;

-- FOR THE LIVE CHECK: every transaction this server ever ran, as one GTID range.                Expect: one range that starts at 1
SELECT @@server_id AS server, @@gtid_executed AS transactions;
