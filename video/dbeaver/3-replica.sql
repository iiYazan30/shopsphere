-- Speaker 3, scene 13: the replica. Connection: "ShopSphere replica", port 3308. Only after: bash replication/setup.sh
-- Put the cursor in one statement, press Ctrl+Enter, read the result, go to the next one. Do not run the whole file.

-- 1. Is this the second server?                                         Expect: server 2, refuses_writes 1. Server 1 is the wrong one: stop
SELECT @@server_id AS server, @@super_read_only AS refuses_writes, @@gtid_executed AS transactions;

-- 2. Do both replication threads run, without errors?                                        Expect: ON, ON, 0, 0
SELECT c.service_state AS receiver, a.service_state AS applier, c.last_error_number AS receiver_error,
       (SELECT MAX(last_error_number) FROM performance_schema.replication_applier_status_by_worker) AS applier_error
FROM performance_schema.replication_connection_status c
JOIN performance_schema.replication_applier_status a USING (channel_name);

-- 3. The newest orders arrived here too.                                                     Expect: the same first order as in the shop
SELECT id, order_number, status, total, created_at FROM orders ORDER BY id DESC LIMIT 3;

-- 4. Even root cannot write here. This would change nothing anywhere: it sets a price to itself.
-- Expect: an ERROR, "The MySQL server is running with the --super-read-only option so it cannot execute this statement"
UPDATE products SET price = price WHERE id = 1;
