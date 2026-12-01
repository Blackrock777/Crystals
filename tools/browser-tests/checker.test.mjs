// End-to-end checks of the checker page. Serves dist/ over HTTP (the page fetches
// its data files) and mocks /api so the AI and live-site paths run without a key.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, extname, normalize, sep } from 'node:path';
import { launch } from './browser.mjs';

const root = fileURLToPath(new URL('../../dist/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
let server, base, browser;

before(async () => {
  server = http.createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = normalize(join(root, path === '/' ? 'index.html' : path));
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) { res.writeHead(403); return res.end(); }
    try { const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function open({ api = null, lang = 'en', viewport = { width: 390, height: 844 } } = {}) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/api/**', route => {
    const name = new URL(route.request().url()).pathname.split('/').pop();
    if (!api || !api[name]) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(api[name](route.request())) });
  });
  await page.goto(`${base}/checker.html?lang=${lang}`);
  return { page, errors };
}
const verdict = page => page.locator('#verdictTitle').textContent();
const statuses = page => page.$$eval('.check-item', els => els.map(e => [e.className.replace('check-item status-', ''), e.querySelector('.check-title').textContent]));

async function adImage(page, lines) {
  const data = await page.evaluate(text => {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 140 + text.length * 80;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#111'; g.font = 'bold 46px Arial';
    text.forEach((line, i) => g.fillText(line, 40, 100 + i * 80));
    return c.toDataURL('image/png').split(',')[1];
  }, lines);
  return { name: 'ad.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}

test('static mode: the fictional chat example is red with cited sources and an AIFA report', async () => {
  const { page, errors } = await open();
  await page.click('[data-sample=telegram]');
  assert.equal(await verdict(page), 'Don’t buy');
  const s = await statuses(page);
  assert.ok(s.some(([st, title]) => st === 'fail' && /Amoxicillina: prescription only/.test(title)), JSON.stringify(s));
  assert.ok(s.some(([st, title]) => st === 'warn' && /no prescription/i.test(title)));
  assert.doesNotMatch(await page.locator('main').textContent(), /Lilly|Mounjaro|Zepbound/);
  assert.equal(await page.locator('.check-source').first().getAttribute('target'), '_blank');
  const mail = await page.locator('a.report').getAttribute('href');
  assert.match(mail, /^mailto:qualita\.prodotti@pec\.aifa\.gov\.it\?subject=/);
  assert.match(await page.locator('.reply-bubble').textContent(), /^Dad, please don’t buy/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(errors, []);
  await page.close();
});

test('an over-the-counter medicine on an unlisted site is amber: not among the authorised sellers of all regions', async () => {
  const { page } = await open();
  await page.goto(`${base}/checker.html?lang=en&q=${encodeURIComponent('Moment 200 mg 24 tablets for €4.90 at farmacia-del-ponte.example')}`);
  assert.equal(await verdict(page), 'Stop and check');
  const s = await statuses(page);
  assert.ok(s.some(([st, title]) => st === 'pass' && /Moment/.test(title)));
  assert.ok(s.some(([st, title]) => st === 'warn' && /not among the authorised sellers/.test(title)), JSON.stringify(s));
  assert.equal(await page.locator('a.report').count(), 0);
  await page.close();
});

test('switching language re-renders the receipt', async () => {
  const { page } = await open({ lang: 'it' });
  await page.goto(`${base}/checker.html?lang=it&q=${encodeURIComponent('Ozempic 1 mg, 150 €, su farmacia-fulmine.example')}`);
  assert.equal(await verdict(page), 'Non comprare');
  await page.click('#en');
  assert.equal(await verdict(page), 'Don’t buy');
  assert.equal(await page.locator('[data-nav=method]').textContent(), 'Method');
  assert.equal(await page.locator('[data-nav=watch]').count(), 0);
  await page.close();
});

test('AI path: facts from /api/extract and the live site feed the same rules', async () => {
  let extractBody;
  const { page } = await open({
    api: {
      status: () => ({ ai: true, inspect: true }),
      extract: req => { extractBody = req.postDataJSON(); return { facts: { transcript: 'Wegovy 2.4 mg pen for €40, order on farmacia-sicura24.shop', domains: ['farmacia-sicura24.shop'], products: ['Wegovy'], phrases: {}, vat: [], channel: 'social' } }; },
      inspect: () => ({ page: { fetched: true, host: 'farmacia-sicura24.shop', logoHref: 'https://farmacia-sicura24.shop/verify', logoHost: 'farmacia-sicura24.shop', vat: [], text: '', sellsMedicines: true, title: 'Farmacia Sicura 24' }, domainAge: { days: 23 } })
    }
  });
  await page.setInputFiles('#shot', await adImage(page, ['Wegovy 2.4 mg', 'farmacia-sicura24.shop']));
  await page.click('#go');
  assert.equal(await verdict(page), 'Don’t buy');
  assert.equal(extractBody.mediaType, 'image/jpeg');
  const s = await statuses(page);
  assert.ok(s.some(([st, title]) => st === 'fail' && /Wegovy: prescription only/.test(title)));
  for (const pattern of [/EU logo does not lead/, /Sold through/])
    assert.ok(s.some(([st, title]) => st === 'warn' && pattern.test(title)), pattern + ' in ' + JSON.stringify(s));
  assert.ok(s.some(([st, title]) => st === 'warn' && /registered 23 days ago/.test(title)));
  assert.match(await page.locator('.read-box summary').textContent(), /with Claude/);
  await page.close();
});

test('without AI the screenshot is read on the device', async () => {
  const { page } = await open({ api: { status: () => ({ ai: false, inspect: false }) } });
  await page.setInputFiles('#shot', await adImage(page, ['MOUNJARO 5 mg penna, 350 euro', 'SENZA RICETTA', 'scrivimi su Telegram']));
  await page.click('#go');
  await page.waitForSelector('#verdictTitle', { timeout: 90000 });
  assert.equal(await verdict(page), 'Don’t buy');
  assert.match(await page.locator('.read-box summary').textContent(), /on-device OCR/);
  assert.ok((await statuses(page)).some(([st, title]) => st === 'fail' && /Mounjaro/.test(title)));
  await page.close();
});

test('a shared link opens straight into a check (Web Share Target)', async () => {
  const page = await browser.newPage();
  await page.goto(`${base}/index.html?text=${encodeURIComponent('Cialis 20 mg senza ricetta, 35 euro')}`);
  await page.waitForURL('**/seller-check.html');
  await page.waitForSelector('#seller-result:not([hidden])');
  assert.equal(await page.locator('#seller-result').getAttribute('data-verdict'), 'red');
  assert.match(await page.inputValue('#seller'), /Cialis/);
  assert.doesNotMatch(await page.locator('#seller-result').textContent(), /Cialis/i);
  await page.close();
});

test('a question gets the safe route with the nearest pharmacies from open data', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: 41.9028, longitude: 12.4964 }, permissions: ['geolocation'] });
  const page = await context.newPage();
  await page.route('**/api/**', route => route.fulfill({ status: 404, body: '' }));
  await page.goto(`${base}/checker.html?lang=en&q=${encodeURIComponent('My doctor prescribed Ozempic, where can I find it?')}`);
  assert.equal(await verdict(page), 'Prescription needed: here is the safe way');
  await page.click('.nearby-row button:first-child');
  await page.waitForSelector('.pharmacy-list li strong');
  const rows = await page.$$eval('.pharmacy-list li', l => l.map(x => x.textContent));
  assert.equal(rows.length, 5);
  assert.ok(rows.every(r => /\(RM\)/.test(r)), rows.join('\n'));
  await page.click('.nearby-row .place-toggle');
  await page.fill('.nearby-row input', '20121');
  await page.click('.nearby-row button[type=submit]');
  await page.waitForFunction(() => document.querySelector('.pharmacy-list')?.textContent.includes('(MI)'));
  await context.close();
});

