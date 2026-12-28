"""Adapts the kit's run_workload.py to our database. Runs once, while the image is built."""
from pathlib import Path

path = Path("run_workload.py")
source = path.read_text(encoding="utf-8")


def replace(old, new):
    global source
    assert source.count(old) == 1, f"the kit changed, expected exactly one: {old}"
    source = source.replace(old, new)


# The kit's "today". Our data is loaded shifted by 105 days (15 weeks).
replace('NOW = "2026-09-13 00:00:00"', 'NOW = "2026-12-27 00:00:00"')

# refunds_report reads payments.store_id, a column the kit's schema does not have, so it always
# failed with error 1054. The store is reached through the order.
replace("store_id, COUNT(*) AS n, SUM(amount) AS refunded FROM payments ",
        "o.store_id, COUNT(*) AS n, SUM(p.amount) AS refunded FROM payments p JOIN orders o ON o.id = p.order_id ")
replace("WHERE status = 'refunded' AND created_at >= DATE_SUB('{NOW}', INTERVAL %s DAY) \"\n     f\"GROUP BY store_id ORDER BY refunded",
        "WHERE p.status = 'refunded' AND p.created_at >= DATE_SUB('{NOW}', INTERVAL %s DAY) \"\n     f\"GROUP BY o.store_id ORDER BY refunded")

path.write_text(source, encoding="utf-8")
