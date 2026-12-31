-- FOR THE LIVE CHECK, not in the video. A deadlock made by hand: SESSION A. Open deadlock-B.sql beside it.
-- Connection of both: "ShopSphere test". First run in Git Bash: bash video/dbeaver/oversell-keep.sh
-- Run one statement at a time, in the order of the numbers: 1 to 3 here, 4 and 5 in B, 6 here, 7 in B, 8 in both.
-- You have 50 seconds between 6 and 7. Nothing is kept: both sides end with ROLLBACK.

-- 1. The number here and in B must be DIFFERENT. The same number: set "Open separate connection for each editor" to Always.
SELECT CONNECTION_ID() AS my_session, DATABASE() AS must_be_shopdb_test;

-- 2.
START TRANSACTION;

-- 3. A takes product 1.                                                                      Expect: 1 row updated
UPDATE shopdb_test.products SET stock_qty = stock_qty + 1 WHERE id = 1;

-- 6. (after 4 and 5 in B) A wants product 2, which B holds.                                  Expect: it WAITS, no result yet
UPDATE shopdb_test.products SET stock_qty = stock_qty + 1 WHERE id = 2;

-- 8. (after 7 in B) Give everything back, in both sessions.
ROLLBACK;

-- 9. How the shop avoids it: do 2, 3, 6 here, and in B start with product 1 too. B only waits for A, and nobody gets an error.
