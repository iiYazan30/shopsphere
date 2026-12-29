# ShopSphere monitoring

Run from the repo root in Git Bash with Node 24. Set the four monitoring passwords and a stable
32-character or longer `KIBANA_ENCRYPTION_KEY` in `.env`. Use letters and digits for `MONITOR_DB_PASSWORD`.
Keep the same encryption key across restarts so Kibana can read the connectors.

1. Start the base services and the Windows backend on port 8081. Restart the backend if you just set
   `METRICS_PASSWORD`. Stop the second MySQL server if it is running.
2. Run `bash monitoring/setup.sh`. It creates the accounts, starts both services and loads the board. Rerun the same
   command after changing settings or dashboard files.
3. Open Kibana at [http://127.0.0.1:5601](http://127.0.0.1:5601) (or your `KIBANA_PORT`).
   Sign in as `elastic` with `ELASTIC_PASSWORD`. Open **Dashboards → ShopSphere health**.
4. Stop the board and collector with `docker compose --profile monitoring stop collector kibana`.

Produce read-only traffic with `node monitoring/load.mjs --seconds 60 --workers 4`.
Replay the long transaction with `bash monitoring/long-transaction.sh`. It holds a consistent
snapshot on `shopdb_full`, then closes that connection after it sees its fired alert. The replay
prints the fired and recovered messages and exits nonzero if a wait fails.

| Alert | Threshold and response |
|---|---|
| Long transaction | The newest sample within 20 s shows an open transaction aged 30 s or more. Checkout lock waits are capped at 5 s and reports stop at 20 s. An open transaction can block purge or hold locks. Verify the thread and user from the alert, then end the session if it is safe to do so. |
| Slow requests | HTTP p95 exceeds 1,000 ms in at least three samples in a minute with 20 or more requests. Store pages and checkout target 1 s. Check the slow endpoints, MySQL latency, and connection pool. |
| Server errors | More than 1% of requests in the last minute are 5xx, with at least 20 requests to avoid alerts on sparse traffic. Check backend logs and dependency health. The board shows 4xx separately. |

Rules run every 10 s. Their state changes go to `shop-alerts` and firings also go to the Kibana server
log. The free licence has no email. If the collector stops, alerts clear as their data windows expire.
Metric samples are retained for about 14 days. Rate and latency charts have gaps during outages or
counter resets. The collector reads server statistics and records no SQL text.

To regenerate the saved objects, run `node monitoring/kibana/build-dashboard.mjs`.
To check the calculations, run `node --test` in `monitoring/collector`.
