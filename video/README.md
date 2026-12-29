# Video script

Group 08, ShopSphere. **13:55 planned, 15:00 allowed.** Written from the final brief and the files in `evidence/`.
Nothing here has been recorded or rehearsed yet.

| File | Use |
|---|---|
| [SCRIPT.md](SCRIPT.md) | The 15 scenes: what to do, what to say, what must appear |
| [CHECKLIST.md](CHECKLIST.md) | What to start, stop and reset. Keep it open while recording |
| [QUESTIONS.md](QUESTIONS.md) | Five likely questions for each speaker, with answers |
| `counts.sql`, `before-after.sql` | Used in scenes 1 and 8. They only read. **Not run yet: try them in the rehearsal** |

## Who speaks when

The speakers are numbered because the parts are not assigned yet. The brief says every member presents the parts they led.

| Speaker | Subject | Scenes | Time |
|---|---|---|--:|
| 1 | Database design and speed | 1, 6, 7, 8, 9 | 4:40 |
| 2 | Application and transactions | 2, 3, 4, 5, 10 | 4:40 |
| 3 | Operations | 11, 12, 13, 14, 15 | 4:35 |

Scenes 1 to 5 are the brief's Part 1 (4:05, "about 5 min"). Scenes 6 to 15 are its Part 2 (9:50, "about 10 min").

## What the brief grades, and where it is

| Item | Points | Scene |
|---|--:|---|
| Milestone 1 | 10 | Already submitted |
| Flows: browse, search, cart, checkout, order history | 15 | 2 |
| Flows: merchant sign-in, products and stock, dashboard | (same 15) | 3 |
| Tenant isolation with a failed attempt | (same 15) | 4 |
| Polish and speed on the full data | 15 | 1 (row counts), 2 and 3 (Network panel), 5 |
| T01 ten slowest queries, plans, root causes | 10 | 7 |
| T02 before, after, rows examined, write and storage cost | (same 10) | 8 |
| T04 transactions and their rules | 10 | 10 |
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
- The admin page, registration, cancelling an order and the phone layout work, but there is no time for them.

## Three rules for the recording

1. **Cuts are only for waiting.** The brief does not mention cuts, so mark each one on screen, for example
   "waiting cut: 5 min". Never join two different runs.
2. **Read the numbers on your own screen.** Text in ⟨brackets⟩ is a number to read. The one written is from the evidence
   file; yours will differ a little.
3. **If something fails, record it again.** Never show an old output as if it were live. Saved files are called "saved".
