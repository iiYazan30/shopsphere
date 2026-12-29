// node measure.mjs --out FOLDER --label before
// node measure.mjs compare before.json after.json
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {parseArgs, parseEnv} from 'node:util';
import {compare, table, verdict} from './stats.mjs';

const base = process.env.SITE ?? 'http://localhost:5173'; // another build, for a side by side comparison
const limit = 15000;
const runs = [];

function options() {
  const {values} = parseArgs({options: {
    out: {type: 'string'}, label: {type: 'string'}, only: {type: 'string', default: '.'},
    runs: {type: 'string', default: '5'}, orders: {type: 'string', default: '3'},
    width: {type: 'string', default: '1280'}, cpu: {type: 'string', default: '1'},
  }});
  if (!values.out || !/^[\w.-]+$/.test(values.label ?? '')) throw Error('Use --out FOLDER --label NAME');
  for (const key of ['runs', 'orders', 'width', 'cpu']) {
    const n = Number(values[key]);
    if (!Number.isSafeInteger(n) || n < (key === 'orders' ? 0 : 1)) throw Error('Invalid --' + key);
    values[key] = n;
  }
  values.only = new RegExp(values.only, 'i');
  return values;
}

// Runs in the document. The navigation clock already starts at performance.timeOrigin.
function install({ready, guest}) {
  const find = selector => document.querySelector(selector);
  function measure(selector, start, text, previous) {
    window.result = new Promise(resolve => {
      let painting = false;
      function complete() {
        const node = find(selector);
        if (guest && !find('header a[href="/signin"]')) return false;
        if (text && node?.textContent !== text) return false;
        if (previous?.isConnected) return false;
        return node?.checkVisibility({checkOpacity: true, checkVisibilityCSS: true})
          && node.getClientRects().length && !find('.loading-state') && document.fonts.status === 'loaded';
      }
      function finish(error) {
        observer.disconnect();
        document.fonts.removeEventListener('loadingdone', check);
        resolve({start: performance.timeOrigin + start, ms: performance.now() - start, error});
      }
      function check() {
        const alert = find('[role="alert"], .problem');
        if (alert) return finish('Page error: ' + alert.textContent.trim().slice(0, 150));
        if (painting || !complete()) return;
        painting = true;
        requestAnimationFrame(() => {
          if (!complete()) {
            painting = false;
            return;
          }
          requestAnimationFrame(() => {
            painting = false;
            if (complete()) finish();
          });
        });
      }
      const observer = new MutationObserver(check);
      observer.observe(document, {childList: true, subtree: true, attributes: true, characterData: true});
      document.fonts.addEventListener('loadingdone', check);
      document.fonts.ready.then(check);
      check();
    });
  }
  window.arm = ({event, result, text, replace}) => {
    const old = find(result);
    if (old && (!text || old.textContent === text)) throw Error('Result already present: ' + result);
    const previous = replace && find(replace)?.firstChild;
    window.result = new Promise(resolve => {
      window.addEventListener(event, () => {
        const start = performance.now();
        measure(result, start, text, previous);
        resolve(window.result);
      }, {capture: true, once: true});
    });
  };
  measure(ready, 0);
}

async function monitor(page, role, cpu, run) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', {rate: cpu});
  await cdp.send('Network.enable');
  const pending = new Map();
  const errors = [];
  const guest = role === 'guest';
  cdp.on('Network.requestWillBeSent', ({requestId, request, timestamp, wallTime}) => {
    const url = new URL(request.url);
    if (!/^https?:$/.test(url.protocol)) return;
    const entry = {method: request.method, path: url.pathname + url.search, status: null,
      start: wallTime * 1000, duration: null, bytes: 0};
    run.requests.push(entry);
    pending.set(requestId, {entry, timestamp});
  });
  cdp.on('Network.responseReceived', ({requestId, response}) => {
    const record = pending.get(requestId);
    if (!record) return;
    const r = record.entry;
    r.status = response.status;
    if (r.path.startsWith('/api/') && !(guest && r.path === '/api/auth/me' && r.status === 401)
        && (r.status < 200 || r.status >= 300)) errors.push(r.path + ' HTTP ' + r.status);
  });
  function end({requestId, timestamp, encodedDataLength, errorText}) {
    const record = pending.get(requestId);
    if (!record) return;
    pending.delete(requestId);
    const {entry, timestamp: start} = record;
    entry.duration = (timestamp - start) * 1000;
    entry.bytes = encodedDataLength ?? 0;
    // The page itself drops the body of the guest's 401.
    const guest401 = guest && entry.path === '/api/auth/me' && entry.status === 401;
    if (errorText && !guest401 && entry.path.startsWith('/api/')) errors.push(entry.path + ' ' + errorText);
  }
  cdp.on('Network.loadingFinished', end);
  cdp.on('Network.loadingFailed', end);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (msg.type() !== 'error') return;
    if (guest && msg.location().url === base + '/api/auth/me' && msg.text().includes('401')) return;
    errors.push(msg.text().slice(0, 200));
  });
  let order;
  page.on('response', response => {
    if (response.url() !== base + '/api/checkout' || !response.ok()) return;
    order = response.json().then(placed => {
      run.orderId = placed.id;
      console.log('New order', run.orderId);
    }).catch(() => errors.push('Could not read placed order id'));
  });
  return async () => {
    await order;
    const active = run.requests.find(r => r.path.startsWith('/api/') && r.duration === null);
    if (active) errors.push('Unfinished ' + active.path);
    if (errors.length) throw Error(errors.join(', '));
  };
}

