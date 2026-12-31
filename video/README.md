# Video script

Group 08, ShopSphere. **14:35 planned, 15:00 allowed.** Written from the final brief and the files in `evidence/`.
Updated on 31 December 2026 for the shop wall design. Not recorded or fully rehearsed yet; what was tried is [below](#what-was-tried).

**Recording on your own PC? Start with [HANDOFF.md](../HANDOFF.md)**: setup, then each speaker's steps. The assistant prompt is [TEAM-PROMPT.md](TEAM-PROMPT.md).

| File | Use |
|---|---|
| [SCRIPT.md](SCRIPT.md) | The 15 scenes: what to do, what to say, what must appear |
| [CHECKLIST.md](CHECKLIST.md) | What to start, stop and reset. Keep it open while recording |
| [QUESTIONS.md](QUESTIONS.md) | Likely questions for each speaker, with answers |
| [dbeaver/](dbeaver/README.md) | Setup guide in Arabic, and the SQL files of each speaker for DBeaver |

## Who speaks when

The brief says every member presents the parts they led.

| Speaker | Subject | Scenes | Time |
|---|---|---|--:|
| 1, Mohammed Abdulrahman (12325046) | Database design and speed | 1, 6, 7, 8, 9 | 4:40 |
| 2, Yazan Mallah (12323508) | Application and transactions | 2, 3, 4, 5, 10 | 5:10 |
| 3, Emad Atout (12323509) | Operations | 11, 12, 13, 14, 15 | 4:45 |

Scenes 1 to 5 are the brief's Part 1 (4:35, "about 5 min"). Scenes 6 to 15 are its Part 2 (10:00, "about 10 min").

## What the brief grades, and where it is

| Item | Points | Scene |
|---|--:|---|
| Milestone 1 | 10 | Already submitted |
| Flows: browse, search, cart, checkout, order history | 15 | 2 |
| Flows: merchant sign-in, products and stock, dashboard | (same 15) | 3 |
| Tenant isolation with a failed attempt | (same 15) | 4 |
| Polish and speed on the full data | 15 | 1 (row counts), 2 and 3 (Network panel) |
| T01 ten slowest queries, plans, root causes | 10 | 7 |
| T02 before, after, rows examined, write and storage cost | (same 10) | 8 |
| T04 transactions and their rules | 10 | 5, 10 |
| T05 concurrent workers; deadlock reproduced and removed | (same 10) | 10 |
| T06 partition key, `EXPLAIN`, cross-partition queries | 6 | 9 |
| T07 schedule, RPO and RTO, point-in-time restore | 8 | 11, 12 |
| T09 dashboard and alerts | 6 | 14 |
| Schema, ERD, code repository | 10 | 6 |
| Video and report | 10 | The whole video; the report is separate |
| Bonus: replication | +5 | 13 |
| Bonus: Elasticsearch | +5 | 2, 3 |
| Bonus: Kibana | +5 | 14 |

## Not covered, or covered only in part

- **Sharding (+5):** not built, so not in the video.
- **The "before" ranking of T01 is a saved file** from 28 December, made before our indexes existed. It cannot be repeated on
  today's database. Live, scene 7 shows today's ranking and scene 8 repeats two of the slow plans with the index hidden.
- **All ten `EXPLAIN ANALYZE` plans** do not fit in the time. Scene 7 shows the saved file and names the causes.
- **Two of the three alerts** (slow requests, server errors) are only mentioned. Only the long transaction has a script.
- **A missed and a failed backup** are shown as lines in the history, from our test. Repeating them live takes about 8 minutes.
- **`backend/speed-check.sh`**, which times every shopping request, made room for scene 5. Keep it for the live check: 20 seconds.
- **A deadlock by hand** in two DBeaver windows is ready for the live check, but not in the video.
- The admin page, registration, cancelling an order and the phone layout work, but there is no time for them.

## What was tried

31 December 2026, in Chrome 159, on the built site and the full data, with a separate Redis database so that nobody's cart was touched:

| Scene | Tried | Not tried |
|---|---|---|
| 1, 6, 8, 9 | Every statement of `1-database.sql` | |
| 2 | Every click, and one real order (7409107) | |
| 3 | Signing in, the overview, opening the product | Saving the title and stock, and the search after it: they change data |
| 4 | The console line: 404 | `isolation-demo.sh` since the new design; it does not use the pages |
| 5 | Both statements, on that order and on older edits | Seeing your own edits of scene 3 |
| 7 | The ranking, with one query in it | With the one-minute workload: it adds events and removes them |
| 10 | `oversell-keep.sh` (45 s), its result, and the deadlock by hand | `db/deadlocks/run.sh` again |
| 12 | The statement now: 0 free products | During the mistake. 60000 follows from the saved run |
| 13 | Every statement, on the caught-up replica | `replication/demo.sh` again |
| 11, 14, 15 | | Rehearse them |

**DBeaver itself is not tried:** it is not installed on this PC. The SQL ran through the `mysql` client on the same servers. The menus in the
[guide](dbeaver/README.md) come from DBeaver's documentation.

After the header changed to "All products" and "All stores", the clicks of scene 2 up to the filters, My orders, and the merchant's
sign-in and product page were tried again on the running site, without an order.

## Three rules for the recording

1. **Cuts are only for waiting.** The brief does not mention cuts, so mark each one on screen, for example
   "waiting cut: 5 min". Never join two different runs.
2. **Read the numbers on your own screen.** Text in ⟨brackets⟩ is a number to read. The one written is from the evidence
   file; yours will differ a little.
3. **If something fails, record it again.** Never show an old output as if it were live. Saved files are called "saved".
