const serverMetric = /^http_server_requests_seconds_(count|bucket)$/;
const poolMetric = {
  hikaricp_connections_active: 'active',
  hikaricp_connections_pending: 'pending',
  hikaricp_connections_max: 'max',
};

export function parsePrometheus(text) {
  const series = new Map();
  const pool = {};
  let started;
  for (const line of text.split('\n')) {
    const match = /^(\w+)(?:\{(.*)\})?\s+(\S+)/.exec(line);
    if (!match) continue;
    const [, name, rawLabels = '', rawValue] = match;
    const value = Number(rawValue);
    if (!Number.isFinite(value)) continue;
    if (name === 'process_start_time_seconds') started = value;
    if (Object.hasOwn(poolMetric, name)) {
      const field = poolMetric[name];
      pool[field] = (pool[field] ?? 0) + value;
    }
    if (!serverMetric.test(name)) continue;
    const labels = Object.fromEntries(Array.from(
      rawLabels.matchAll(/(\w+)="((?:[^"\\]|\\.)*)"/g),
      ([, key, raw]) => [key, raw.replace(/\\(["\\n])/g, (_, char) => char === 'n' ? '\n' : char)],
    ));
    const {le, method, status, uri} = labels;
    if (!method || !uri || uri === '/actuator' || uri.startsWith('/actuator/')) continue;
    delete labels.le;
    const key = JSON.stringify(Object.entries(labels).sort());
    const endpoint = uri.startsWith('/') ? method + ' ' + uri : undefined;
    const entry = series.get(key) ?? {endpoint, status, buckets: new Map()};
    if (name.endsWith('_count')) entry.count = value;
    else if (le !== undefined) entry.buckets.set(le === '+Inf' ? Infinity : Number(le) * 1000, value);
    series.set(key, entry);
  }
  return {started, series, pool};
}

export function delta(current, previous) {
  if (Number.isFinite(current) && Number.isFinite(previous) && current >= previous) return current - previous;
}

export function percentile(buckets, fraction) {
  const sorted = [...buckets].sort(([a], [b]) => a - b);
  const total = sorted.at(-1)?.[1];
  if (!total) return;
  const rank = fraction * total;
  let lower = 0;
  let seen = 0;
  for (const [upper, count] of sorted) {
    if (count >= rank) {
      if (upper === Infinity) return lower;
      return lower + (upper - lower) * (rank - seen) / (count - seen);
    }
    lower = upper;
    seen = count;
  }
}

function histogramDelta(current, previous) {
  if (previous && current.size !== previous.size) return;
  const buckets = new Map();
  let seen = 0;
  for (const [upper, count] of [...current].sort(([a], [b]) => a - b)) {
    const change = delta(count, previous ? previous.get(upper) : 0);
    if (change === undefined || change < seen) return;
    buckets.set(upper, change);
    seen = change;
  }
  return buckets;
}

function summarize(changes) {
  let requests = 0;
  let errors5xx = 0;
  let errors4xx = 0;
  const buckets = new Map();
  let complete = true;
  for (const {status, count, histogram} of changes) {
    requests += count;
    if (status?.startsWith('5')) errors5xx += count;
    if (status?.startsWith('4')) errors4xx += count;
    if (!histogram?.size || histogram.get(Infinity) !== count) complete = false;
    for (const [upper, change] of histogram ?? []) {
      buckets.set(upper, (buckets.get(upper) ?? 0) + change);
    }
  }
  return {requests, errors_5xx: errors5xx, errors_4xx: errors4xx,
    p50_ms: complete ? percentile(buckets, 0.50) : undefined,
    p95_ms: complete ? percentile(buckets, 0.95) : undefined};
}

export function httpSample(current, previous) {
  if (!current) return {http: {up: 0}, endpoints: []};
  const {series, pool} = current;
  const http = {up: 1};
  const endpoints = [];
  const result = {http, pool, endpoints};
  if (!previous || current.started !== previous.started || current.time <= previous.time) return result;

  const groups = new Map();
  const missing = new Set();
  for (const [key, before] of previous.series) {
    if (!series.has(key)) missing.add(before.endpoint);
  }
  for (const [key, {endpoint, status, count, buckets}] of series) {
    const before = previous.series.get(key);
    // A series created after the preceding scrape starts at zero.
    const change = delta(count, before ? before.count : 0);
    if (change === undefined) {
      missing.add(endpoint);
      continue;
    }
    if (!change) continue;
    const group = groups.get(endpoint) ?? [];
    group.push({status, count: change, histogram: histogramDelta(buckets, before?.buckets)});
    groups.set(endpoint, group);
  }
  for (const [endpoint, group] of groups) {
    if (!endpoint || missing.has(endpoint)) continue;
    const {requests, p95_ms, errors_5xx} = summarize(group);
    endpoints.push({endpoint, http: {requests, p95_ms, errors_5xx}});
  }
  if (!missing.size) {
    Object.assign(http, summarize([...groups.values()].flat()));
    http.rps = http.requests * 1000 / (current.time - previous.time);
    if (http.requests) http.error_pct = http.errors_5xx * 100 / http.requests;
  }
  return result;
}

export function mysqlSample(current, previous) {
  if (!current) return {mysql: {up: 0}};
  const {status, gauges, maxConnections} = current;
  const mysql = {
    up: 1, ...gauges, threads_running: status.Threads_running, connections: status.Threads_connected,
    connections_pct: maxConnections > 0 && Number.isFinite(status.Threads_connected)
      ? status.Threads_connected * 100 / maxConnections : undefined,
  };
  if (!previous || current.time <= previous.time ||
      delta(status.Uptime, previous.status.Uptime) === undefined) return {mysql};
  const seconds = (current.time - previous.time) / 1000;
  const diff = key => delta(status[key], previous.status[key]);
  const logical = diff('Innodb_buffer_pool_read_requests');
  const disk = diff('Innodb_buffer_pool_reads');
  const queries = diff('Questions');
  const commits = diff('Com_commit');
  Object.assign(mysql, {
    qps: queries === undefined ? undefined : queries / seconds,
    commits_per_s: commits === undefined ? undefined : commits / seconds,
    p95_ms: percentile(histogramDelta(current.buckets, previous.buckets) ?? [], 0.95),
    errors: delta(current.errors, previous.errors),
    buffer_pool_hit_pct: logical > 0 && disk <= logical ? 100 * (1 - disk / logical) : undefined,
    disk_reads_per_s: disk === undefined ? undefined : disk / seconds,
    row_lock_waits: diff('Innodb_row_lock_waits'),
    row_lock_ms: diff('Innodb_row_lock_time'),
  });
  return {mysql, collector: {
    db_ms: delta(current.cost.db_ms, previous.cost.db_ms),
    statements: delta(current.cost.statements, previous.cost.statements),
  }};
}
