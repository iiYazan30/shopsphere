// Draws the report's figures from the files in evidence/ and docs/. Nothing here is typed in by hand
// except positions: the numbers and columns are read from the files every time.
import {readFileSync} from 'node:fs';
import {analyze, parseMarks, parseSamples} from '../replication/lag.mjs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r/g, '');
const ink = '#18131a', muted = '#625b62', line = '#d5d0d4', indigo = '#2f45a0', madder = '#b5122b', soft = '#a39ca2';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (x, y, s, {size = 10, fill = ink, anchor = 'start', weight = 400} = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="${weight}">${esc(s)}</text>`;
const svg = (w, h, label, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">${body}</svg>`;

/** Average milliseconds per query, from the table the course's workload program prints. */
function averages(path) {
  const rows = [...read(path).matchAll(/^(\w+)\s+(\d+)\s+(\d+)\s+(\d+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)$/gm)];
  return Object.fromEntries(rows.map(r => [r[1], {timeouts: Number(r[3]), ms: Number(r[5])}]));
}

/** The ten slowest queries, same workload before and after the indexes, on a log scale. */
export function slowest() {
  const before = averages('evidence/03-before/workload.txt');
  const after = averages('evidence/06-indexes/workload/workload.txt');
  const names = ['events_for_session', 'order_by_number', 'events_by_type_store', 'product_view_funnel', 'recent_orders_store',
    'refunds_report', 'abandoned_checkouts', 'store_orders_by_status', 'store_dashboard_kpis', 'top_products_store'];
  const w = 665, left = 160, right = 610, top = 34, step = 18, bottom = top + names.length * step;
  const x = ms => left + (Math.log10(ms) - Math.log10(0.5)) / (Math.log10(20000) - Math.log10(0.5)) * (right - left);
  const show = ms => ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms.toFixed(ms < 10 ? 1 : 0)} ms`;
  let out = `<circle cx="${left + 4}" cy="9" r="4" fill="${indigo}"/>` + text(left + 13, 12.5, 'after the indexes', {size: 9.5}) +
    `<circle cx="${left + 114}" cy="9" r="3.6" fill="#fff" stroke="${muted}" stroke-width="1.6"/>` +
    text(left + 123, 12.5, 'before (≥: stopped at the 20 s limit, so the real time is longer)', {size: 9.5});
  for (const [ms, label] of [[1, '1 ms'], [10, '10 ms'], [100, '100 ms'], [1000, '1 s'], [10000, '10 s']]) {
    out += `<line x1="${x(ms)}" x2="${x(ms)}" y1="${top - 6}" y2="${bottom - 4}" stroke="${line}" stroke-width=".7"/>` +
      text(x(ms), bottom + 8, label, {size: 9, fill: muted, anchor: 'middle'});
  }
  names.forEach((name, i) => {
    const y = top + i * step + 5, a = after[name].ms, b = before[name].ms;
    out += text(left - 34, y + 3.5, `${i + 1}  ${name}`, {size: 9.5, anchor: 'end'}) +
      `<line x1="${x(a)}" x2="${x(b)}" y1="${y}" y2="${y}" stroke="${soft}" stroke-width="1.4"/>` +
      `<circle cx="${x(b)}" cy="${y}" r="3.6" fill="#fff" stroke="${muted}" stroke-width="1.6"/>` +
      `<circle cx="${x(a)}" cy="${y}" r="4.2" fill="${indigo}"/>` +
      text(x(a) - 8, y + 3.4, show(a), {size: 9, anchor: 'end', weight: 600}) +
      text(x(b) + 8, y + 3.4, (before[name].timeouts ? '≥ ' : '') + show(b), {size: 9, fill: muted});
  });
  return svg(w, bottom + 13, 'Average time of the ten slowest queries before and after the indexes', out);
}

/** Replica lag over time, computed from the samples with the same code that made evidence/20-replication/lag.txt. */
export function lag() {
  const result = analyze(parseSamples(read('evidence/20-replication/lag.csv')), parseMarks(read('evidence/20-replication/marks.csv')));
  const {origin, points, marks, lagPeak} = result;
  const w = 665, h = 153, left = 34, right = 655, top = 26, bottom = 136;
  const end = Math.ceil((points.at(-1).replicaMs - origin) / 1000);
  const x = s => left + s / end * (right - left), y = s => bottom - s / 14 * (bottom - top);
  let out = '';
  for (const s of [0, 4, 8, 12]) {
    out += `<line x1="${left}" x2="${right}" y1="${y(s)}" y2="${y(s)}" stroke="${line}" stroke-width=".7"/>` +
      text(left - 5, y(s) + 3.3, `${s} s`, {size: 9, fill: muted, anchor: 'end'});
  }
  for (let s = 0; s <= end; s += 10) out += text(x(s), bottom + 13, s, {size: 9, fill: muted, anchor: 'middle'});
  for (const mark of marks) {
    const at = x((mark.at - origin) / 1000);
    out += `<line x1="${at}" x2="${at}" y1="12" y2="${bottom}" stroke="${muted}" stroke-width=".8" stroke-dasharray="2 2"/>` +
      text(at + 4, 13, mark.label === 'price change' ? '100,000 prices in one transaction' : mark.label, {size: 9, fill: muted});
  }
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x((p.replicaMs - origin) / 1000).toFixed(1)} ${y(p.lagMs / 1000).toFixed(1)}`).join('');
  const px = x((lagPeak.replicaMs - origin) / 1000), py = y(lagPeak.lagMs / 1000);
  out += `<path d="${path}" fill="none" stroke="${indigo}" stroke-width="1.8" stroke-linejoin="round"/>` +
    `<circle cx="${px}" cy="${py}" r="3.5" fill="${indigo}" stroke="#fff" stroke-width="1.5"/>` +
    text(px + 7, py + 1, `peak ${(lagPeak.lagMs / 1000).toFixed(1)} s`, {size: 9.5, weight: 600});
  return svg(w, h, 'Replica lag in seconds over time', out);
}

