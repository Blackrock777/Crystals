// Accessibility: axe-core (WCAG 2.0/2.1 A and AA rules) on the pages a person actually
// uses, including a result page and large-text mode. Serious and critical violations fail.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join, extname, normalize, sep } from 'node:path';
import { launch } from './browser.mjs';

const require = createRequire(import.meta.url);
const axePath = require.resolve('axe-core/axe.min.js');
const root = fileURLToPath(new URL('../../dist/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.m4a': 'audio/mp4' };
let server, base, browser;

before(async () => {
  server = http.createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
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

async function audit(url, { waitFor = 'main', big = false, click } = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.route('**/api/**', route => route.fulfill({ status: 404, body: '' }));
  await page.goto(`${base}${url}`);
  await page.waitForSelector(waitFor);
  if (big) { await page.click('#textSize'); await page.waitForFunction(() => document.documentElement.classList.contains('big')); }
  if (click) await page.click(click);
  // A browser automation context can install axe without weakening the rehearsal's CSP.
  const source = await readFile(axePath, 'utf8');
  await page.evaluate(source);
  const result = await page.evaluate(() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }));
  await page.close();
  return result.violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
}

test('research checker: no serious or critical axe violations, in normal and large text', async () => {
  assert.deepEqual(await audit('/checker.html?lang=it'), []);
  assert.deepEqual(await audit('/checker.html?lang=en', { big: true }), []);
});

test('a red receipt and a question receipt: no serious or critical axe violations', async () => {
  assert.deepEqual(await audit('/checker.html?lang=it&q=' + encodeURIComponent('Mounjaro 5 mg senza ricetta, scrivimi su Telegram t.me/slim_italia'), { waitFor: '#result article' }), []);
  assert.deepEqual(await audit('/checker.html?lang=en&q=' + encodeURIComponent('My father takes Eutirox, can it be bought online?'), { waitFor: '#result article' }), []);
});

test('metodo.html: no serious or critical axe violations', async () => {
  assert.deepEqual(await audit('/metodo.html?lang=it', { waitFor: '.tile strong' }), []);
});

test('the rehearsal and its result have no serious or critical axe violations', async () => {
  assert.deepEqual(await audit('/rules-practice/index.html', { waitFor: '#show-register' }), []);
  assert.deepEqual(await audit('/rules-practice/index.html', { waitFor: '#show-register', click: '#show-register' }), []);
});

test('the seller checker has no serious or critical axe violations', async () => {
  assert.deepEqual(await audit('/', { waitFor: '#seller-form' }), []);
  assert.deepEqual(await audit('/seller-check.html?lang=en', { waitFor: '#seller-form' }), []);
});
