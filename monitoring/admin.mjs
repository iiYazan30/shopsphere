import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';

try {
  process.loadEnvFile('.env');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const env = process.env;
const esPort = env.ELASTIC_PORT || 9200;
const kibanaPort = env.KIBANA_PORT || 5601;
const rules = JSON.parse(await readFile(new URL('./kibana/rules.json', import.meta.url)));
const longRule = rules[0];
const auth = 'Basic ' + Buffer.from('elastic:' + (env.ELASTIC_PASSWORD ?? '')).toString('base64');

async function request(port, path, method = 'GET', body, allowMissing = false) {
  const headers = {Authorization: auth, 'kbn-xsrf': 'monitoring'};
  if (body !== undefined && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch('http://127.0.0.1:' + port + path, {
      method, headers, body, signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error(method + ' ' + path + ' could not reach port ' + port);
  }
  if (!response.ok) {
    await response.body?.cancel();
    if (allowMissing && response.status === 404) return;
    throw new Error(method + ' ' + path + ' returned HTTP ' + response.status);
  }
  if (response.status !== 204) return response.json();
}

const es = (path, ...args) => request(esPort, path, ...args);
const kibana = (path, ...args) => request(kibanaPort, path, ...args);

async function preflight() {
  for (const name of ['ELASTIC_PASSWORD', 'MYSQL_ROOT_PASSWORD', 'KIBANA_SYSTEM_PASSWORD', 'KIBANA_ENCRYPTION_KEY',
    'MONITOR_DB_PASSWORD', 'MONITOR_ES_PASSWORD', 'METRICS_PASSWORD']) {
    if (!env[name]?.trim()) throw new Error('Set ' + name + ' in .env');
  }
  if (env.KIBANA_ENCRYPTION_KEY.length < 32) throw new Error('KIBANA_ENCRYPTION_KEY needs at least 32 characters');
  // MySQL account DDL quotes the password. Use the same password alphabet as the database setup.
  if (!/^[a-zA-Z0-9]+$/.test(env.MONITOR_DB_PASSWORD)) {
    throw new Error('MONITOR_DB_PASSWORD must use letters and digits only');
  }
  const health = await es('/_cluster/health').catch(() => undefined);
  if (!['green', 'yellow'].includes(health?.status)) throw new Error('Elasticsearch is not healthy');
}

function dbSql() {
  if (!env.MONITOR_DB_PASSWORD || !/^[a-zA-Z0-9]+$/.test(env.MONITOR_DB_PASSWORD)) {
    throw new Error('Set MONITOR_DB_PASSWORD in .env using letters and digits only');
  }
  const account = "'shop_monitor'@'%'";
  const sql = [
    'CREATE USER IF NOT EXISTS ' + account + " IDENTIFIED BY '" + env.MONITOR_DB_PASSWORD + "';\n" +
    'ALTER USER ' + account + " IDENTIFIED WITH caching_sha2_password BY '" + env.MONITOR_DB_PASSWORD +
    "' REQUIRE SSL WITH MAX_USER_CONNECTIONS 3;\n" +
    'REVOKE ALL PRIVILEGES, GRANT OPTION FROM ' + account + ';\n' +
    'GRANT PROCESS ON *.* TO ' + account + ';',
  ];
  for (const table of ['global_status', 'threads', 'events_statements_histogram_global',
    'events_statements_summary_global_by_event_name', 'events_statements_summary_by_user_by_event_name']) {
    sql.push('GRANT SELECT ON performance_schema.' + table + ' TO ' + account + ';');
  }
  // Even a failed account statement can include its password in MySQL's error output.
  const result = spawnSync('docker', ['compose', 'exec', '-T', 'mysql', 'sh', '-c',
    'export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"; exec mysql -uroot'], {
    input: sql.join('\n') + '\n', stdio: ['pipe', 'ignore', 'ignore'], timeout: 15000,
  });
  if (result.status !== 0) throw new Error('Could not provision the MySQL monitoring account');
}

function fields(type, names) {
  return Object.fromEntries(names.split(' ').map(name => [name, {type}]));
}

async function provisionElastic() {
  await es('/_security/user/kibana_system/_password', 'POST', {password: env.KIBANA_SYSTEM_PASSWORD});
  await es('/_security/role/shop_monitor', 'PUT', {
    indices: [{names: ['shop-metrics'], privileges: ['create_doc']}],
  });
  await es('/_security/user/shop_monitor', 'PUT', {password: env.MONITOR_ES_PASSWORD, roles: ['shop_monitor']});
  await es('/_index_template/shop-metrics', 'PUT', {
    index_patterns: ['shop-metrics'], data_stream: {},
    template: {
      settings: {number_of_shards: 1, number_of_replicas: 0},
      lifecycle: {data_retention: '14d'},
      mappings: {
        dynamic: false,
        properties: {
          '@timestamp': {type: 'date'}, ...fields('keyword', 'kind endpoint'),
          http: {properties: {
            ...fields('long', 'up requests errors_4xx errors_5xx'),
            ...fields('double', 'rps p50_ms p95_ms error_pct'),
          }},
          pool: {properties: fields('long', 'active pending max')},
          mysql: {properties: {
            ...fields('long', 'up errors threads_running connections row_lock_waits row_lock_ms history_list_length longest_trx_s longest_trx_thread longest_trx_rows_modified longest_trx_rows_locked'),
            ...fields('double', 'qps commits_per_s p95_ms connections_pct buffer_pool_hit_pct disk_reads_per_s'),
            ...fields('keyword', 'longest_trx_user'),
          }},
          collector: {properties: {...fields('double', 'db_ms'), ...fields('long', 'statements')}},
        },
      },
    },
  });
  if (!await es('/_data_stream/shop-metrics', 'GET', undefined, true)) {
    await es('/_data_stream/shop-metrics', 'PUT');
  }
  const mappings = {dynamic: false, properties: {
    '@timestamp': {type: 'date'}, ...fields('keyword', 'rule state message'),
  }};
  if (await es('/shop-alerts/_mapping', 'GET', undefined, true)) {
    await es('/shop-alerts/_mapping', 'PUT', mappings);
  } else {
    await es('/shop-alerts', 'PUT', {mappings, settings: {number_of_shards: 1, number_of_replicas: 0}});
  }
}

async function provisionKibana() {
  const file = await readFile(new URL('./kibana/dashboard.ndjson', import.meta.url));
  const form = new FormData();
  form.append('file', new Blob([file]), 'dashboard.ndjson');
  const imported = await kibana('/api/saved_objects/_import?overwrite=true', 'POST', form);
  if (!imported.success) throw new Error('Kibana could not import the dashboard: ' + JSON.stringify(imported.errors));

  const connectors = await kibana('/api/actions/connectors');
  async function connector(name, type, config) {
    const existing = connectors.find(item => item.name === name && item.connector_type_id === type);
    const body = {name, config, secrets: {}};
    const saved = existing
      ? await kibana('/api/actions/connector/' + existing.id, 'PUT', body)
      : await kibana('/api/actions/connector', 'POST', {...body, connector_type_id: type});
    return saved.id;
  }
  const index = await connector('ShopSphere alerts index', '.index', {index: 'shop-alerts', refresh: true});
  const log = await connector('ShopSphere alert log', '.server-log', {});
  const frequency = {summary: false, notify_when: 'onActionGroupChange', throttle: null};

  for (const rule of rules) {
    const path = '/api/alerting/rule/' + rule.id;
    const existing = await kibana(path, 'GET', undefined, true);
    const document = (state, message) => ({documents: [{
      '@timestamp': '{{date}}', rule: rule.name, state, message,
    }]});
    const body = {
      name: rule.name, tags: ['shopsphere', rule.tag], schedule: rule.schedule,
      params: {
        searchType: rule.searchType, esqlQuery: {esql: rule.query}, timeField: '@timestamp',
        timeWindowSize: 1, timeWindowUnit: 'm', size: 1,
        threshold: [0], thresholdComparator: '>', aggType: 'count', groupBy: 'all',
        excludeHitsFromPreviousRun: false,
      },
      actions: [
        {id: index, group: 'query matched', frequency, params: document('fired', rule.message)},
        {id: index, group: 'recovered', frequency, params: document('recovered', rule.name + ' cleared.')},
        {id: log, group: 'query matched', frequency, params: {level: 'warn', message: rule.message}},
      ],
    };
    if (existing) {
      await kibana(path, 'PUT', body);
      if (!existing.enabled) await kibana(path + '/_enable', 'POST');
    } else {
      await kibana(path, 'POST', {...body, rule_type_id: rule.rule_type_id, consumer: rule.consumer});
    }
  }
}

async function replayCheck() {
  for (const rule of rules) {
    const status = await kibana('/api/alerting/rule/' + rule.id, 'GET', undefined, true);
    if (!status?.enabled) throw new Error(rule.name + ' rule is missing or disabled');
    if (rule === longRule && status.execution_status?.status === 'active') {
      throw new Error('The long transaction alert is already active');
    }
  }
  const latest = await es('/shop-metrics/_search', 'POST', {
    size: 1, sort: [{'@timestamp': 'desc'}], query: {bool: {filter: [
      {term: {kind: 'system'}}, {range: {'@timestamp': {gte: 'now-20s'}}},
    ]}},
  });
  const mysql = latest.hits.hits[0]?._source.mysql;
  if (mysql?.up !== 1) throw new Error('The collector has no recent MySQL sample');
  if (mysql.longest_trx_s >= 30) throw new Error('A long transaction is already present');
}

async function waitForAlert(state, since, thread, started = since) {
  const deadline = Date.now() + (state === 'fired' ? 75000 : 45000);
  do {
    const found = await es('/shop-alerts/_search', 'POST', {
      size: 20, sort: [{'@timestamp': 'asc'}], query: {bool: {filter: [
        {term: {rule: longRule.name}}, {term: {state}},
        {range: {'@timestamp': {gte: new Date(Number(since) * 1000).toISOString()}}},
      ]}},
    });
    const alert = found.hits.hits.map(hit => hit._source).find(doc =>
      state === 'recovered' || doc.message.includes('thread ' + thread + ','));
    if (alert) {
      console.log('+' + Math.round((Date.now() - Number(started) * 1000) / 1000) + ' s ' + state + ' | ' + alert.message);
      return;
    }
    await sleep(1000);
  } while (Date.now() < deadline);
  throw new Error('Timed out waiting for the ' + state + ' alert document');
}

const [command, ...args] = process.argv.slice(2);
try {
  switch (command) {
    case 'check': await preflight(); break;
    case 'db-sql': dbSql(); break;
    case 'elastic': await provisionElastic(); break;
    case 'kibana': await provisionKibana(); break;
    case 'replay-check': await replayCheck(); break;
    case 'wait-alert': await waitForAlert(...args); break;
    default: throw new Error('Unknown monitoring command');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