/** The parts of the system and what flows between them. */
export function architecture() {
  const box = (x, y, w, h, title, sub, strong) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${strong ? ink : '#fff'}" stroke="${ink}" stroke-width="1"/>` +
    text(x + w / 2, y + h / 2 - 2, title, {size: 10.5, weight: 600, anchor: 'middle', fill: strong ? '#fff' : ink}) +
    text(x + w / 2, y + h / 2 + 11, sub, {size: 8.8, anchor: 'middle', fill: strong ? '#e6e1e5' : muted});
  const arrow = (d, label, lx, ly, anchor = 'middle') =>
    `<path d="${d}" fill="none" stroke="${muted}" stroke-width="1.1" marker-end="url(#head)"/>` +
    (label ? text(lx, ly, label, {size: 8.8, fill: muted, anchor}) : '');
  return svg(665, 172, 'System architecture',
    `<defs><marker id="head" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8z" fill="${muted}"/></marker></defs>` +
    box(1, 62, 92, 42, 'Browser', 'React pages') +
    box(160, 62, 112, 42, 'Backend', 'Spring Boot, plain SQL') +
    box(350, 62, 122, 42, 'MySQL 8.4', 'the source of truth', true) +
    box(350, 1, 122, 38, 'Redis', 'carts and sessions') +
    box(350, 128, 122, 42, 'Elasticsearch', 'search index, metrics') +
    box(556, 1, 108, 38, 'Backups', 'full, daily, binary log') +
    box(556, 62, 108, 42, 'Second MySQL', 'replica or restore') +
    box(556, 128, 108, 42, 'Kibana', 'board and 3 alerts') +
    arrow('M93 83H158', 'JSON', 126, 78) + arrow('M272 83H348', 'transactions', 310, 78) +
    arrow('M216 62V20H348', 'cart, session', 284, 15) +
    arrow('M216 104V149H348', 'search, changed products', 284, 163) +
    arrow('M472 83H554', 'GTID stream', 513, 78) + arrow('M444 62V50H514V20H554', '', 0, 0) +
    arrow('M610 39V60', 'restore', 616, 53, 'start') + arrow('M472 149H554', 'metrics', 513, 144));
}

