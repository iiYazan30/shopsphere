# Step 19: health board and three alerts

29 December 2026. Codex wrote the code from a specification; Claude reviewed it, corrected it and ran everything live.
How to use it: [monitoring/README.md](../../monitoring/README.md).

A small collector reads MySQL's own statistics and the backend's `/actuator/prometheus` every 5 seconds and writes them to
Elasticsearch. Kibana draws them ([the board during the test](board.png)) and checks three rules every 10 seconds.

**Each alert fired on a real problem and cleared by itself** ([output](alerts.txt)):

| Alert | What we did | Fired | Cleared |
|---|---|---|---|
| Transaction open for 30 s or more | `bash monitoring/long-transaction.sh`: opened one, then ended it with `KILL` | 45 and 50 s after opening, in two runs | 20 and 18 s after the `KILL` |
| HTTP p95 above 1 s | Locked `products` for 1.5 s at a time, for 35 s | about 20 s after the first lock | 56 s after the last one |
| More than 1% of requests are 5xx | Stopped Redis for 24 s and sent 206 requests with a session, all answered 500 | about 16 s after stopping | 69 s after Redis was back |

Only the first has a script. The other two were done by hand and look back one minute, so they clear about a minute late.

**Free licence:** Elastic lists Kibana alerting, and connectors that write to an index or the server log, in the free Basic
tier ([table](https://www.elastic.co/subscriptions)); the three rules ran on it. Email, Slack and webhooks are paid, so the
alerts are written to an index and shown on the board.

**What it costs:** 7 statements every 5 s, median 3.8 ms of MySQL time per 5 s (under 0.1%), highest 23 ms. The account can
read statistics and no shop table. Kibana uses about 1 GB of RAM, so it does not run together with the second MySQL server.

**Under load:** 70,303 read-only requests in 185 s with 6 workers, no errors, p95 40.5 ms, while `products` was being locked
for 35 s of it.

**Tests:** `bash backend/test.sh` 142 pass, one new: only the metrics password opens `/actuator/prometheus`, not even a
signed-in admin. `node --test` in `monitoring/collector`: 9 pass.

**Corrected in review and in the live run:** a `mysql2` version with known security holes; a health check with a wrong path;
dashboard files Kibana could not import; commits per second, which was always missing because `global_status` has no
`Com_commit`; charts that looked empty when every value was zero.

**Limits:** if the collector stops, the alerts clear, because there is no data. Public pages keep working without Redis, so
only requests with a session raised the 5xx alert.
