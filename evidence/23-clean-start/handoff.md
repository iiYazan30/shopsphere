# Step 23: HANDOFF.md tried from a fresh clone

31 December 2026, on Yazan's PC, beside the running shop: a fresh clone of commit `409477d`, its own Compose project, ports and empty volumes. Everything below ran on
**1% of the data** with the small memory settings of HANDOFF.md, so its times and sizes say nothing about the full data.

| Part | Result |
|---|---|
| Passwords, servers, search account | 14 passwords filled, all healthy after 43 s |
| Data, `db/migrate.sh` | Loaded, version 22 |
| The same again with `load.sh --replace`, emptied carts and rebuilt search | Passed, and search answered again |
| `isolation-demo.sh` | All as expected, before and after the replacement |
| Scenes 2 and 3 and the console line of scene 4, in Edge by script | Search, filters, cart, one order, title and stock saved, found in search, 404 for the other store |
| Scenes 1, 5 to 10: every statement of `1-database.sql` and `2-application.sql`, through the `mysql` client | No SQL error. The order number of 8a and 8b does not exist at 1% |
| Scene 7 workload, scene 10 tests | 320 buyers: 100 orders. Deadlocks 799, 1445, 0 |
| Scene 11 | First backup by itself; `status` shows it. No `MISSED` or `FAILED` lines, so the words of that scene differ on a new PC |
| Scene 12, `pitr-demo.sh` | PASSED in 122 s |
| Scene 13, `setup.sh`, `3-replica.sql`, `demo.sh` | PASSED, all 13 tables identical |
| Scene 14, `monitoring/setup.sh`, `long-transaction.sh` | Fired after 40 s, cleared after 60 s. The collector was kept away from the real backend, so the traffic panels were not checked |

**Found:** the oversell test leaves "The last mugs" as product 1 in the shop's search index. Saving product 1 twice, as HANDOFF.md says, repaired it.

**The prompt:** Codex (`gpt-6.2-sol`) got a fresh clone and [the prompt](../../video/TEAM-PROMPT.md), once for each speaker number, with one addition: answer once, run nothing, list
what is missing. It could explain all three parts and found every file they use. Its useful findings (ports, DBeaver connections, recovery after a stopped load, the search entry above) are in HANDOFF.md.

**Not tried:** the full data in one run from this guide, another PC, macOS or Linux, installing the programs, DBeaver itself, and a recording.
Load time and disk needs of the full data come from earlier steps: [02](../02-load/README.md), [07](../07-partitions/README.md), [17](../17-backup/README.md), and Flyway's own times on the live
database, added up: 64 minutes, plus 8 for filling `order_items.store_id`.
