// The service worker: the app shell is cached on first visit, a text check runs offline,
// and /api requests are never intercepted (so live checks and mocked tests keep working).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, extname, normalize, sep } from 'node:path';
import { launch } from './browser.mjs';

const root = fileURLToPath(new URL('../../dist/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
let server, base, browser, apiHits = 0;

before(async () => {
  server = http.createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.startsWith('/api/')) { apiHits++; res.writeHead(404, { 'content-type': 'application/json' }); return res.end('{}'); }
    const file = normalize(join(root, path.endsWith('/') ? path + 'index.html' : path));
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) { res.writeHead(403); return res.end(); }
    try { const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => { await browser?.close(); server?.close(); });

test('after one visit the checker opens and runs a text check offline; the worker leaves /api alone', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${base}/checker.html?lang=en`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Wait until the shell is in the cache.
  await page.waitForFunction(async () => (await caches.keys()).length > 0 && Boolean(await (await caches.open((await caches.keys())[0])).match('./data/medicines.json')), null, { timeout: 30000 });
  await page.fill('#message', 'Ozempic 1 mg senza ricetta, scrivimi su Telegram');
  await page.click('#go');
  await page.waitForSelector('#result article');
  assert.ok(apiHits > 0, 'online, /api/status reached the server through the network (the worker does not intercept /api)');

  await context.setOffline(true);
  await page.goto(`${base}/checker.html?lang=en&q=${encodeURIComponent('Mounjaro 5 mg senza ricetta, scrivimi su Telegram')}`);
  await page.waitForSelector('#result article', { timeout: 20000 });
  assert.equal(await page.locator('#verdictTitle').textContent(), 'Don’t buy');
  assert.deepEqual(errors, []);
  await context.setOffline(false);
  await context.close();
});
