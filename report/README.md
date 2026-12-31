# Final report

`node report/build.mjs` builds `DB102-Final-08-ShopSphere.pdf`. It needs Node and Chrome or Edge, nothing else.

| File | What it is |
|---|---|
| `report.html` | The text |
| `figures.mjs` | Draws the ERD and the charts from `docs/erd.md` and `evidence/` |
| `claims.tsv` | Every number in the text, its source file and the exact words there |
| `pictures/` | The site as it was on 31 December 2026: `home`, `search` and `merchant` at desktop size, from `evidence/26-polish/shots.mjs`. It only reads |

The build stops when a number above 12 has no line in `claims.tsv`, when a source file no longer says it, or when the PDF
passes 10 pages. It checks that the number exists in the source; whether the sentence uses it correctly is for a reader.

## Still to fill (yellow in the PDF)

- The sentence on how each member reviewed the AI's work and can explain it.

## Where the evidence is missing or disagrees

| What | What the report does |
|---|---|
| The daily backup ran by itself at its real time. The weekly one ran by itself only at a test time; its first real Friday is 1 January 2027 | Says so in section 7. Change it when `bash backup/backup.sh status` shows that run |
| Step 13 after the index change: its README says 325 and 813 ms (dashboards) and 22 ms (orders); `speed-check.txt` says 275, 853 and 21 | Uses `speed-check.txt`, the raw output. The "before" of 1,102 ms exists only in the README |
| Step 18: the restore is 460 s in one line of `pitr-demo.txt` and 461 s in its summary | Uses 461, which adds up to the 494 s total |
| `evidence/13-merchant/workload-dated/workload.txt` prints "7,408,986 orders" | Not used: the program prints the highest id, not a count. The table was loaded with 6,000,000 |
| The comparison of the schema with the real full database covers V1 to V19. The newer test in `23-clean-start` applies all 22, but its `shopdb_full` was the 1% copy | Says both, separately |
| The size of the database now (about 22 GB) and the alert times of the two tests done by hand have no raw output | The size is left out; the times come from the step 19 README |
| The browser times of "Place order" and the 30-day dashboard are from step 22, before the new look. The 90-day dashboard was never timed in the browser | Says so under the table |
| The store pages timed in step 26 do not include store 1, the biggest: it was only the warm-up load | Says "a different one each time"; store 1 has its API time |
| Test orders: 122 were counted in step 22; three more are known by number (7409104 to 7409106) | Gives both, not a new total |
| Sharding is not built; the replica has no automatic failover | Both are stated |
