# Write the replication lag sampler and its chart

**Goal:** show how far the second MySQL server falls behind the first before, during and after a write load. The chart and
its numbers are the evidence for step 20 of PLAN.md, so a wrong or optimistic number is worse than no number.

**Context:** read AGENTS.md and PLAN.md first. `mysql` (server id 1) is the source and `mysql2` its GTID replica, both in
compose.yaml. Every transaction has an id like `5ac63c5e-02ff-11f2-8625-3a153a48c44b:3823`, all from one source UUID.
Transactions commit on several threads, so `gtid_executed` can briefly have gaps (`:1-90:92-95`). Both containers share one
clock; Windows has another one, so never use the clock of Node for a measurement. Windows has Node 24 and no Python.
Claude writes the setup and the load in parallel, in the same folder.

**Scope:** may create `replication/lag.mjs` and `replication/lag.test.mjs` only. May not touch any other file, run Docker,
commit, or install anything. No npm packages.

**Interface:**

1. `node replication/lag.mjs sample --out lag.csv --stop-file FILE [--interval 200]`
   - Keeps ONE open mysql client per server for the whole run:
     `docker compose exec -T <service> sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N --unbuffered'`, with the
     query written to its stdin every interval. Starting a client per sample is too slow on Windows. Never print the password.
   - Never sends a query to a server before that server answered the one before.
   - Header: `source_ms,source_count,replica_ms,replica_count,seconds_behind,receiver,applier`. The `_ms` columns are
     each server's own `UNIX_TIMESTAMP(NOW(6)) * 1000`, read in the same statement as its `@@gtid_executed`. The `_count`
     columns are the number of transactions in that set (sum of all intervals). `receiver` and `applier` are the
     `SERVICE_STATE` of `performance_schema.replication_connection_status` and `replication_applier_status`.
     `seconds_behind` is MySQL's own `Seconds_Behind_Source` from `SHOW REPLICA STATUS`, or `NULL`.
   - Stops cleanly when FILE exists. Exits non-zero if a client dies, a query fails or no answer comes for 10 s.
2. `node replication/lag.mjs chart --in lag.csv --marks marks.csv --out lag.svg`
   - `marks.csv` has no header, lines of `epoch_ms,label` in the servers' clock. The labels are, in order:
     `orders start`, `price change`, `writes stop`. The price change is one big transaction while orders continue.
   - Writes a static SVG and prints the summary to stdout: samples, sampling interval (median and highest), peak lag and when,
     median and p95 lag during the load, most transactions waiting, time from `writes stop` until the replica had
     everything, and any sample where a thread was not `ON`.
   - Fails with a clear message, and writes nothing, on an empty file, missing columns, a value that is not a number, fewer
     than 10 samples, no sample before the first mark, or a replica that never caught up after `writes stop`.

**How lag is defined:** a replica sample `(t, r)` is behind if the newest source sample taken at or before `t` has a count
above `r`. Its lag is `t` minus the time of the LAST source sample whose count was at most `r`: what a reader of the replica
sees is at most that old. Otherwise lag is 0. It is an upper bound, high by at most one interval; say so in the SVG. If no source
sample is old enough to answer, the value is unknown: fail rather than write 0. `Seconds_Behind_Source` is only a cross-check:
print its peak in the summary.

**The chart:** 960 px wide, readable at half size, white-ish surface `#fcfcfb`, text `#0b0b0b` and `#52514e`, system font.
Two panels one above the other, sharing the time axis (seconds since the first sample): lag in seconds, and transactions
waiting. Never two y-axes in one panel. One series per panel, both in `#2a78d6`, 2 px line, light area fill allowed, thin
grey grid. The three marks are thin vertical lines with their label at the top, with no overlapping text. Label the peak of each
panel directly. Title states the finding with the measured peak; the subtitle says what was measured. Escape text for XML.

**Constraints:** short, plain code, in the style of `monitoring/load.mjs`. Put the calculations in exported pure functions.
Importing the file must not run it.

**Done when:** `node --test replication/lag.test.mjs` passes. It covers at least: GTID counting with gaps, newlines and an empty
set; lag 0 when caught up; lag through one long transaction; the unknown case; recovery time; each refusal listed above;
and an SVG made from synthetic samples. Do not claim anything about real servers: Claude runs it live.

**Deliverable:** the two files and a short report: what you built, what you tested, what is still open.