async function visit(context, task, config, run) {
  const page = await context.newPage();
  page.setDefaultTimeout(limit);
  const check = await monitor(page, task.role, config.cpu, run);
  await page.addInitScript(install, {ready: task.ready, guest: task.role === 'guest'});
  async function read() {
    const result = await page.evaluate(() => window.result);
    run.start = result.start;
    await check();
    if (result.error) throw Error(result.error);
    return result.ms;
  }
  async function open() {
    run.requests = [];
    await page.goto(base + task.path, {waitUntil: 'domcontentloaded'});
    return read();
  }
  if (run.mode === 'warm' || task.action) await open();
  if (!task.action) {
    run.ms = await open();
    return;
  }
  const {prepare, perform, event = 'click', result, text, replace} = task.action;
  await prepare?.(page);
  await check();
  run.requests = [];
  delete run.start;
  await page.evaluate(spec => window.arm(spec), {event, result, text, replace});
  await perform(page);
  run.ms = await read();
  if (task.place && !run.orderId) throw Error('Missing placed order id');
}

async function login(browser, role) {
  const {DEMO_PASSWORD} = parseEnv(readFileSync(new URL('../../.env', import.meta.url), 'utf8'));
  if (!DEMO_PASSWORD) throw Error('Missing DEMO_PASSWORD');
  const context = await browser.newContext({baseURL: base});
  context.setDefaultTimeout(limit);
  const page = await context.newPage();
  await page.goto('/signin');
  const account = role === 'merchant' ? 'merchant1' : role;
  await page.getByLabel('Email').fill(account + '@demo.test');
  await page.locator('#password').fill(DEMO_PASSWORD).catch(() => { throw Error('Password field unavailable'); });
  await page.getByRole('button', {name: 'Sign in', exact: true}).click();
  await page.locator('.account-name').waitFor({state: 'attached'});
  await page.close();
  return context;
}

async function api(context, path, method = 'GET', data) {
  const token = (await context.cookies(base)).find(c => c.name === 'XSRF-TOKEN');
  const response = await context.request.fetch('/api' + path, {method, data, timeout: limit,
    headers: token ? {'X-XSRF-TOKEN': decodeURIComponent(token.value)} : {}});
  if (!response.ok()) throw Error(path + ' HTTP ' + response.status());
  if (response.status() !== 204) return response.json();
}

async function prepareCart(customer, products) {
  await api(customer, '/cart', 'DELETE');
  for (const product of products) await api(customer, '/cart/items/' + product.id, 'PUT', {quantity: 1});
}

const grid = '.product-grid .product-link';
const search = '.search-page:has(> p[role=status]:not(:empty)) .product-link';
const cart = '.order-page:has(.order-line:nth-child(2)) .order-summary button:enabled';
const checkout = '.order-summary:has(#checkout-summary) + form button[type=submit]:enabled';
const overview = '.sales-figures';
const merchantOrders = 'tbody a[href^="/merchant/1/orders/"]';
const click = selector => page => page.locator(selector).first().click();

