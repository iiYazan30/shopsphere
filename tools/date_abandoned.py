"""Adds the date to the inner half of the workload's abandoned_checkouts query, inside the tools container.

An order in the same session comes after its checkout started, so the answer is the same, but MySQL can then
skip the other months of the partitioned events table. Used by db/baseline/measure.sh when DATED=1.
"""
path = "run_workload.py"
code = open(path, encoding="utf-8").read()
for old, new in [
    ("AND x.event_type = 'order_placed')\"",
     "AND x.event_type = 'order_placed' AND x.occurred_at >= DATE_SUB('{NOW}', INTERVAL %s DAY))\""),
    ("lambda s, r: (s.rand_store(r), r.randint(1, 7))),", "lambda s, r: (lambda store, days: (store, days, days))(s.rand_store(r), r.randint(1, 7))),"),
]:
    assert code.count(old) == 1, old
    code = code.replace(old, new)
open(path, "w", encoding="utf-8").write(code)
