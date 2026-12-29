import {parseArgs} from 'node:util';

async function run() {
  const {values} = parseArgs({options: {
    seconds: {type: 'string', default: '60'},
    workers: {type: 'string', default: '4'},
  }});
  const seconds = Number(values.seconds);
  const workers = Number(values.workers);
  if (!Number.isSafeInteger(seconds) || seconds < 1 || !Number.isSafeInteger(workers) || workers < 1) {
    throw new Error('--seconds and --workers must be positive integers');
  }
  const base = process.env.SHOP_URL ?? 'http://127.0.0.1:8081';
  async function get(path) {
    const response = await fetch(base + path, {signal: AbortSignal.timeout(5000)});
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(path + ' returned HTTP ' + response.status);
    }
    return response.text();
  }

  const stores = JSON.parse(await get('/api/stores?limit=10'));
  if (!stores.length) throw new Error('No public stores found');
  const catalog = '/api/products';
  const products = JSON.parse(await get(catalog + '?limit=10')).items;
  if (!products.length) throw new Error('No public products found');
  const pages = ['/api/stores', catalog];
  for (const {slug} of stores) {
    const store = '/api/stores/' + encodeURIComponent(slug);
    pages.push(store, store + '/products');
  }
  for (const {id, title} of products) {
    pages.push(catalog + '/' + id, '/api/search?q=' + encodeURIComponent(title.trim().slice(0, 100)));
  }

  let requests = 0;
  let errors = 0;
  const latencies = [];
  const deadline = performance.now() + seconds * 1000;
  await Promise.all(Array.from({length: workers}, async () => {
    while (performance.now() < deadline) {
      const path = pages[requests++ % pages.length];
      const start = performance.now();
      try {
        await get(path);
        latencies.push(performance.now() - start);
      } catch {
        errors++;
      }
    }
  }));

  latencies.sort((a, b) => a - b);
  const percentile = p => latencies.length ? latencies[Math.ceil(p * latencies.length) - 1].toFixed(1) + ' ms' : 'n/a';
  console.log('Requests ' + requests + ' | errors ' + errors + ' | p50 ' + percentile(0.50) + ' | p95 ' + percentile(0.95));
}

run().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
