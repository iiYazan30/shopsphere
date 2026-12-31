-- FOR THE LIVE CHECK, not in the video. A deadlock made by hand: SESSION B. The steps are explained in deadlock-A.sql.

-- 1. Must be a different number than in A.
SELECT CONNECTION_ID() AS my_session, DATABASE() AS must_be_shopdb_test;

-- 4. (after 2 and 3 in A)
START TRANSACTION;

-- 5. B takes product 2.                                                                      Expect: 1 row updated
UPDATE shopdb_test.products SET stock_qty = stock_qty + 1 WHERE id = 2;

-- 7. (while 6 waits in A) B wants product 1, which A holds. Now each waits for the other.
-- Expect: one of the two gets "Deadlock found when trying to get lock; try restarting transaction", the other one goes on.
UPDATE shopdb_test.products SET stock_qty = stock_qty + 1 WHERE id = 1;

-- 8. Give everything back, in both sessions.
ROLLBACK;
