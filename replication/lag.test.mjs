import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {analyze, countGtids, lagPoints, parseMarks, parseSamples, renderSvg, replicaSeconds, summary} from './lag.mjs';

const uuid = '5ac63c5e-02ff-11f2-8625-3a153a48c44b';
const header = 'source_ms,source_count,replica_ms,replica_count,seconds_behind,receiver,applier';
const sample = (sourceMs, sourceCount, replicaCount, more = {}) =>
  ({sourceMs, sourceCount, replicaMs: sourceMs + 10, replicaCount, secondsBehind: 0, receiver: 'ON', applier: 'ON', ...more});
const marks = [{at: 1150, label: 'orders start'}, {at: 1350, label: 'price change'}, {at: 1950, label: 'writes stop'}];
// Every 100 ms. The replica stays at 20 from 1400 on, while the first server goes to 24, and has everything at 2110.
const run = () => [[10, 10], [10, 10], [12, 12], [15, 15], [20, 20], [21, 20], [22, 20], [23, 20], [24, 20], [24, 20], [24, 20], [24, 24], [24, 24]]
  .map(([source, replica], i) => sample(1000 + i * 100, source, replica));
const csv = rows => [header, ...rows.map(r =>
  [r.sourceMs, r.sourceCount, r.replicaMs, r.replicaCount, r.secondsBehind ?? 'NULL', r.receiver, r.applier].join(','))].join('\n');

test('counts transactions, with gaps, line breaks and nothing', () => {
  assert.equal(countGtids(`${uuid}:1-90:92-95`), 94);
  assert.equal(countGtids(`${uuid}:7`), 1);
  assert.equal(countGtids(`${uuid}:1-3,\n${uuid.replace('5', '6')}:1-2`), 5);
  assert.equal(countGtids(''), 0);
  assert.throws(() => countGtids('hello'));
  assert.throws(() => countGtids(`${uuid}:9-3`));
});

test('lag is 0 when the replica has everything, and grows through one long transaction', () => {
  const points = lagPoints(run());
  assert.deepEqual(points.map(p => p.lagMs), [0, 0, 0, 0, 0, 110, 210, 310, 410, 510, 610, 0, 0]);
  assert.deepEqual(points.map(p => p.waiting), [0, 0, 0, 0, 0, 1, 2, 3, 4, 4, 4, 0, 0]);
});

test('a replica older than every sample is unknown, not 0', () => {
  assert.throws(() => lagPoints([sample(1000, 10, 9), sample(1100, 10, 9)]), /Unknown lag/);
});

test('peak, recovery and thread problems', () => {
  const rows = run();
  rows[6].applier = 'OFF';
  const result = analyze(rows, marks);
  assert.equal(result.lagPeak.lagMs, 610);
  assert.equal(result.waitingPeak.waiting, 4);
  assert.equal(result.recoveryMs, 2110 - 1950);
  assert.equal(result.unhealthy.length, 1);
  assert.match(summary(result), /applier OFF/);
});

test('a source sample from before the end cannot prove recovery', () => {
  const rows = run().slice(0, 11).map(r => ({...r, replicaCount: r.sourceCount}));
  const late = [marks[0], marks[1], {at: 2005, label: 'writes stop'}];
  assert.throws(() => analyze(rows, late), /never caught up/);
});

test('refusals', () => {
  assert.throws(() => parseSamples(''), /empty/);
  assert.throws(() => parseSamples('source_ms,source_count\n1,2'), /Missing column/);
  assert.throws(() => parseSamples(csv(run()).replace('1100', 'soon')), /source_ms on row 3/);
  assert.throws(() => parseSamples(csv(run()).replace('1100', '')), /source_ms on row 3/);
  assert.throws(() => analyze(run().slice(0, 9), marks), /at least 10/);
  assert.throws(() => analyze(run(), [{at: 900, label: 'orders start'}, marks[1], marks[2]]), /before orders start/);
  assert.throws(() => analyze(run().map((r, i) => i > 4 ? {...r, replicaCount: 20} : r), marks), /never caught up/);
  assert.throws(() => parseMarks(''), /empty/);
  assert.throws(() => parseMarks('1,orders start\n2,writes stop\n3,price change'), /Expected mark/);
  assert.throws(() => replicaSeconds('one\ttwo'), /Unexpected/);
});

test('the command writes an SVG, and writes nothing when it refuses', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lag-'));
  const chart = () => execFileSync(process.execPath, [join(import.meta.dirname, 'lag.mjs'), 'chart',
    '--in', join(dir, 'lag.csv'), '--marks', join(dir, 'marks.csv'), '--out', join(dir, 'lag.svg')], {encoding: 'utf8', stdio: 'pipe'});
  try {
    writeFileSync(join(dir, 'marks.csv'), marks.map(m => `${m.at},${m.label}`).join('\n') + '\n');
    writeFileSync(join(dir, 'lag.csv'), header + '\n');
    assert.throws(chart);
    assert.equal(existsSync(join(dir, 'lag.svg')), false);
    writeFileSync(join(dir, 'lag.csv'), csv(run()) + '\n');
    assert.match(chart(), /Peak lag: 0.61 s/);
    assert.equal(existsSync(join(dir, 'lag.svg')), true);
  } finally {
    rmSync(dir, {recursive: true});
  }
  const svg = renderSvg(analyze(run(), marks));
  assert.match(svg, /^<svg /);
  assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
});