test('a research substance shows a professional handoff without study or sponsor promotion', async () => {
  const { page, errors } = await open();
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  await page.fill('#message', 'Reta 10 mg, for research use only, 119 euro, crypto');
  await page.click('#go');
  assert.equal(await verdict(page), 'Stop and check');
  assert.match(await page.locator('.todo').textContent(), /ask a doctor or pharmacist/);
  assert.doesNotMatch(await page.locator('#result').textContent(), /Lilly|study centre|NCT\d+/i);
  assert.equal(requests.some(url => url.includes('/trials.json')), false);
  assert.deepEqual(errors, []);
  await page.close();
});

test('the mobile checker shows an imitation with the different letters marked and copies its evidence without contacting the seller', async () => {
  const page = await browser.newPage({ locale: 'it-IT', viewport: { width: 320, height: 812 } });
  const requests = [];
  page.on('request', request => requests.push(new URL(request.url())));
  await page.goto(`${base}/?demo`);
  await page.waitForURL(/seller-check\.html\?demo/);
  await page.fill('#seller', 'https://1000farmacie-shop.it');
  await page.getByRole('button', { name: 'Verifica', exact: true }).click();
  await page.waitForSelector('#seller-result:not([hidden])');
  assert.match(await page.locator('#outcome-title').textContent(), /imita una farmacia autorizzata/);
  assert.deepEqual(await page.locator('#seller-evidence mark').allTextContents(), ['-shop']);
  assert.equal(await page.locator('#seller-result').getAttribute('data-verdict'), 'red');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }));
  await page.click('#copy-reply');
  await page.waitForSelector('#copy-fallback:not([hidden])');
  const reply = await page.locator('#copy-fallback').inputValue();
  assert.match(reply, /1000farmacie-shop\[\.\]it \(non aprirlo\)/);
  assert.match(reply, /1000farmacie\.it/);
  assert.match(reply, /https:\/\/www\.salute\.gov\.it\//);
  await page.getByRole('button', { name: 'Farmacia nell’elenco' }).click();
  assert.equal(await page.locator('#seller-result').getAttribute('data-verdict'), 'green');
  assert.equal(await page.locator('#copy-fallback').isHidden(), true);
  await page.getByRole('button', { name: 'Il link apre un altro sito' }).click();
  assert.equal(await page.locator('#outcome-title').textContent(), 'Il link apre un sito diverso da quello scritto');
  assert.equal(await page.locator('#seller-result').getAttribute('data-verdict'), 'amber');
  assert.deepEqual(await page.locator('#seller-evidence .address').allTextContents(), [
    'farmacia-ponte.example', 'farmacia-porta.example'
  ]);
  await page.click('#copy-reply');
  await page.waitForSelector('#copy-fallback:not([hidden])');
  assert.match(await page.locator('#copy-fallback').inputValue(), /Il link apre farmacia-porta\.example/);
  await page.getByRole('button', { name: 'Sito fuori elenco' }).click();
  assert.equal(await page.locator('#seller-result').getAttribute('data-verdict'), 'red');
  await page.click('#reset-demo');
  await page.fill('#seller', 'Puoi guardare https://www.efarma.com/esempio?');
  await page.getByRole('button', { name: 'Verifica', exact: true }).click();
  await page.waitForSelector('#seller-result');
  assert.equal(await page.locator('#outcome-title').textContent(), 'Il sito è nell’elenco del Ministero');
  assert.equal(await page.locator('#seller-result').getAttribute('data-verdict'), 'green');
  assert.match(await page.locator('#source-note').textContent(), /aggiornato al 29\/11\/2026/);
  assert.match(await page.locator('#official-entry').getAttribute('href'), /VOLID=C014624/);
  await page.fill('#seller', 'https://farmacia-ponte.example oppure https://farmacia-luna.example');
  await page.getByRole('button', { name: 'Verifica', exact: true }).click();
  assert.match(await page.locator('#input-feedback').textContent(), /più siti/);
  assert.equal(await page.locator('#seller-result').isHidden(), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  assert.ok(requests.every(url => url.origin === base && !url.pathname.startsWith('/api/')));
  await page.close();
});