/** The ERD: columns come from docs/erd.md, and search_changes from its migration because that file does not have it. */
export function erd() {
  const source = read('docs/erd.md');
  const tables = {};
  for (const [, name, body] of source.matchAll(/^  (\w+) \{\n([\s\S]*?)\n  \}/gm)) {
    tables[name] = body.split('\n').map(row => {
      const [, type, column, key = '', optional] = row.match(/^\s+(\w+) (\w+)(?: (PK|FK|UK))?( "optional")?$/);
      return {type, column, key, optional: !!optional};
    });
  }
  if (!tables.search_changes) {
    const ddl = read('db/migration/V22__search_changes.sql').match(/CREATE TABLE search_changes \(([\s\S]*?)\n\)/)[1];
    tables.search_changes = [...ddl.matchAll(/^  ([a-z_]+)\s+([A-Z]+).*?(NOT NULL|NULL)/gm)]
      .map(([, column, type, nullable]) => ({type: type.toLowerCase(), column, key: column === 'id' ? 'PK' : '', optional: nullable === 'NULL'}));
  }
  const enforced = [...source.matchAll(/^  (\w+) (\|\||\|o)--o\{ (\w+) : "(\w+)"/gm)]
    .map(([, parent, one, child, column]) => ({parent, child, column, optional: one === '|o'}));
  const loose = {tenant_id: 'tenants', store_id: 'stores', customer_id: 'customers', product_id: 'products', order_id: 'orders', actor_user_id: 'users'};

  const w = 136, gap = 35, row = 12.4, head = 16, x0 = 14;
  const columns = [['tenants', 'users', 'audit_log'], ['stores', 'customers', 'checkout_requests', 'search_changes'], ['products', 'orders'], ['order_items', 'payments', 'events']];
  const gaps = [26, 17, 40, 20];
  const place = {};
  let height = 0;
  columns.forEach((names, c) => {
    let y = 1;
    for (const name of names) {
      place[name] = {x: x0 + c * (w + gap), y};
      y += head + tables[name].length * row + 4 + gaps[c];
    }
    height = Math.max(height, y - gaps[c]);
  });
  if (Object.keys(tables).some(name => !place[name])) throw new Error('A table has no place in the ERD');
  const rowY = (name, column) => place[name].y + head + 2 + (tables[name].findIndex(c => c.column === column) + .5) * row;

  let out = '';
  // Every parent has one vertical lane per gutter; its children branch off that lane.
  const lanes = {
    'tenants>stores': [1, 'R', 'L', 11], 'tenants>users': [0, 'L', 'L', -11.5], 'users>customers': [1, 'R', 'L', 17], 'users>checkout_requests': [1, 'R', 'L', 17],
    'stores>customers': [2, 'R', 'R', 13], 'stores>products': [2, 'R', 'L', 13], 'stores>orders': [2, 'R', 'L', 13],
    'customers>orders': [2, 'R', 'L', 19], 'orders>checkout_requests': [2, 'L', 'R', 25],
    'products>order_items': [3, 'R', 'L', 13], 'orders>order_items': [3, 'R', 'L', 20], 'orders>payments': [3, 'R', 'L', 20],
  };
  for (const {parent, child, column, optional} of enforced) {
    const lane = lanes[`${parent}>${child}`];
    if (!lane) throw new Error(`No route for ${parent} > ${child}`);
    const [gutter, from, to, offset] = lane;
    const px = place[parent].x + (from === 'R' ? w : 0), cx = place[child].x + (to === 'R' ? w : 0);
    const lx = gutter ? x0 + gutter * (w + gap) - gap + offset : x0 + offset;
    const py = rowY(parent, 'id'), cy = rowY(child, column), out1 = from === 'R' ? 1 : -1, out2 = to === 'R' ? 1 : -1;
    out += `<path d="M${px} ${py}H${lx}V${cy}H${cx}M${cx + out2 * 6} ${cy}L${cx} ${cy - 3.6}M${cx + out2 * 6} ${cy}L${cx} ${cy + 3.6}" fill="none" stroke="${madder}" stroke-width="1"/>`;
    out += optional
      ? `<circle cx="${cx + out2 * 8.4}" cy="${cy}" r="2" fill="#fff" stroke="${madder}" stroke-width="1"/>` : '';
    out += `<path d="M${px + out1 * 3.5} ${py - 3.2}v6.4" stroke="${madder}" stroke-width="1"/>`;
  }
  for (const [name, cols] of Object.entries(tables)) {
    const {x, y} = place[name], h = head + cols.length * row + 4;
    out += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="${ink}" stroke-width=".9"/>` +
      `<rect x="${x}" y="${y}" width="${w}" height="${head}" fill="${ink}"/>` + text(x + 5, y + 11.6, name, {size: 10, fill: '#fff', weight: 600});
    cols.forEach((c, i) => {
      const ty = y + head + 2 + i * row + 9;
      const isEnforced = enforced.some(e => e.child === name && e.column === c.column);
      const target = !isEnforced && name !== loose[c.column] ? loose[c.column] : undefined;
      const key = c.key || (isEnforced ? 'FK' : '');
      out += text(x + 5, ty, key, {size: 7.4, fill: madder, weight: 600}) +
        text(x + 19, ty, c.column + (c.optional ? ' ?' : ''), {size: 8.8, weight: c.key === 'PK' ? 600 : 400}) +
        text(x + w - 5, ty, target ? `→ ${target}` : c.type, {size: target ? 7.7 : 8.2, fill: target ? indigo : muted, anchor: 'end'});
    });
  }
  return svg(665, Math.ceil(height + 1), 'Entity relationship diagram of the 12 tables', out);
}
