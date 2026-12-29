import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';

const metrics = 'shop-metrics';
const alerts = 'shop-alerts';
const dashboard = 'shopsphere-health';
const objects = [metrics, alerts].map(id => ({
  type: 'index-pattern', id, attributes: {title: id, name: id, timeFieldName: '@timestamp'}, references: [],
}));
// The format each object is written in. Without it Kibana runs its oldest upgrades on them and fails.
const versions = {'index-pattern': '8.0.0', visualization: '8.5.0', lens: '8.9.0', search: '8.0.0', dashboard: '8.9.0'};
const panels = [];
const references = [];
let y = 0;

function place(type, id, x, width, height) {
  const name = 'panel-' + id;
  references.push({type, id, name});
  panels.push({
    type, panelIndex: id, panelRefName: name, embeddableConfig: {hidePanelTitles: false},
    gridData: {x, y, w: width, h: height, i: id},
  });
}

function heading(title) {
  const id = dashboard + '-' + title.toLowerCase().replaceAll(' ', '-');
  objects.push({type: 'visualization', id, references: [], attributes: {
    title, description: '', uiStateJSON: '{}',
    visState: JSON.stringify({title, type: 'markdown', aggs: [], params: {markdown: '**' + title + '**', fontSize: 14}}),
    kibanaSavedObjectMeta: {searchSourceJSON: '{"query":{"query":"","language":"kuery"},"filter":[]}'},
  }});
  place('visualization', id, 0, 48, 3);
  panels.at(-1).embeddableConfig.hidePanelTitles = true;
  y += 3;
}

function column(operationType, label, sourceField, options = {}) {
  return {operationType, label, customLabel: true, sourceField, dataType: 'number', isBucketed: false, scale: 'ratio', ...options};
}

const date = column('date_histogram', 'Time', '@timestamp', {
  dataType: 'date', isBucketed: true, scale: 'interval', params: {interval: '10s', includeEmptyRows: true},
});
const metric = (field, label, operation = 'average', decimals) => column(operation, label, field,
  decimals === undefined ? {} : {params: {format: {id: 'number', params: {decimals}}}});
const top = (field, label, dataType, params) => column('terms', label, field,
  {dataType, isBucketed: true, scale: 'ordinal', params: {otherBucket: false, missingBucket: false, ...params}});

function lens(panel, x, width) {
  const {id, title, index = metrics, filter = 'kind: system', columns, table, line} = panel;
  const layerId = id + '-data';
  const layerReferences = [];
  const layers = {};

  function layer(key, fields) {
    layers[key] = {columns: fields, columnOrder: Object.keys(fields), incompleteColumns: {}};
    layerReferences.push({type: 'index-pattern', id: index, name: 'indexpattern-datasource-layer-' + key});
  }

  layer(layerId, columns);
  const chart = {
    legend: {isVisible: Object.keys(columns).length > 2, position: 'bottom'},
    axisTitlesVisibilitySettings: {x: false, yLeft: false, yRight: false},
    valueLabels: 'hide', preferredSeriesType: 'line', fittingFunction: 'None',
    layers: [{
      layerId, layerType: 'data', seriesType: 'line', xAccessor: 'time',
      accessors: Object.keys(columns).filter(key => key !== 'time'), position: 'top',
    }],
  };
  // Kibana draws nothing when every value is 0. An invisible line at 1 gives those charts a scale, so zero is visible.
  const limit = line ?? 1;
  if (!table) {
    const ref = id + '-target';
    layer(ref, {limit: column('static_value', 'Limit', undefined, {params: {value: String(limit)}})});
    chart.layers.push({
      layerId: ref, layerType: 'referenceLine', accessors: ['limit'],
      yConfig: [{forAccessor: 'limit', axisMode: 'left', color: line ? '#BD271E' : '#00000000', lineStyle: 'dashed',
        lineWidth: 2, fill: 'none', icon: 'empty', textVisibility: false}],
    });
  }
  objects.push({
    type: 'lens', id, references: layerReferences,
    attributes: {
      title, description: '', visualizationType: table ? 'lnsDatatable' : 'lnsXY',
      state: {
        query: {query: filter, language: 'kuery'}, filters: [], internalReferences: [],
        datasourceStates: {formBased: {layers}},
        visualization: table ? {
          layerId, layerType: 'data',
          columns: Object.keys(columns).map(columnId => ({columnId, isTransposed: false, ...(columnId === 'endpoint' ? {width: 225} : {width: 80})})),
          sorting: {columnId: table, direction: 'desc'},
        } : chart,
      },
    },
  });
  place('lens', id, x, width, 12);
}

const chart = (id, title, fields, line) => ({id, title, columns: {time: date, ...fields}, line});
const single = (id, title, field, operation, line) =>
  chart(id, title, {value: metric(field, title, operation)}, line);
