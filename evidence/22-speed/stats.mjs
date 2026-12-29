export function median(values) {
  if (!values.length) return null;
  const sorted = values.toSorted((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function failed(run) {
  return run.error || !Number.isFinite(run.ms);
}

export function verdict(runs, target) {
  if (!runs.length || runs.some(failed)) return 'FAIL';
  return runs.some(run => run.ms >= target) ? 'SLOW' : 'ok';
}

function times(runs, slowFirst = false) {
  if (!runs.length) return '-';
  if (runs.some(failed)) return 'FAIL';
  const values = runs.map(run => run.ms);
  const pair = [median(values), Math.max(...values)];
  if (slowFirst) pair.reverse();
  return pair.map(ms => ms.toFixed(1)).join(' / ');
}

export function table(runs) {
  const rows = [['Page', 'Target', 'Cold med / max', 'Warm med / max', 'APIs', 'Slowest API (ms)', 'Cold KB', 'Verdict']];
  for (const [name, group] of Object.entries(Object.groupBy(runs, run => run.name))) {
    const {cold = [], warm = []} = Object.groupBy(group, run => run.mode);
    const counts = group.map(run => run.requests.filter(r => r.path.startsWith('/api/')));
    const slow = counts.flat().filter(r => Number.isFinite(r.duration)).sort((a, b) => b.duration - a.duration)[0];
    const sizes = cold.map(run => run.requests.reduce((sum, r) => sum + r.bytes, 0));
    const target = group[0].target;
    rows.push([name, target, times(cold), times(warm), Math.max(...counts.map(list => list.length)),
      slow ? `${slow.method} ${slow.path.split('?')[0]} ${slow.duration.toFixed(1)}` : '-',
      cold.length ? (Math.max(...sizes) / 1024).toFixed(1) : '-', verdict(group, target)]);
  }
  const widths = rows[0].map((_, i) => Math.max(...rows.map(row => String(row[i]).length)));
  return rows.map(row => row.map((cell, i) => String(cell).padEnd(widths[i])).join('  ').trimEnd()).join('\n')
    + '\nTimes in ms. API count and cold KB are maxima per run.\n';
}

export function compare(before, after) {
  const key = run => run.name + ' (' + run.mode + ')';
  const left = Object.groupBy(before, key);
  const right = Object.groupBy(after, key);
  const lines = ['| Page | Before max / median (ms) | After max / median (ms) |', '|---|---:|---:|'];
  for (const page of new Set([...Object.keys(left), ...Object.keys(right)])) {
    const cell = runs => runs ? times(runs, true) : 'missing';
    lines.push(`| ${page} | ${cell(left[page])} | ${cell(right[page])} |`);
  }
  return lines.join('\n');
}
