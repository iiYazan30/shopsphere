# Step 13: the merchant's and the admin's API

29 December 2026, on the full data. Written by Codex from a specification; reviewed, tested and measured by Claude.

**Result: the dashboard of the biggest store (12% of all orders) opens well under the 2-second target, and its order
list takes about 20 ms a page. Merchants manage products, stock and orders of their own stores only, and the admin can
suspend a store.**

| File | What it is | Command |
|---|---|---|
| `speed-check.txt` | Every merchant and admin page, for the biggest store and a small one | `bash backend/merchant-speed-check.sh` |
| `workload-dated/` | The course workload for one minute after the index change | `DATED=1 DURATION=60 bash db/baseline/measure.sh evidence/13-merchant/workload-dated` |

All 124 backend tests pass. The isolation test of step 8 found the new endpoints by itself.

## One index changed (migration V21)

The order list was slow for the biggest store because the index was `(store_id, created_at, total)`, while pages go by
date and then id, so MySQL sorted all 720,000 orders for each page. The new one is
`(store_id, created_at, id, status, total)`:

| Biggest store, median of 10 | Before | After |
|---|---|---|
| Orders, newest | 1,102 ms | 22 ms |
| Orders, second page of 100 | 1,218 ms | 20 ms |
| Orders with one status (pending) | 968 ms | 19 ms |
| Dashboard, 30 days | 430 ms | 325 ms |
| Dashboard, 90 days | 1,175 ms | 813 ms |

It replaces the old index and is 7 MB bigger (196 MB). The workload queries that used the old one did not get slower:
`recent_orders_store` 2.7 to 2.6 ms, `store_dashboard_kpis` 5.1 to 5.1, `store_orders_by_status` 9.5 to 3.9.

## Rules in the code

- **Stock changes are relative** ("+20"), in one `UPDATE`, because customers may be buying at that moment.
- **Order status** moves only forward: pending, paid, fulfilled, shipped, delivered. It can be cancelled before shipping
  and refunded after delivery. The order row is locked first, so two clicks on "cancel" return the stock once.
- **Suspending** a store hides it and its products at once and refuses its checkouts. Its merchant still sees everything.
- Price, stock and status changes land in `audit_log` with the user who made them.
