import assert from 'node:assert/strict';
import test from 'node:test';
import {delta, httpSample, mysqlSample, parsePrometheus, percentile} from './metrics.mjs';

function scrape(time, lines) {
  return {time, ...parsePrometheus(lines.join('\n'))};
}

function requests(uri, status, count, fast = count) {
  const labels = 'uri="' + uri + '",status="' + status + '",method="GET"';
  return [
    'http_server_requests_seconds_count{' + labels + '} ' + count,
    'http_server_requests_seconds_bucket{' + labels + ',le="0.1"} ' + fast,
    'http_server_requests_seconds_bucket{' + labels + ',le="+Inf"} ' + count,
  ];
}

test('counter reset leaves out affected interval values', () => {
  assert.equal(delta(2, 3), undefined);
  assert.equal(delta(3, 3), 0);
  const before = scrape(1000, requests('/api/products', '200', 12));
  const after = scrape(2000, requests('/api/products', '200', 1));
  assert.deepEqual(httpSample(after, before).http, {up: 1});
  assert.deepEqual(httpSample(after, {...before, started: 1}).http, {up: 1});
});

test('first samples contain gauges without invented counter values', () => {
  const web = httpSample(scrape(1000, [
    ...requests('/api/products', '200', 4),
    'hikaricp_connections_active{pool="HikariPool-1"} 2',
  ]));
  assert.deepEqual(web, {http: {up: 1}, pool: {active: 2}, endpoints: []});
  const db = mysqlSample({status: {Threads_running: 2, Threads_connected: 5}, maxConnections: 100,
    gauges: {longest_trx_s: 0}});
  assert.deepEqual(db, {mysql: {up: 1, threads_running: 2, connections: 5, connections_pct: 5, longest_trx_s: 0}});
});

test('a down source reports only its availability', () => {
  assert.deepEqual(httpSample(undefined, scrape(1000, [])), {http: {up: 0}, endpoints: []});
  assert.deepEqual(mysqlSample(), {mysql: {up: 0}});
});

test('percentiles interpolate and clamp to the highest finite bound', () => {
  const histogram = new Map([[100, 4], [200, 9], [300, 10], [Infinity, 10]]);
  assert.equal(percentile(histogram, 0.5), 120);
  assert.equal(percentile(histogram, 0.95), 250);
  assert.equal(percentile([[100, 4], [200, 8], [Infinity, 10]], 0.95), 200);
  assert.equal(percentile([[100, 0], [Infinity, 0]], 0.95), undefined);
});

test('an empty interval has measured zero traffic and no latency or error percentage', () => {
  const lines = requests('/api/products', '200', 4);
  const {http, endpoints} = httpSample(scrape(2000, lines), scrape(1000, lines));
  assert.equal(http.requests, 0);
  assert.equal(http.rps, 0);
  assert.equal(http.p50_ms, undefined);
  assert.equal(http.p95_ms, undefined);
  assert.equal(http.error_pct, undefined);
  assert.deepEqual(endpoints, []);
});

test('Prometheus escapes, +Inf and actuator exclusion', () => {
  const uri = String.raw`/api/a\"b\\c\n{productId}`;
  const parsed = scrape(1000, [
    ...requests(uri, '200', 4),
    ...requests('/actuator', '200', 19),
    ...requests('/actuator/prometheus', '200', 35),
  ]);
  const [entry] = parsed.series.values();
  assert.equal(parsed.series.size, 1);
  assert.equal(entry.endpoint, 'GET /api/a"b\\c\n{productId}');
  assert.equal(entry.buckets.get(Infinity), 4);
});

test('rate uses elapsed time and 5xx percentage excludes 4xx from the numerator', () => {
  const uri = '/api/products/{productId}';
  const before = scrape(1000, [...requests(uri, '200', 10, 0), ...requests('/actuator/health', '200', 1)]);
  const after = scrape(3500, [
    ...requests(uri, '200', 17, 7), ...requests(uri, '404', 1), ...requests(uri, '503', 2),
    ...requests('/actuator/health', '200', 7),
  ]);
  const {http, endpoints} = httpSample(after, before);
  assert.equal(http.rps, 4);
  assert.equal(http.requests, 10);
  assert.equal(http.errors_4xx, 1);
  assert.equal(http.error_pct, 20);
  assert.equal(http.p50_ms, 50);
  assert.equal(http.p95_ms, 95);
  assert.deepEqual(endpoints, [{endpoint: 'GET ' + uri, http: {requests: 10, errors_5xx: 2, p95_ms: 95}}]);
});

test('MySQL differences use elapsed seconds and omit individually reset counters', () => {
  const before = {time: 1000, status: {Uptime: 10, Threads_running: 1, Threads_connected: 3, Questions: 100,
    Com_commit: 8, Innodb_buffer_pool_read_requests: 50, Innodb_buffer_pool_reads: 5},
  buckets: new Map([[100, 25], [200, 50], [Infinity, 50]]), maxConnections: 100, errors: 4,
  cost: {db_ms: 5, statements: 3}};
  const after = {...before, time: 3000, status: {...before.status, Uptime: 12, Questions: 120, Com_commit: 1,
    Innodb_buffer_pool_read_requests: 150, Innodb_buffer_pool_reads: 15},
  buckets: new Map([[100, 30], [200, 60], [Infinity, 60]]), errors: 5, cost: {db_ms: 8, statements: 7}};
  const sample = mysqlSample(after, before);
  assert.equal(sample.mysql.qps, 10);
  assert.equal(sample.mysql.commits_per_s, undefined);
  assert.equal(sample.mysql.p95_ms, 190);
  assert.equal(sample.mysql.buffer_pool_hit_pct, 90);
  assert.equal(sample.mysql.disk_reads_per_s, 5);
  assert.deepEqual(sample.collector, {db_ms: 3, statements: 4});
  assert.equal(mysqlSample({...after, status: {...after.status, Uptime: 1}}, before).mysql.qps, undefined);
});

test('requests without a route template count toward system totals only', () => {
  const before = scrape(1000, []);
  const after = scrape(2000, requests('NOT_FOUND', '404', 1));
  const sample = httpSample(after, before);
  assert.equal(sample.http.requests, 1);
  assert.equal(sample.http.errors_4xx, 1);
  assert.deepEqual(sample.endpoints, []);
});
