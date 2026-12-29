import test from 'node:test';
import assert from 'node:assert/strict';
import {median, verdict, table, compare} from './stats.mjs';

const run = ms => ({name: 'Home', mode: 'cold', ms, target: 1000, requests: []});

test('median of odd and even counts, numeric order', () => {
  assert.equal(median([12, 2, 5]), 5);
  assert.equal(median([12, 2, 5, 10]), 7.5);
});

test('the slowest run across both modes decides, before rounding', () => {
  const runs = [run(50), run(100), {...run(1000.01), mode: 'warm'}];
  assert.equal(verdict(runs, 1000), 'SLOW');
  assert.match(table(runs), /SLOW/);
  assert.equal(verdict(runs, 2000), 'ok');
});

test('a failure overrides timings', () => {
  const runs = [run(1100), {...run(100), error: 'console error'}];
  assert.equal(verdict(runs, 1000), 'FAIL');
  assert.match(compare(runs, [run(10)]), /FAIL/);
  assert.equal(verdict([run(null)], 1000), 'FAIL');
});

test('table counts API calls and sums all transferred bytes for a cold visit', () => {
  const cold = {...run(70), requests: [
    {method: 'GET', path: '/api/stores', duration: 22, bytes: 512},
    {method: 'GET', path: '/bundle.js', duration: 45, bytes: 1536},
  ]};
  const warm = {...run(60), mode: 'warm', requests: [
    {method: 'GET', path: '/api/products?limit=24', duration: 31, bytes: 400},
  ]};
  assert.match(table([cold, warm]), /70\.0 \/ 70\.0\s+60\.0 \/ 60\.0\s+1\s+GET \/api\/products 31\.0\s+2\.0\s+ok/);
});

test('compare keeps missing pages on either side and separates modes', () => {
  const output = compare([run(100), run(200)], [{...run(90), mode: 'warm'}, {...run(30), name: 'Cart'}]);
  assert.match(output, /Home \(cold\).*200\.0 \/ 150\.0.*missing/);
  assert.match(output, /Home \(warm\).*missing.*90\.0/);
  assert.match(output, /Cart .*missing.*30\.0/);
});
