// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { launch } from './browser.mjs';

const practiceUrl = new URL('../../dist/rules-practice/index.html', import.meta.url).href;
let browser;
before(async () => { browser = await launch(); });
after(async () => { await browser?.close(); });

async function withPractice(run, width = 390, url = practiceUrl) {
  const context = await browser.newContext({ offline: true, viewport: { width, height: 840 } });
  try {
    const page = await context.newPage();
    const errors = [];
    const requests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => requests.push(request.url()));
    await page.goto(url);
    await run(page);
    assert.deepEqual(errors, []);
    assert.ok(requests.every(url => url.startsWith('file:')), requests.join('\n'));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  } finally {
    await context.close();
  }
}

test('the seller claim cannot confirm a channel, while the simulated register reveals the exact difference', async () => {
  await withPractice(async page => {
    await page.locator('#seller summary').click();
    assert.match(await page.locator('#seller-text').textContent(), /farmacia-porto\.example/);
    assert.equal(await page.locator('#finding').isVisible(), false);
    await page.getByRole('button', { name: 'Consulta il registro simulato' }).click();
    assert.equal(await page.locator('#result-title').textContent(), 'La voce riporta un altro indirizzo');
    assert.deepEqual(await page.locator('#comparison mark').allTextContents(), ['o', 'a']);
    assert.match(await page.locator('#family-action').textContent(), /Aspetta prima di pagare/);
    await page.locator('#education summary').click();
    assert.match(await page.locator('#education-text').textContent(), /Solo oggi/);
    assert.equal(await page.locator('#finding').getAttribute('data-status'), 'different');
    await page.locator('#research summary').click();
    assert.match(await page.locator('.study').innerText(), /Reclutamento non ancora iniziato/);
    assert.match(await page.locator('#research a').getAttribute('href'), /^https:\/\/euclinicaltrials\.eu\//);
    assert.equal(await page.getByRole('link', { name: '112' }).getAttribute('href'), 'tel:112');
  }, 320);
});

test('only an exact entry matches; absent and unavailable records stay distinct and clear the previous note', async () => {
  await withPractice(async page => {
    for (const [key, status, title] of [
      ['match', 'match', 'Indirizzo presente nel registro simulato'],
      ['missing', 'missing', 'Indirizzo non trovato nel registro simulato'],
      ['offline', 'offline', 'Registro simulato non disponibile']
    ]) {
      if (await page.locator('.case-picker').getAttribute('open') === null) await page.locator('.case-picker summary').click();
      await page.locator(`[data-case=${key}]`).click();
      assert.equal(await page.locator('#next').isVisible(), false);
      assert.equal(await page.inputValue('#note-text'), '');
      await page.locator('#show-register').click();
      assert.equal(await page.locator('#finding').getAttribute('data-status'), status);
      assert.equal(await page.locator('#result-title').textContent(), title);
      assert.match(await page.inputValue('#note-text'), /Nota di esercitazione/);
      await page.locator('#note summary').click();
      await page.fill('#note-text', 'My edited question');
    }
  }, 1280);
});

test('the note copies the edited text and still supports manual selection after clipboard denial', async () => {
  await withPractice(async page => {
    await page.locator('#show-register').click();
    await page.locator('#note summary').click();
    await page.fill('#note-text', 'Possiamo verificare questo indirizzo?');
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async value => { window.copiedForTest = value; }
    } }));
    await page.locator('#copy-note').click();
    assert.equal(await page.evaluate(() => window.copiedForTest), 'Possiamo verificare questo indirizzo?');
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async () => { throw new Error('Clipboard denied'); }
    } }));
    await page.locator('#copy-note').click();
    assert.match(await page.locator('#copy-feedback').textContent(), /Testo selezionato/);
    assert.equal(await page.locator('#note-text').evaluate(field => field.value.slice(field.selectionStart, field.selectionEnd)), 'Possiamo verificare questo indirizzo?');
    await page.locator('#reset-note').click();
    assert.match(await page.inputValue('#note-text'), /farmacia-porto\.example/);
  });
});