function scenarios({store, items, filtered, myOrder, shopOrder}) {
  const tasks = [];
  function add(name, path, ready, role = 'guest', target = 1000) {
    const task = {name, path, ready, role, target};
    tasks.push(task);
    return task;
  }
  const product = '/products/' + items?.[0].id;
  const shop = '/merchant/1';
  const word = '/search?q=bag';
  const orders = shop + '/orders';
  const products = shop + '/products';
  const home = '.page-sections:has(.product-link) .store-link';
  add('Home', '/', home);
  add('Stores', '/stores', '.store-link');
  add('Store 1', store, grid);
  add('Store 1 category cheapest', store + '?sort=price_asc&category=' + encodeURIComponent(items?.[0].category),
    'main:has(.category-links a:nth-child(n+2)[aria-current=true]):has(option[value=price_asc]:checked) .product-link');
  add('All products', '/products', grid);
  add('Store 1 product', product, '#product-title');
  add('Search one word', word, search, 'guest', 2000);
  add('Search two words with filters', filtered,
    'main:has(.search-stock input:checked):has(option[value=price_asc]:checked) ' + search, 'guest', 2000);
  add('Sign in', '/signin', '.account-form input[type=password]');
  add('Cart', '/cart', cart, 'customer').cart = 2;
  add('Checkout', '/checkout', checkout, 'customer').cart = 2;
  add('My orders', '/orders', 'tbody a[href^="/orders/"]', 'customer');
  add('My order', '/orders/' + myOrder, '.order-facts', 'customer');
  const dashboard = (name, path, ready) => add('Merchant ' + name, shop + path, ready, 'merchant', 2000);
  dashboard('overview', '', overview);
  dashboard('orders', '/orders', merchantOrders);
  dashboard('refunded orders', '/orders?status=refunded', 'main:has(option[value=refunded]:checked) ' + merchantOrders);
  dashboard('order', '/orders/' + shopOrder, '.order-facts');
  dashboard('products', '/products', 'tbody a[href^="' + products + '/"]');
  dashboard('low stock', '/products?lowStock=true', 'main:has(input[type=checkbox]:checked) tbody tr');
  dashboard('product', product, '.stock-section');
  add('Admin', '/admin', 'tbody button', 'admin', 2000);

  add('Header search', '/', home, 'guest', 2000).action = {
    prepare: page => page.locator('header input[name=q]').fill('bag'),
    perform: click('header form[role=search] button'), result: search,
  };
  add('Category filter', word, search, 'guest', 2000).action = {
    perform: click('.search-page .category-links a:nth-child(2)'),
    replace: '.search-page > p[role=status]',
    result: '.search-page:has(.category-links a[aria-current=true]:not(:first-child)):has(> p[role=status]:not(:empty)) .product-link',
  };
  add('Open store product', store, grid).action = {
    perform: click('.product-link[href="' + product + '"]'), result: '#product-title',
  };
  const addItem = add('Add to cart', product, '.add-product-detail button:enabled', 'customer');
  addItem.cart = 0;
  addItem.action = {perform: click('.add-product-detail button'), result: '.add-product-detail .add-feedback',
    text: 'Added. 1 in your cart.'};
  const increase = add('Increase quantity', '/cart', cart, 'customer');
  increase.cart = 2;
  increase.action = {perform: click('button[aria-label^="Increase quantity"]'),
    result: '.cart-count', text: 'Cart (3)'};
  const go = add('Go to checkout', '/cart', cart, 'customer');
  go.cart = 2;
  go.action = {perform: click('.order-summary button'), result: checkout};
  const place = add('Place order', '/checkout', checkout, 'customer');
  place.cart = 2;
  place.place = true;
  place.action = {
    async prepare(page) {
      await page.getByLabel('City').fill('Nablus');
      await page.getByLabel('Country').selectOption('PS');
    },
    perform: click(checkout), result: '.order-page:has(.order-facts) > p[role=status]', text: 'Thank you. Your order is placed.',
  };
  add('Show more', store, grid).action = {
    perform: click('.catalog-results > button'), result: '.product-card:nth-child(25) .product-link',
  };
  dashboard('switch store', '', overview).action = {
    event: 'change', perform: page => page.locator('.merchant-toolbar select').selectOption('181'),
    replace: '.sales-figures',
    result: 'main:has(.merchant-toolbar a[href="/merchant/181"]) .sales-figures',
  };
  dashboard('open Orders', '', overview).action = {
    perform: click('.merchant-toolbar a[href="' + orders + '"]'), replace: '.dashboard-latest tbody',
    result: 'main:has(.merchant-toolbar a[href="' + orders + '"][aria-current=page]) tbody a[href^="' + orders + '/"]',
  };
  return tasks;
}

async function fixtures(browser, selected, sessions) {
  const data = {};
  const needs = pattern => selected.some(t => pattern.test(t.name));
  if (needs(/Store 1|Open store product|Show more|Merchant product$|Add to cart/) || selected.some(t => t.cart)) {
    const context = await browser.newContext({baseURL: base});
    const first = (await api(context, '/stores?limit=1'))[0];
    if (first.id !== 1) throw Error('Store 1 unavailable');
    data.store = '/stores/' + encodeURIComponent(first.slug);
    const page = await api(context, data.store + '/products?sort=newest&limit=24');
    data.items = page.items.filter(item => item.stockQty >= 20).slice(0, 2);
    if (data.items.length < 2) throw Error('Need two well-stocked products in store 1');
    await context.close();
  }
  if (needs(/Search two words/)) {
    const context = await browser.newContext({baseURL: base});
    const query = await api(context, '/search?q=leather+bag&inStock=true');
    const item = query.items[0];
    if (!item) throw Error('No in-stock leather bag');
    data.filtered = '/search?' + new URLSearchParams({q: 'leather bag', category: item.category,
      currency: item.currency, minPrice: '0', maxPrice: String(Math.ceil(item.price * 2)),
      inStock: 'true', sort: 'price_asc'});
    await context.close();
  }
  if (needs(/^My order$/)) data.myOrder = (await api(sessions.customer, '/my/orders')).items[0].id;
  if (needs(/^Merchant order$/)) data.shopOrder = (await api(sessions.merchant, '/merchant/stores/1/orders')).items[0].id;
  return data;
}