test('the mobile result passes its evidence to the native share sheet on supported browsers', async () => {
  const page = await browser.newPage({ locale: 'it-IT', viewport: { width: 390, height: 812 }, isMobile: true, hasTouch: true });
  try {
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', { configurable: true, value: async data => {
      window.sharedForTest = data.text;
    } }));
    await page.goto(`${base}/seller-check.html?demo`);
    await page.getByRole('button', { name: 'Sito fuori elenco' }).click();
    await page.getByRole('button', { name: 'Manda alla famiglia' }).click();
    const text = await page.evaluate(() => window.sharedForTest);
    assert.match(text, /farmacia-nebbia\[\.\]example \(non aprirlo\)/);
    assert.match(text, /https:\/\/www\.salute\.gov\.it\//);
  } finally { await page.close(); }
});

test('metodo.html renders the measured numbers, the rules with sources and a working bookmarklet, in both languages', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${base}/metodo.html?lang=en`);
  await page.waitForSelector('.tile strong');
  const metrics = JSON.parse(await readFile(join(root, 'data', 'metrics.json'), 'utf8'));
  const tiles = await page.$$eval('.tile strong', els => els.map(e => e.textContent));
  assert.equal(tiles[0], `${metrics.cases.scamRed}/${metrics.cases.scams}`);
  assert.equal(tiles[1], `${metrics.cases.falseRed}/${metrics.cases.nonScams}`);
  const rows = await page.$$eval('table.rules tbody tr', trs => trs.map(tr => [tr.children[0].textContent, tr.querySelector('a')?.href || '']));
  assert.ok(rows.length >= 12, String(rows.length));
  assert.ok(rows.every(([, href]) => /^https:\/\//.test(href)), JSON.stringify(rows.filter(([, h]) => !h)));
  const bookmarklet = await page.locator('#bookmarklet').getAttribute('href');
  assert.match(bookmarklet, /^javascript:/);
  assert.ok(bookmarklet.includes(`${base}/checker.html?lang=en&q=`), bookmarklet);
  await page.click('#it');
  assert.match(await page.locator('h1').textContent(), /^Come funziona/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(errors, []);
  await page.close();
});

test('the receipt offers a link that reruns a text check; a question example shows the advice path', async () => {
  const { page, errors } = await open();
  await page.click('[data-sample=question]');
  await page.waitForSelector('#result article');
  assert.equal(await verdict(page), 'Prescription needed: here is the safe way');
  await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }); });
  await page.click('.footer-links button:has-text("Share this check")');
  const url = await page.locator('.share-url').inputValue();
  assert.ok(url.includes('/checker.html?lang=en&q=Can+I+buy+amoxicillin'), url);
  await page.goto(url);
  await page.waitForSelector('#result article');
  assert.equal(await verdict(page), 'Prescription needed: here is the safe way');
  assert.deepEqual(errors, []);
  await page.close();
});

test('the home page looks up a pharmacy in the Ministry register by name, town or site; Ctrl+Enter runs a check', async () => {
  const { page, errors } = await open();
  await page.fill('#lookupQuery', 'loreto');
  await page.waitForFunction(() => /farmacialoreto\.it/.test(document.querySelector('#lookupResults')?.textContent || ''));
  assert.match(await page.locator('#lookupResults .lk-meta a').first().getAttribute('href'), /VOLID=C014179$/);
  await page.fill('#lookupQuery', 'www.efarma.com/prodotto/x');
  await page.waitForFunction(() => /efarma\.com/.test(document.querySelector('#lookupResults')?.textContent || ''));
  await page.fill('#lookupQuery', 'non-in-lista.efarma.com');
  await page.waitForFunction(() => /No authorised seller matches/.test(document.querySelector('#lookupResults')?.textContent || ''));
  assert.equal(await page.locator('#lookupResults .lk-site').count(), 0);
  await page.fill('#lookupQuery', 'zzqqxx');
  await page.waitForFunction(() => /No authorised seller matches/.test(document.querySelector('#lookupResults')?.textContent || ''));
  await page.fill('#message', 'Mounjaro 5 mg senza ricetta, scrivimi su Telegram');
  await page.press('#message', 'Control+Enter');
  await page.waitForSelector('#result article');
  assert.equal(await verdict(page), 'Don’t buy');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(errors, []);
  await page.close();
});

test('recent checks stay on the device: a text check reappears after a reload, one tap reruns it, Clear empties it', async () => {
  const { page, errors } = await open();
  assert.equal(await page.locator('#recent').isHidden(), true, 'nothing yet');
  await page.fill('#message', 'Mounjaro 5 mg senza ricetta, scrivimi su Telegram');
  await page.click('#go');
  await page.waitForSelector('#result article');
  await page.reload();
  await page.waitForSelector('#recentChips .chip');
  const chips = await page.$$eval('#recentChips .chip', els => els.map(e => [e.textContent.trim(), e.querySelector('.dot').className]));
  assert.equal(chips.length, 1);
  assert.match(chips[0][0], /^Mounjaro 5 mg senza ricetta/);
  assert.match(chips[0][1], /dot-red/);
  await page.click('#recentChips .chip');
  await page.waitForSelector('#result article');
  assert.equal(await verdict(page), 'Don’t buy');
  await page.click('#recentClear');
  assert.equal(await page.locator('#recent').isHidden(), true);
  assert.equal(await page.evaluate(() => localStorage.getItem('sc-recent')), null);
  assert.deepEqual(errors, []);
  await page.close();
});

test('every receipt carries an editable note for the pharmacist; Copy falls back to selecting the text', async () => {
  const { page, errors } = await open();
  await page.click('[data-sample=telegram]');
  await page.waitForSelector('.pharmacist-note');
  assert.match(await page.locator('.pharmacist-note').inputValue(), /^Note for the pharmacist · Secondo Clic/);
  await page.fill('.pharmacist-note', 'My own words.');
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }); });
  await page.click('.note-box button:has-text("Copy the note")');
  assert.equal(await page.evaluate(() => { const a = document.activeElement; return a.classList.contains('pharmacist-note') && a.selectionEnd - a.selectionStart === a.value.length; }), true, 'the note is selected when the clipboard is unavailable');
  await page.click('[data-sample=pack]');
  await page.waitForSelector('.pack-card .pharmacist-note');
  assert.match(await page.locator('.pack-card .pharmacist-note').inputValue(), /I checked a pack that reached me/);
  assert.deepEqual(errors, []);
  await page.close();
});

test('one box: a pack (foreign label or AIC code) is recognised and checked as already bought', async () => {
  const { page, errors } = await open();
  assert.equal(await page.locator('[data-mode]').count(), 0);
  await page.click('[data-sample=pack]');
  await page.waitForSelector('.pack-card');
  assert.equal(await verdict(page), 'I can’t confirm it');
  assert.match(await page.locator('.pack-card .check-title').first().textContent(), /Pack made for another country/);
  // The urgent step comes first.
  assert.match(await page.locator('.now-steps li').first().textContent(), /112/);
  assert.equal(await page.locator('a.report').count(), 0);
  await page.goto(`${base}/checker.html?lang=en&q=050357058`);
  await page.waitForSelector('.pack-card');
  assert.equal(await verdict(page), 'Code registered in Italy');
  assert.match(await page.locator('.pack-card .check-title').first().textContent(), /050357058: Mounjaro 5 mg · 4 penne/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(errors, []);
  await page.close();
});

test('the receipt puts the answer and the next step first, the evidence after', async () => {
  const { page, errors } = await open();
  await page.click('[data-sample=telegram]');
  await page.waitForSelector('.todo');
  const order = await page.$$eval('#result article > *', els => els.map(e => e.className.split(' ')[0]));
  assert.deepEqual(order.slice(0, 6), ['verdict-head', 'safe-route', 'xray', 'reply', 'note-box', 'help-stop']);
  assert.match(await page.locator('.verdict-sub').textContent(), /^Because: Amoxicillina: prescription only/);
  assert.match(await page.locator('.todo').textContent(), /ask your doctor/i);
  assert.equal(await page.locator('details.trials-folded').count(), 0);
  // The X-ray: the message itself, with the red flags circled and numbered notes.
  const flags = await page.$$eval('.xray-text mark.flag span', m => m.map(x => x.textContent));
  assert.ok(flags.some(f => /AMOXICILLIN/i.test(f)), flags.join('|'));
  assert.ok(flags.some(f => /NO PRESCRIPTION/i.test(f)), flags.join('|'));
  assert.ok(await page.locator('.xray-notes li').count() >= 3);
  assert.match(await page.locator('.rubber-stamp').textContent(), /Don’t buy/);
  assert.deepEqual(errors, []);
  await page.close();
});

test('a box photo whose code cannot be read asks "already arrived?" and runs the pack check', async () => {
  const { page, errors } = await open({ api: { status: () => ({ ai: false, inspect: false, serverOcr: true }), ocr: () => ({ facts: { transcript: 'MOUNJARO 5 mg\nsoluzione iniettabile in penna preriempita' } }) } });
  await page.setInputFiles('#shot', await adImage(page, ['MOUNJARO 5 mg']));
  await page.click('#go');
  await page.waitForSelector('.ask-pack');
  assert.equal(await verdict(page), 'Prescription needed: here is the safe way');
  await page.click('.ask-pack button');
  await page.waitForSelector('.pack-card');
  assert.equal(await verdict(page), 'I can’t confirm it');
  assert.match(await page.locator('.now-steps li').first().textContent(), /112/);
  assert.deepEqual(errors, []);
  await page.close();
});

test('the retired observatory has a rehearsal link and requests no analytics', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    const apiRequests = [];
    page.on('request', request => { if (request.url().includes('/api/')) apiRequests.push(request.url()); });
    await page.goto(base + '/osservatorio.html');
    assert.equal(await page.getByRole('heading', { name: 'Osservatorio chiuso' }).count(), 1);
    assert.match(await page.getByRole('link', { name: 'Apri l’esercitazione Secondo Clic' }).getAttribute('href'), /rules-practice/);
    assert.deepEqual(apiRequests, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  } finally { await page.close(); }
});

test('with server OCR, the screenshot is read by our own server', async () => {
  let ocrBody;
  const { page } = await open({ api: {
    status: () => ({ ai: false, serverOcr: true, inspect: false }),
    ocr: req => { ocrBody = req.postDataJSON(); return { facts: { transcript: 'MOUNJARO 5 mg penna SENZA RICETTA scrivimi su Telegram' }, provider: 'ocr' }; }
  } });
  await page.setInputFiles('#shot', await adImage(page, ['MOUNJARO 5 mg penna']));
  await page.click('#go');
  assert.equal(await verdict(page), 'Don’t buy');
  assert.equal(ocrBody.mediaType, 'image/jpeg');
  assert.match(await page.locator('.read-box summary').textContent(), /our own server/);
  await page.close();
});

test('a pasted medicine offer works without a seller link and prepares a PEC draft without copying the input', async () => {
  const page = await browser.newPage({ locale: 'it-IT', viewport: { width: 390, height: 812 } });
  try {
    await page.goto(`${base}/seller-check.html`);
    await page.fill('#seller', 'Amoxicillina 500 mg, 35 € senza ricetta. Rif. privato 313');
    await page.getByRole('button', { name: 'Verifica', exact: true }).click();
    await page.waitForSelector('#seller-result');
    assert.equal(await page.locator('#seller-result').getAttribute('data-verdict'), 'red');
    assert.match(await page.locator('#offer-checks').textContent(), /amoxicillina/);
    assert.ok(await page.locator('#seller-evidence').isHidden());
    const draft = decodeURIComponent(await page.locator('#report-email').getAttribute('href'));
    assert.match(draft, /^mailto:qualita\.prodotti@pec\.aifa\.gov\.it/);
    assert.doesNotMatch(draft, /Rif. privato 313/);
    await page.fill('#seller', 'Serve la ricetta per amoxicillina 500 mg?');
    await page.getByRole('button', { name: 'Verifica', exact: true }).click();
    await page.waitForSelector('#seller-result');
    assert.equal(await page.locator('#seller-result').getAttribute('data-verdict'), 'red');
    assert.ok(await page.locator('#report-email').isHidden());
  } finally { await page.close(); }
});

test('the check switches between Italian and English and redoes the shown result', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await page.goto(`${base}/seller-check.html?lang=it`);
    await page.fill('#seller', 'Amoxicillina 500 mg, 35 € senza ricetta.');
    await page.getByRole('button', { name: 'Verifica', exact: true }).click();
    await page.waitForSelector('#seller-result:not([hidden])');
    assert.equal(await page.locator('#verdict-label').textContent(), 'Non acquistare');
    await page.click('#lang-switch');
    await page.waitForFunction(() => document.getElementById('verdict-label').textContent === 'Don’t buy');
    assert.equal(await page.getAttribute('html', 'lang'), 'en');
    assert.equal(await page.locator('#outcome-title').textContent(), 'This medicine is sold only with a prescription');
    assert.equal(await page.getByRole('button', { name: 'Send to family' }).count(), 1);
    assert.equal(await page.locator('#lang-switch').textContent(), 'Italiano');
    await page.reload();
    assert.equal(await page.locator('h1').textContent(), 'Medicine online? First, the right click.', 'the choice is remembered');
    await page.click('#lang-switch');
    assert.equal(await page.locator('h1').textContent(), 'Un farmaco online? Prima, il clic giusto.');
  } finally { await page.close(); }
});

test('the emergency line reads "Chiama il 112." with a working tel: link', async () => {
  const page = await browser.newPage({ locale: 'it-IT' });
  try {
    await page.goto(`${base}/seller-check.html`);
    assert.match(await page.locator('[data-i18n-tel]').textContent(), /Chiama il 112\.$/);
    assert.equal(await page.locator('[data-i18n-tel] a').getAttribute('href'), 'tel:112');
  } finally { await page.close(); }
});

test('a screenshot is read by the AI reader, checked by the official rules, and shows no brand', async () => {
  const page = await browser.newPage({ locale: 'it-IT', viewport: { width: 390, height: 900 } });
  try {
    const bodies = [];
    await page.route('**/api/extract', async route => {
      bodies.push(JSON.parse(route.request().postData()));
      await route.fulfill({ json: { facts: {
        relevant: true, transcript: 'SLIM ITALIA\nPenna dimagrante 5 mg senza ricetta\n89 € spedizione discreta\nwww.dimagrisci-subito.example',
        domains: ['dimagrisci-subito.example'], products: ['tirzepatide'], phrases: { noRx: 'senza ricetta' }, channel: 'social'
      }, provider: 'claude' } });
    });
    await page.goto(`${base}/seller-check.html`);
    await page.setInputFiles('#shot-input', join(root, '..', 'tools', 'test-fixtures', 'ocr', 'chat-papa-mounjaro.png'));
    await page.waitForSelector('#seller-result:not([hidden])', { timeout: 20000 });
    assert.equal(bodies[0].mediaType, 'image/jpeg');
    assert.match(await page.locator('#shot-status').textContent(), /letto dall’AI \(Claude\)/);
    assert.equal(await page.inputValue('#seller'), 'dimagrisci-subito.example');
    assert.match(await page.inputValue('#offer-text'), /spedizione discreta/);
    assert.equal(await page.locator('#seller-result').getAttribute('data-verdict'), 'red');
    assert.match(await page.locator('#offer-checks').textContent(), /tirzepatide/);
    assert.doesNotMatch(await page.locator('#seller-result').textContent(), /mounjaro/i);
    assert.equal(await page.locator('#danger').isVisible(), true);
  } finally { await page.close(); }
});

test('without an AI reader the screenshot falls back to text recognition', async () => {
  const page = await browser.newPage({ locale: 'it-IT' });
  try {
    await page.route('**/api/extract', route => route.fulfill({ status: 503, json: { error: 'config' } }));
    await page.route('**/api/ocr', route => route.fulfill({ json: { facts: { transcript: 'Amoxicillina 1 g 12 compresse 19 € senza ricetta www.farmacia-nebbia.example' }, provider: 'ocr' } }));
    await page.goto(`${base}/seller-check.html`);
    await page.setInputFiles('#shot-input', join(root, '..', 'tools', 'test-fixtures', 'ocr', 'chat-papa-mounjaro.png'));
    await page.waitForSelector('#seller-result:not([hidden])', { timeout: 20000 });
    assert.match(await page.locator('#shot-status').textContent(), /riconoscimento del testo/);
    assert.equal(await page.locator('#seller-result').getAttribute('data-verdict'), 'red');
  } finally { await page.close(); }
});

test('the answer is the first thing on the page, examples and practice are gone, and red is a solid banner', async () => {
  const page = await browser.newPage({ locale: 'it-IT', viewport: { width: 1280, height: 900 } });
  try {
    await page.goto(`${base}/seller-check.html`);
    assert.equal(await page.locator('#examples').isVisible(), false);
    assert.equal(await page.locator('#practice-link').count(), 0);
    await page.fill('#seller', 'Ozempic senza ricetta 89€ www.dimagrisci-subito.example');
    await page.getByRole('button', { name: 'Verifica', exact: true }).click();
    await page.waitForSelector('#seller-result:not([hidden])');
    const result = await page.locator('#seller-result').boundingBox();
    const form = await page.locator('#seller-form').boundingBox();
    assert.ok(result.y < form.y, 'result above the form');
    assert.equal(await page.locator('#verdict-label').textContent(), 'Non acquistare');
    const bg = await page.locator('#verdict-head').evaluate(el => getComputedStyle(el).backgroundColor);
    assert.equal(bg, 'rgb(200, 16, 46)');
  } finally { await page.close(); }
});