const slowEndpoints = {
  id: 'shop-slow-endpoints', title: 'Slowest endpoints by sampled p95 (ms)',
  filter: 'kind: endpoint', table: 'latency',
  columns: {
    endpoint: top('endpoint', 'Endpoint', 'string', {
      size: 10, orderBy: {type: 'column', columnId: 'latency'}, orderDirection: 'desc',
    }),
    latency: metric('http.p95_ms', 'Peak p95 (ms)', 'max', 0),
    requests: metric('http.requests', 'Requests', 'sum', 0),
    errors: metric('http.errors_5xx', '5xx', 'sum', 0),
  },
};
// A list of the alert documents themselves, newest first.
const alertList = 'shop-alert-log';
const alertIndex = 'kibanaSavedObjectMeta.searchSourceJSON.index';
objects.push({type: 'search', id: alertList, references: [{type: 'index-pattern', id: alerts, name: alertIndex}], attributes: {
  title: 'Alerts, newest first', description: '', columns: ['rule', 'state', 'message'], sort: [['@timestamp', 'desc']],
  rowHeight: 1, grid: {columns: {rule: {width: 200}, state: {width: 120}}}, hideChart: true,
  kibanaSavedObjectMeta: {searchSourceJSON: JSON.stringify({
    query: {query: '', language: 'kuery'}, filter: [], indexRefName: alertIndex,
  })},
}});

function row(...charts) {
  const width = 48 / charts.length;
  charts.forEach((panel, i) => lens(panel, i * width, width));
  y += 12;
}

heading('Alerts');
place('search', alertList, 0, 48, 10);
y += 10;

heading('Traffic');
row(
  single('shop-http-rps', 'HTTP requests/s', 'http.rps'),
  single('shop-mysql-qps', 'MySQL statements/s', 'mysql.qps'),
  single('shop-mysql-commits', 'MySQL commits/s', 'mysql.commits_per_s'),
  chart('shop-sources-up', 'Source availability (0 down, 1 up)', {
    backend: metric('http.up', 'Backend', 'min'),
    mysql: metric('mysql.up', 'MySQL', 'min'),
  }),
);

heading('Latency');
row(
  single('shop-http-p95', 'HTTP peak sampled p95 (ms), alert above 1,000', 'http.p95_ms', 'max', 1000),
  single('shop-mysql-p95', 'MySQL statement peak sampled p95 (ms)', 'mysql.p95_ms', 'max'),
  slowEndpoints,
);

heading('Errors');
row(
  single('shop-http-error-rate', 'HTTP 5xx peak sample (%), alert above 1', 'http.error_pct', 'max', 1),
  chart('shop-http-errors', 'HTTP error responses (peak per 5 s)', {
    server: metric('http.errors_5xx', '5xx', 'max'),
    client: metric('http.errors_4xx', '4xx', 'max'),
  }),
  single('shop-mysql-errors', 'MySQL errors (peak per 5 s)', 'mysql.errors', 'max'),
);

heading('Saturation');
row(
  single('shop-oldest-transaction', 'Oldest transaction (s), alert from 30', 'mysql.longest_trx_s', 'max', 30),
  single('shop-history-length', 'InnoDB history list (entries)', 'mysql.history_list_length', 'max'),
  single('shop-mysql-threads', 'MySQL threads running (count)', 'mysql.threads_running', 'max'),
);
row(
  chart('shop-connection-pool', 'HikariCP connections (count)', {
    active: metric('pool.active', 'Active', 'max'),
    pending: metric('pool.pending', 'Pending', 'max'),
  }),
  single('shop-buffer-pool', 'InnoDB buffer pool hit rate (%)', 'mysql.buffer_pool_hit_pct'),
  single('shop-row-locks', 'InnoDB row lock wait (ms, peak per 5 s)', 'mysql.row_lock_ms', 'max'),
);

heading('Cost of monitoring');
row(
  single('shop-collector-db-time', 'Collector MySQL time (ms per 5 s)', 'collector.db_ms', 'average'),
  single('shop-collector-statements', 'Collector MySQL statements (per 5 s)', 'collector.statements', 'average'),
);

objects.push({
  type: 'dashboard', id: dashboard, references,
  attributes: {
    title: 'ShopSphere health', description: 'Traffic, latency, errors, saturation and alerts.',
    timeRestore: true, timeFrom: 'now-15m', timeTo: 'now', refreshInterval: {pause: false, value: 10000},
    panelsJSON: JSON.stringify(panels), optionsJSON: '{"useMargins":true,"syncColors":false}',
    kibanaSavedObjectMeta: {searchSourceJSON: '{"query":{"query":"","language":"kuery"},"filter":[]}'},
  },
});

const keys = new Set(objects.map(obj => obj.type + ':' + obj.id));
assert.equal(keys.size, objects.length);
for (const obj of objects) {
  for (const {type, id} of obj.references) assert.ok(keys.has(type + ':' + id), 'Missing object ' + id);
}
await writeFile(new URL('./dashboard.ndjson', import.meta.url), objects.map(obj =>
  JSON.stringify({...obj, coreMigrationVersion: '8.8.0', typeMigrationVersion: versions[obj.type]})).join('\n') + '\n');