function save(config, error) {
  const file = join(config.out, config.label);
  writeFileSync(file + '.json', JSON.stringify({width: config.width, cpu: config.cpu, error, runs}));
  writeFileSync(file + '.txt', table(runs) + (error ? 'FAIL ' + error + '\n' : ''));
}

async function sample(browser, task, mode, state, config, prepare) {
  const run = {name: task.name, mode, path: task.path, target: task.target, ms: null, requests: []};
  runs.push(run);
  const mobile = config.width === 390;
  let context, timer;
  async function measure() {
    context = await browser.newContext({storageState: state, viewport: {width: config.width, height: mobile ? 844 : 900},
      isMobile: mobile, hasTouch: mobile});
    await visit(context, task, config, run);
  }
  try {
    await prepare();
    await Promise.race([measure(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('15 s time limit')), limit);
    })]);
  } catch (error) {
    run.error = error.message.split('\n')[0];
    if (/time limit|timeout/i.test(run.error) || !context) throw error;
  } finally {
    clearTimeout(timer);
    await context?.close();
    for (const request of run.requests) request.start = run.start === undefined ? null : request.start - run.start;
    delete run.start;
    console.log(task.name, mode, run.error ?? run.ms.toFixed(1) + ' ms');
  }
}

async function run(config) {
  const selected = scenarios({}).filter(t => config.only.test(t.name) && (!t.place || config.orders));
  if (!selected.length) throw Error('No matching measurements');
  mkdirSync(config.out, {recursive: true});
  const folder = process.env.PLAYWRIGHT_DIR;
  if (!folder) throw Error('Set PLAYWRIGHT_DIR to the folder containing playwright-core');
  const {chromium} = createRequire(resolve(folder, 'package.json'))('playwright-core');
  const sessions = {};
  const states = {};
  let browser, dirty = false, failure;
  const deadline = setTimeout(async () => {
    failure = 'Five minute limit';
    process.exitCode = 1;
    console.error(failure);
    setTimeout(() => process.exit(1), 5000).unref();
    save(config, failure);
    try {
      if (dirty) await api(sessions.customer, '/cart', 'DELETE');
    } catch {
      console.error('Cart cleanup failed at the time limit');
    } finally {
      await browser?.close();
    }
  }, 300000);
  try {
    browser = await chromium.launch({channel: 'msedge', timeout: limit});
    for (const role of new Set(selected.map(t => t.role))) {
      if (role === 'guest') continue;
      sessions[role] = await login(browser, role);
      states[role] = await sessions[role].storageState();
    }
    const data = await fixtures(browser, selected, sessions);
    async function prepare(task) {
      if (task.cart !== undefined) {
        dirty = true;
        await prepareCart(sessions.customer, data.items.slice(0, task.cart));
      }
      if (failure) throw Error(failure);
    }
    for (const task of scenarios(data)) {
      if (!selected.some(t => t.name === task.name)) continue;
      for (const mode of task.action ? ['warm'] : ['cold', 'warm']) {
        const count = task.place ? config.orders : config.runs;
        for (let i = 0; i < count; i++) {
          if (failure) throw Error(failure);
          await sample(browser, task, mode, states[task.role], config, () => prepare(task));
        }
      }
    }
  } catch (error) {
    failure ??= error.message.split('\n')[0];
    throw error;
  } finally {
    try {
      if (dirty && browser.isConnected()) await api(sessions.customer, '/cart', 'DELETE');
    } catch (error) {
      failure = 'Cart cleanup: ' + error.message.split('\n')[0];
      throw error;
    } finally {
      await browser?.close();
      clearTimeout(deadline);
      save(config, failure);
      console.log(table(runs));
    }
  }
  if (runs.some(r => verdict([r], r.target) !== 'ok')) process.exitCode = 1;
}

try {
  if (process.argv[2] === 'compare') {
    const read = path => JSON.parse(readFileSync(path, 'utf8')).runs;
    console.log(compare(read(process.argv[3]), read(process.argv[4])));
  } else {
    await run(options());
  }
} catch (error) {
  console.error(error.message.split('\n')[0]);
  process.exitCode = 1;
}
