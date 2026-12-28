-- The ten statement shapes that cost the most total time since the counters were reset.
-- The MAX_EXECUTION_TIME hint is on every read of the workload, so it filters out the
-- workload's own setup queries and anything we type by hand. (QUERY_SAMPLE_TEXT is NULL for a
-- query that always timed out, so it cannot be used for this.)
SELECT ROW_NUMBER() OVER (ORDER BY SUM_TIMER_WAIT DESC) AS place,
       COUNT_STAR AS execs,
       SUM_ERRORS AS timeouts,
       ROUND(SUM_TIMER_WAIT / 1e12, 1) AS total_s,
       ROUND(100 * SUM_TIMER_WAIT / SUM(SUM_TIMER_WAIT) OVER (), 1) AS pct_time,
       ROUND(AVG_TIMER_WAIT / 1e9, 1) AS avg_ms,
       ROUND(QUANTILE_95 / 1e9, 1) AS p95_ms,
       ROUND(SUM_ROWS_EXAMINED / COUNT_STAR) AS rows_examined_avg,
       ROUND(SUM_ROWS_SENT / COUNT_STAR, 1) AS rows_sent_avg,
       SUM_NO_INDEX_USED AS full_scans,
       DIGEST_TEXT AS query
FROM performance_schema.events_statements_summary_by_digest
WHERE SCHEMA_NAME = 'shopdb_full' AND DIGEST_TEXT LIKE 'SELECT%MAX_EXECUTION_TIME%'
ORDER BY SUM_TIMER_WAIT DESC
LIMIT 10;