test('pasted fictional messages use only an exact address and never keep a stale result', async () => {
  await withPractice(async page => {
    await page.fill('#message-text', 'Papà mi chiede di verificare https://farmacia-porta.example/offerta.');
    await page.locator('#show-register').click();
    assert.equal(await page.locator('#finding').getAttribute('data-status'), 'match');
    await page.fill('#message-text', 'Apri https://farmacia-porto.example o farmacia-porta.example');
    assert.equal(await page.locator('#finding').isVisible(), false);
    assert.equal(await page.inputValue('#note-text'), '');
    await page.locator('#show-register').click();
    assert.match(await page.locator('#input-error').textContent(), /più di un indirizzo/);
    await page.fill('#message-text', 'Controlla https://www.iana.org/');
    await page.locator('#show-register').click();
    assert.equal(await page.locator('#finding').isVisible(), false);
    assert.match(await page.locator('#input-error a').getAttribute('href'), /^https:\/\/www\.salute\.gov\.it\//);
    await page.fill('#message-text', 'https://farmacia-nuova.example');
    await page.locator('#show-register').click();
    assert.equal(await page.locator('#finding').getAttribute('data-status'), 'missing');
  }, 390);
});

test('offline result playback starts and the family message can be copied', async () => {
  await withPractice(async page => {
    await page.locator('#show-register').click();
    const audio = page.waitForRequest(request => request.url().endsWith('/audio/different.m4a'));
    await page.locator('#listen-result').click();
    await audio;
    await page.waitForFunction(() => document.getElementById('listen-result').getAttribute('aria-pressed') === 'true');
    await page.locator('#listen-result').click();
    assert.equal(await page.locator('#listen-result').getAttribute('aria-pressed'), 'false');
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async value => { window.copiedForTest = value; }
    } }));
    await page.locator('#copy-family').click();
    assert.match(await page.evaluate(() => window.copiedForTest), /^Aspetta prima di pagare/);
  }, 390);
});

test('the offline publisher demo opens the seller case with all three addresses identical', async () => {
  const url = new URL('../../dist/palestra.html#source-check', import.meta.url).href;
  await withPractice(async page => {
    assert.equal(await page.locator('#main h1').textContent(), 'Posso fidarmi di questo link?');
    assert.equal(await page.locator('#main .domain').count(), 1);
    await page.getByRole('button', { name: 'Segui il contrassegno di verifica' }).click();
    assert.match(await page.locator('#main .receipt').textContent(), /Venditore · simulazione/);
    const addresses = await page.locator('#main .domain').allTextContents();
    assert.equal(addresses.length, 3);
    assert.equal(new Set(addresses).size, 1);
    await page.getByRole('button', { name: 'Rispondi a papà' }).click();
    await page.getByRole('button', { name: 'Con queste informazioni non posso verificare il venditore.' }).click();
    await page.getByRole('button', { name: 'È il venditore a pubblicare la propria conferma.' }).click();
    assert.equal(await page.locator('#main h1').textContent(), 'Puoi mostrare le prove a papà.');
    assert.match(await page.locator('#main .lead').textContent(), /negozio stesso.*autorità nazionale/);
    await page.getByRole('button', { name: 'Controlla nel registro simulato' }).click();
    assert.equal(await page.locator('#main h1').textContent(), 'Ora hai una fonte indipendente.');
    assert.deepEqual(await page.locator('#main .domain').allTextContents(), ['registro-nazionale.example', addresses[1], addresses[2]]);
    assert.match(await page.locator('#main .receipt').textContent(), /Autorità nazionale · simulazione/);
    await page.getByRole('button', { name: 'Prova un altro caso' }).click();
    assert.equal(await page.locator('#main h1').textContent(), 'Posso fidarmi di questo link?');
  }, 320, url);
});
