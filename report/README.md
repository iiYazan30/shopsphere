# Final report

`node report/build.mjs` builds `DB102-Final-08-ShopSphere.pdf`. It needs Node and Chrome or Edge, nothing else.

| File | What it is |
|---|---|
| `report.html` | The text |
| `figures.mjs` | Draws the ERD and the charts from `docs/erd.md`, the migrations and `evidence/` |
| `claims.tsv` | Every number in the text, its source file and the exact words there |

The build stops when a number above 12 has no line in `claims.tsv`, when a source file no longer says it, or when the PDF
passes 10 pages. It checks that the number exists in the source; whether the sentence uses it correctly is for a reader.

## Still to fill (yellow in the PDF)

- Names and student numbers; the contribution table; the sentence on how the group used AI.

## Where the evidence is missing or disagrees

| What | What the report does |
|---|---|
| The brief asks to prove the backup schedule. The binary log copy runs by itself; the weekly and daily backups are started by hand | Says so in section 7 |
| `docs/erd.md` lacks `search_changes`, added by V22 after the diagram was generated | Reads that table from V22. Run `bash db/erd.sh > docs/erd.md` before submitting |
| Step 13 after the index change: its README says 325 and 813 ms (dashboards) and 22 ms (orders); `speed-check.txt` says 275, 853 and 21 | Uses `speed-check.txt`, the raw output. The "before" of 1,102 ms exists only in the README |
| Step 18: the restore is 460 s in one line of `pitr-demo.txt` and 461 s in its summary | Uses 461, which adds up to the 494 s total |
| `evidence/13-merchant/workload-dated/workload.txt` prints "7,408,986 orders" | Not used: the program prints the highest id, not a count. The table was loaded with 6,000,000 |
| `test-migrations.txt` covers V1 to V19; V20 to V22 came later | Says "the first 19" |
| The size of the database now (about 22 GB) and the alert times of the two tests done by hand have no raw output | The size is left out; the times come from the step 19 README |
| Step 22 timed the dashboard in the browser for 30 days only | The 90-day row says "not measured"; its API time is given |
| Sharding is not built; the replica has no automatic failover | Both are stated |
