// Builds the report:   node report/build.mjs
// 1. checks every number in report.html against claims.tsv, and every claim against its evidence file
// 2. draws the figures from the evidence files   3. prints the PDF with Chrome or Edge   4. refuses more than 10 pages
import {spawnSync} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import * as figures from './figures.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '..');
const pdf = join(here, 'DB102-Final-08-ShopSphere.pdf');
const html = readFileSync(join(here, 'report.html'), 'utf8');

const files = new Map();
const evidence = file => files.get(file) ?? files.set(file, readFileSync(join(root, file), 'utf8').replace(/\s+/g, ' ')).get(file);
const numbers = s => s.match(/\d[\d,]*(?:\.\d+)?/g)?.map(n => n.replace(/,/g, '')) ?? [];
const problems = [], known = new Set();
for (const line of readFileSync(join(here, 'claims.tsv'), 'utf8').split(/\r?\n/)) {
  if (!line || line.startsWith('#')) continue;
  const [shown, file, literal] = line.split('\t');
  numbers(shown).forEach(n => known.add(n));
  if (file === '-') continue;                 // not a measurement: a date, a version, a setting. The third column says what.
  if (!literal || !evidence(file).includes(literal.replace(/\s+/g, ' '))) problems.push(`not in ${file}: ${literal} (for ${shown})`);
}
const visible = html.replace(/<(style|title)[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, ' ').replace(/<a class="e">[^<]*<\/a>/g, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&\w+;/g, ' ');
for (const n of new Set(numbers(visible))) {
  if (!known.has(n) && !(Number.isInteger(+n) && +n <= 12)) problems.push(`no source given for the number ${n}`);
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}

const page = join(here, '.page.html');        // beside report.html, so relative paths to pictures and fonts work
writeFileSync(page, html.replace(/\{\{(\w+)\}\}/g, (_, name) => figures[name]()));
const browser = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(path => path && existsSync(path));
if (!browser) throw new Error('Chrome or Edge not found. Set CHROME to its path.');
const profile = mkdtempSync(join(tmpdir(), 'report-'));
rmSync(pdf, {force: true});
try {
  spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${profile}`, '--allow-file-access-from-files',
    '--no-pdf-header-footer', '--virtual-time-budget=5000', `--print-to-pdf=${pdf}`, pathToFileURL(page).href], {timeout: 90_000});
} finally {
  rmSync(page, {force: true});
  try { rmSync(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 200}); } catch { /* the browser may still hold it */ }
}
if (!existsSync(pdf)) throw new Error('The browser did not write the PDF');
const pages = (readFileSync(pdf, 'latin1').match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length;
console.log(`${pages} pages, ${known.size} numbers with a source: ${pdf}`);
if (pages < 1 || pages > 10) {
  console.error('The brief allows at most 10 pages.');
  process.exit(1);
}
