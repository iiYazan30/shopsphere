import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {open, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';

const columns = 'source_ms,source_count,replica_ms,replica_count,seconds_behind,receiver,applier'.split(',');
const labels = ['orders start', 'price change', 'writes stop'];
const states = ['ON', 'OFF', 'CONNECTING', 'NULL'];

export function countGtids(set) {
  let count = 0n;
  if (!set.trim()) return 0;
  for (const group of set.replace(/\s/g, '').split(',')) {
    const [uuid, ...intervals] = group.split(':');
    if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(uuid) || !intervals.length) {
      throw new Error('Invalid GTID set');
    }
    for (const interval of intervals) {
      if (!/^[1-9]\d*(?:-[1-9]\d*)?$/.test(interval)) throw new Error('Invalid GTID interval');
      const [first, last = first] = interval.split('-').map(BigInt);
      if (last < first) throw new Error('Invalid GTID interval');
      count += last - first + 1n;
    }
  }
  if (count > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('GTID count exceeds safe integer range');
  return Number(count);
}

function number(value, field, integer = false) {
  const result = Number(value);
  if (!/^\d+(?:\.\d+)?$/.test(value ?? '') || !Number.isFinite(result) ||
      (integer && !Number.isSafeInteger(result))) {
    throw new Error(`${field} must be a nonnegative ${integer ? 'safe integer' : 'number'}`);
  }
  return result;
}

function state(value, field) {
  if (!states.includes(value)) throw new Error(`Invalid ${field} service state`);
  return value;
}

function secondsBehind(value, field = 'Seconds_Behind_Source') {
  return value === 'NULL' ? null : number(value, field, true);
}

function sqlSample(line, replica = false) {
  const [at, hex, receiver, applier, ...extra] = line.split('\t');
  if (!/^(?:[\da-f]{2})*$/i.test(hex ?? '?') || extra.length || (!replica && receiver !== undefined)) {
    throw new Error('Unexpected MySQL GTID sample');
  }
  const values = [number(at, 'MySQL timestamp'), countGtids(Buffer.from(hex, 'hex').toString())];
  return replica ? [...values, state(receiver, 'receiver'), state(applier, 'applier')] : values;
}

export function replicaSeconds(line) {
  const fields = line.split('\t');
  // MySQL 8.4 SHOW REPLICA STATUS returns 60 columns in batch mode with -N.
  if (fields.length !== 60) throw new Error('Unexpected SHOW REPLICA STATUS columns for MySQL 8.4');
  return secondsBehind(fields[32]);
}

function mysqlClient(service, failure) {
  const child = spawn('docker', ['compose', 'exec', '-T', service, 'sh', '-c',
    'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -N --unbuffered'], {windowsHide: true});
  const lines = createInterface({input: child.stdout});
  const errors = createInterface({input: child.stderr});
  let closing = false;
  const fail = message => failure.abort(new Error(`${service}: ${message}`));
  const closed = new Promise(resolveClose => child.once('close', (code, signal) => {
    if (!closing || code !== 0) fail(`MySQL client exited (${signal ?? code})`);
    resolveClose();
  }));
  child.on('error', error => fail(`could not start MySQL client (${error.code})`));
  child.stdin.on('error', () => fail('could not write to MySQL client'));
  // MySQL can emit warnings on stderr. Never forward raw client output.
  errors.on('line', line => {
    if (/^ERROR\b/i.test(line)) fail('MySQL query or connection failed');
  });

  return {
    async query(sql) {
      failure.signal.throwIfAborted();
      const timeout = AbortSignal.timeout(10_000);
      const signal = AbortSignal.any([timeout, failure.signal]);
      const answer = once(lines, 'line', {signal});
      child.stdin.write(`${sql};\n`);
      try {
        const [line] = await answer;
        return line;
      } catch (error) {
        if (timeout.aborted) throw new Error(`${service}: no MySQL answer within 10 s`);
        failure.signal.throwIfAborted();
        throw error;
      }
    },
    async close(graceful) {
      // A client that already exited before we asked it to stop is a failed sample run.
      if (child.exitCode !== null || child.signalCode !== null) fail('MySQL client exited before shutdown');
      closing = true;
      const timeout = setTimeout(() => child.kill(), 10_000);
      try {
        if (graceful) child.stdin.end();
        else child.kill();
        await closed;
      } finally {
        clearTimeout(timeout);
      }
    },
  };
}

const select = 'SELECT UNIX_TIMESTAMP(NOW(6)) * 1000, HEX(@@GLOBAL.gtid_executed)';
const replicaSelect = `${select},
  (SELECT SERVICE_STATE FROM performance_schema.replication_connection_status WHERE CHANNEL_NAME = ''),
  (SELECT SERVICE_STATE FROM performance_schema.replication_applier_status WHERE CHANNEL_NAME = '')`;

async function sample(out, stopFile, interval) {
  if (resolve(out) === resolve(stopFile)) throw new Error('--out and --stop-file must be different files');
  const output = await open(out, 'w');
  const failure = new AbortController();
  const clients = [];
  let graceful = false;
  try {
    await output.writeFile(`${columns.join(',')}\n`);
    if (existsSync(stopFile)) return;
    const source = mysqlClient('mysql', failure);
    clients.push(source);
    const replica = mysqlClient('mysql2', failure);
    clients.push(replica);
    while (!existsSync(stopFile)) {
      const sourceRow = sqlSample(await source.query(select));
      const [at, count, receiver, applier] = sqlSample(await replica.query(replicaSelect), true);
      const seconds = replicaSeconds(await replica.query("SHOW REPLICA STATUS FOR CHANNEL ''"));
      await output.writeFile([...sourceRow, at, count, seconds ?? 'NULL', receiver, applier].join(',') + '\n');
      if (!existsSync(stopFile)) await delay(interval, undefined, {signal: failure.signal});
    }
    graceful = true;
  } catch (error) {
    failure.signal.throwIfAborted();
    throw error;
  } finally {
    await Promise.all([...clients.map(client => client.close(graceful)), output.close()]);
  }
  failure.signal.throwIfAborted();
}

export function parseSamples(csv) {
  if (!csv.trim()) throw new Error('Sample CSV is empty');
  const [header, ...rows] = csv.trim().split(/\r?\n/);
  const names = header.split(',');
  const indices = columns.map(name => {
    const index = names.indexOf(name);
    if (index < 0) throw new Error(`Missing column ${name}`);
    if (index !== names.lastIndexOf(name)) throw new Error(`Duplicate column ${name}`);
    return index;
  });
  return rows.map((line, i) => {
    const cells = line.split(',');
    const row = i + 2;
    if (cells.length !== names.length) throw new Error(`Wrong number of columns on CSV row ${row}`);
    const [sm, sc, rm, rc, sb, receiver, applier] = indices.map(index => cells[index].trim());
    return {
      sourceMs: number(sm, `source_ms on row ${row}`),
      sourceCount: number(sc, `source_count on row ${row}`, true),
      replicaMs: number(rm, `replica_ms on row ${row}`),
      replicaCount: number(rc, `replica_count on row ${row}`, true),
      secondsBehind: secondsBehind(sb, `seconds_behind on row ${row}`),
      receiver: state(receiver, `receiver on row ${row}`),
      applier: state(applier, `applier on row ${row}`),
    };
  });
}

export function parseMarks(csv) {
  if (!csv.trim()) throw new Error('Marks CSV is empty');
  const rows = csv.trim().split(/\r?\n/);
  if (rows.length !== labels.length) throw new Error('Expected three marks');
  return rows.map((line, i) => {
    const [at, label, ...extra] = line.split(',');
    if (label?.trim() !== labels[i] || extra.length) throw new Error(`Expected mark ${labels[i]}`);
    return {at: number(at.trim(), `epoch_ms for ${labels[i]}`), label: labels[i]};
  });
}

export function lagPoints(samples) {
  let latest = -1;
  let covered = -1;
  return samples.map((sample, i) => {
    const {replicaMs, replicaCount} = sample;
    const previous = samples[i - 1];
    if (previous && (sample.sourceMs <= previous.sourceMs || replicaMs <= previous.replicaMs ||
        sample.sourceCount < previous.sourceCount || replicaCount < previous.replicaCount)) {
      throw new Error(`Server timestamps must increase and counts cannot fall (sample ${i + 1})`);
    }
    while (samples[latest + 1]?.sourceMs <= replicaMs) latest++;
    while (covered < latest && samples[covered + 1].sourceCount <= replicaCount) covered++;
    if (covered < 0) throw new Error(`Unknown lag at replica_ms ${replicaMs}: no eligible source sample`);
    const source = samples[latest];
    return {...sample, comparedSourceMs: source.sourceMs,
      lagMs: covered === latest ? 0 : replicaMs - samples[covered].sourceMs,
      waiting: Math.max(0, source.sourceCount - replicaCount)};
  });
}

function peak(points, key) {
  return points.reduce((max, point) => point[key] > max[key] ? point : max);
}

function median(sorted) {
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}

const ascending = (a, b) => a - b;

export function analyze(samples, marks) {
  if (samples.length < 10) throw new Error('Need at least 10 samples');
  const [start, price, stop] = marks.map(mark => mark.at);
  if (!(start < price && price < stop)) throw new Error('Marks must have increasing timestamps');
  const origin = samples[0].replicaMs;
  if (origin >= start) throw new Error('No replica sample before orders start');
  const points = lagPoints(samples);
  const recovered = points.find(point => point.comparedSourceMs >= stop && point.waiting === 0);
  if (!recovered) throw new Error('Replica never caught up after writes stop');
  const load = points.filter(point => point.replicaMs >= start && point.replicaMs < stop)
    .map(point => point.lagMs).sort(ascending);
  if (!load.length) throw new Error('No replica samples during the write load');
  const steps = points.slice(1).map((point, i) => point.replicaMs - points[i].replicaMs).sort(ascending);
  const mysqlPeak = points.reduce((max, {secondsBehind}) =>
    secondsBehind !== null && (max === null || secondsBehind > max) ? secondsBehind : max, null);
  return {origin, points, marks, intervalMedian: median(steps), intervalMax: steps.at(-1),
    lagPeak: peak(points, 'lagMs'), waitingPeak: peak(points, 'waiting'), mysqlPeak,
    loadMedian: median(load), loadP95: load[Math.ceil(0.95 * load.length) - 1],
    recoveryMs: recovered.replicaMs - stop,
    unhealthy: points.filter(point => point.receiver !== 'ON' || point.applier !== 'ON')};
}

const format = value => String(Number(value.toFixed(3)));
const seconds = ms => format(ms / 1000);

export function summary(result) {
  const {origin, points, intervalMedian, intervalMax, lagPeak, waitingPeak, mysqlPeak,
    loadMedian, loadP95, recoveryMs, unhealthy} = result;
  return [
    `Samples: ${points.length}`,
    `Replica sampling interval: median ${format(intervalMedian)} ms, highest ${format(intervalMax)} ms`,
    `Peak lag: ${seconds(lagPeak.lagMs)} s at +${seconds(lagPeak.replicaMs - origin)} s (replica_ms ${lagPeak.replicaMs})`,
    `Lag during load: median ${seconds(loadMedian)} s, p95 ${seconds(loadP95)} s`,
    `Most transactions waiting: ${waitingPeak.waiting} at +${seconds(waitingPeak.replicaMs - origin)} s`,
    `Recovery after writes stop: ${seconds(recoveryMs)} s`,
    `Peak Seconds_Behind_Source: ${mysqlPeak === null ? 'NULL' : `${mysqlPeak} s`}`,
    ...unhealthy.map(point => `Threads at +${seconds(point.replicaMs - origin)} s (replica_ms ${point.replicaMs}): receiver ${point.receiver}, applier ${point.applier}`),
    ...(unhealthy.length ? [] : ['Threads: receiver and applier ON in every sample']),
  ].join('\n');
}

const xml = value => String(value).replace(/[&<>"']/g, char =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'}[char]));

export function renderSvg({origin, points, marks, lagPeak, waitingPeak, recoveryMs}) {
  const left = 100;
  const right = 920;
  const duration = points.at(-1).replicaMs - origin;
  const x = at => left + (at - origin) / duration * (right - left);
  const text = (content, px, py, attributes = '') =>
    `<text x="${format(px)}" y="${format(py)}" ${attributes}>${xml(content)}</text>`;
  const line = (x1, y1, x2, y2) => `<line x1="${format(x1)}" y1="${y1}" x2="${format(x2)}" y2="${y2}"/>`;
  const ticks = [0, 1, 2, 3, 4, 5];
  // Round seconds on the time axis: a line every 1, 2, 5, 10, 20 ... s, at most ten of them.
  const every = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(n => duration / 1000 / n <= 10) ?? 5000;
  const times = Array.from({length: Math.floor(duration / 1000 / every) + 1}, (_, i) => i * every);
  const grid = times.map(t => x(origin + t * 1000));

  function panel(title, key, peakPoint, units, top, bottom, integer = false) {
    const value = point => point[key] / units;
    const rough = value(peakPoint) / 4 || 0.25;
    const scale = 10 ** Math.floor(Math.log10(rough));
    const step = Math.max(integer ? 1 : 0.001, Math.ceil(rough / scale) * scale);
    const y = v => bottom - (bottom - top) * v / (step * 4.5);
    const path = points.map(point => `${format(x(point.replicaMs))},${format(y(value(point)))}`).join(' ');
    const px = x(peakPoint.replicaMs);
    const py = y(value(peakPoint));
    const peakLabel = `Peak ${integer ? peakPoint[key] : `${(peakPoint[key] / 1000).toFixed(1)} s`}`;
    const rightAligned = px > 700;
    return `${text(title, left, top - 14, 'class="panel"')}
<g class="grid">${grid.map(gx => line(gx, top, gx, bottom)).join('')}
${ticks.slice(0, 5).map(i => line(left, format(y(i * step)), right, format(y(i * step)))).join('')}</g>
${ticks.slice(0, 5).map(i => text(format(i * step), left - 12, y(i * step) + 5, 'text-anchor="end"')).join('')}
<polygon points="${left},${bottom} ${path} ${right},${bottom}" fill="#257de0" fill-opacity=".09"/>
<g class="marks">${marks.map(mark => line(x(mark.at), top, x(mark.at), bottom)).join('')}</g>
<polyline points="${path}" fill="none" stroke="#257de0" stroke-width="2" stroke-linejoin="round"/>
<circle cx="${format(px)}" cy="${format(py)}" r="4" fill="#257de0"/>
${text(peakLabel, px + (rightAligned ? -10 : 10), py - 8,
    `class="peak" text-anchor="${rightAligned ? 'end' : 'start'}"`)}
`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="670" viewBox="0 0 960 670" role="img" aria-labelledby="title subtitle">
<style>
text{font-family:system-ui,sans-serif;font-size:16px;fill:#666666}
#title{font-size:30px;font-weight:700;fill:#191919}
.panel,.peak{font-size:18px;font-weight:650;fill:#191919}
.peak{paint-order:stroke;stroke:#ffffff;stroke-width:5px;stroke-linejoin:round}
.grid{stroke:#e7e7e7;stroke-width:1px}
.marks{stroke:#858581;stroke-width:1px}
</style>
<rect width="960" height="670" fill="#ffffff"/>
${text(`The replica fell up to ${(lagPeak.lagMs / 1000).toFixed(1)} s behind`, 40, 46, 'id="title"')}
${text(`4 customers ordering without a pause, and one price change of 100,000 products; caught up ${(recoveryMs / 1000).toFixed(1)} s after the last write`, 40, 73, 'id="subtitle"')}
${marks.map((mark, i) => {
    const px = x(mark.at);
    const y = 103 + i * 22;
    const align = px > 770 ? 'end' : 'start';
    return `<g class="marks">${line(px, y - 12, px, y + 2)}</g>` +
      text(mark.label, px + (align === 'end' ? -6 : 6), y, `text-anchor="${align}"`);
  }).join('\n')}
${panel('Lag (seconds)', 'lagMs', lagPeak, 1000, 188, 356)}
${panel('Transactions waiting', 'waiting', waitingPeak, 1, 411, 579, true)}
${grid.map((px, i) => text(times[i], px, 603, 'text-anchor="middle"')).join('')}
${text('Seconds since the first sample', (left + right) / 2, 626, 'text-anchor="middle"')}
${text('Lag is how old the data on the replica can be. It can read high by up to one sampling interval.', 40, 653)}
</svg>\n`;
}

async function run() {
  const [command, ...args] = process.argv.slice(2);
  if (command !== 'sample' && command !== 'chart') throw new Error('Expected command sample or chart');
  const required = command === 'sample' ? ['out', 'stop-file'] : ['in', 'marks', 'out'];
  const options = Object.fromEntries(required.map(key => [key, {type: 'string'}]));
  if (command === 'sample') options.interval = {type: 'string', default: '200'};
  const {values} = parseArgs({args, options});
  for (const key of required) {
    if (!values[key]) throw new Error(`--${key} is required`);
  }
  if (command === 'sample') {
    const interval = number(values.interval, '--interval', true);
    if (interval < 1 || interval > 2_147_483_647) throw new Error('--interval is outside the supported timer range');
    await sample(values.out, values['stop-file'], interval);
  } else {
    const [samples, marks] = await Promise.all([readFile(values.in, 'utf8'), readFile(values.marks, 'utf8')]);
    const result = analyze(parseSamples(samples), parseMarks(marks));
    await writeFile(values.out, renderSvg(result));
    console.log(summary(result));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
