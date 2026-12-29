import {rm, writeFile} from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import mysql from 'mysql2/promise';
import {httpSample, mysqlSample, parsePrometheus} from './metrics.mjs';

const env = process.env;
const interval = Number(env.INTERVAL_SECONDS ?? 5) * 1000;
const auth = (user, password) => 'Basic ' + Buffer.from(user + ':' + password).toString('base64');
const stop = new AbortController();
process.once('SIGTERM', () => stop.abort());
process.once('SIGINT', () => stop.abort());

function timeout(ms) {
  return AbortSignal.any([stop.signal, AbortSignal.timeout(ms)]);
}

let db;
stop.signal.addEventListener('abort', () => db?.destroy(), {once: true});
const measured = value => value == null ? undefined : Number(value);

async function readMysql() {
  try {
    if (!db) {
      db = await mysql.createConnection({
        host: 'mysql', user: 'shop_monitor', password: env.MONITOR_DB_PASSWORD,
        ssl: {rejectUnauthorized: false}, connectTimeout: 2000,
      });
      stop.signal.throwIfAborted();
      await db.query({sql: 'SET SESSION autocommit = 1, SESSION max_execution_time = 2000', timeout: 2500});
    }
    const read = async sql => {
      stop.signal.throwIfAborted();
      return (await db.query({sql, timeout: 2500}))[0];
    };
    const rows = await read(
      "SELECT VARIABLE_NAME, VARIABLE_VALUE FROM performance_schema.global_status WHERE VARIABLE_NAME IN (" +
      "'Uptime', 'Questions', 'Threads_running', 'Threads_connected', " +
      "'Innodb_buffer_pool_read_requests', 'Innodb_buffer_pool_reads', 'Innodb_row_lock_waits', 'Innodb_row_lock_time')");
    const status = Object.fromEntries(rows.map(row => [row.VARIABLE_NAME, Number(row.VARIABLE_VALUE)]));
    const [{maxConnections}] = await read('SELECT @@GLOBAL.max_connections AS maxConnections');
    const histogram = await read(
      'SELECT BUCKET_TIMER_HIGH / 1000000000 AS ms, COUNT_BUCKET_AND_LOWER AS count, ' +
      'BUCKET_TIMER_HIGH = 18446744073709551615 AS unbounded FROM performance_schema.events_statements_histogram_global');
    // global_status has no Com_commit, so commits are counted here.
    const [{errors, commits}] = await read(
      "SELECT SUM(SUM_ERRORS) AS errors, SUM(IF(EVENT_NAME = 'statement/sql/commit', COUNT_STAR, 0)) AS commits " +
      'FROM performance_schema.events_statements_summary_global_by_event_name');
    status.Com_commit = measured(commits);
    const [history] = await read(
      "SELECT COUNT AS history_list_length FROM information_schema.innodb_metrics WHERE NAME = 'trx_rseg_history_len' AND STATUS = 'enabled'");
    const [oldest] = await read(
      'SELECT GREATEST(0, TIMESTAMPDIFF(SECOND, trx_started, NOW())) AS longest_trx_s, ' +
      'trx_mysql_thread_id AS longest_trx_thread, PROCESSLIST_USER AS longest_trx_user, ' +
      'trx_rows_modified AS longest_trx_rows_modified, trx_rows_locked AS longest_trx_rows_locked ' +
      'FROM information_schema.innodb_trx LEFT JOIN performance_schema.threads ON PROCESSLIST_ID = trx_mysql_thread_id ' +
      'WHERE trx_mysql_thread_id NOT IN (0, CONNECTION_ID()) ORDER BY trx_started, trx_mysql_thread_id LIMIT 1');
    const [cost] = await read(
      "SELECT SUM(SUM_TIMER_WAIT) / 1000000000 AS db_ms, SUM(COUNT_STAR) AS statements " +
      "FROM performance_schema.events_statements_summary_by_user_by_event_name WHERE USER = 'shop_monitor'");
    return {
      time: performance.now(), status, maxConnections: Number(maxConnections), errors: measured(errors),
      buckets: new Map(histogram.map(row => [row.unbounded ? Infinity : Number(row.ms), Number(row.count)])),
      gauges: {...history, ...(oldest ?? {longest_trx_s: 0})},
      cost: {db_ms: measured(cost.db_ms), statements: measured(cost.statements)},
    };
  } catch (error) {
    db?.destroy();
    db = undefined;
    throw error;
  }
}

async function readHttp() {
  const response = await fetch('http://host.docker.internal:8081/actuator/prometheus', {
    headers: {Authorization: auth('monitor', env.METRICS_PASSWORD)},
    signal: timeout(3000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error('Scrape failed');
  }
  return {...parsePrometheus(await response.text()), time: performance.now()};
}

async function send(timestamp, system, endpoints) {
  const documents = [{kind: 'system', ...system}, ...endpoints.map(fields => ({kind: 'endpoint', ...fields}))];
  const body = documents.map(doc =>
    '{"create":{"_index":"shop-metrics"}}\n' + JSON.stringify({'@timestamp': timestamp, ...doc}) + '\n').join('');
  const response = await fetch('http://elasticsearch:9200/_bulk', {
    method: 'POST', body, signal: timeout(3000),
    headers: {
      Authorization: auth('shop_monitor', env.MONITOR_ES_PASSWORD),
      'Content-Type': 'application/x-ndjson',
    },
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error('Bulk request failed');
  }
  if ((await response.json()).errors) throw new Error('Bulk item failed');
  await writeFile('/tmp/collector-ok', '');
}

async function sample(read, source) {
  try {
    return await read();
  } catch {
    if (!stop.signal.aborted) console.error(source + ' sample failed');
  }
}

let previousHttp;
let previousMysql;
try {
  await rm('/tmp/collector-ok', {force: true});
  while (!stop.signal.aborted) {
    const start = performance.now();
    const [http, mysql] = await Promise.all([sample(readHttp, 'Backend'), sample(readMysql, 'MySQL')]);
    const {endpoints, ...web} = httpSample(http, previousHttp);
    const system = {...web, ...mysqlSample(mysql, previousMysql)};
    previousHttp = http;
    previousMysql = mysql;
    if (stop.signal.aborted) break;
    await sample(() => send(new Date().toISOString(), system, endpoints), 'Elasticsearch');
    await sleep(Math.max(0, interval - (performance.now() - start)), undefined, {signal: stop.signal})
      .catch(error => { if (!stop.signal.aborted) throw error; });
  }
} finally {
  db?.destroy();
}
