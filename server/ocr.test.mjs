// Real server-side OCR on the OCR fixtures (no network, no key).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFactsOnServer, stopOcr } from './ocr.mjs';
import { checkFacts } from './check.mjs';
import { createTelegramBot } from './telegram.mjs';
import { nearestPharmacies, shortageFor } from './check.mjs';

after(() => stopOcr());
const fixture = async name => (await readFile(new URL(`../tools/test-fixtures/ocr/${name}`, import.meta.url))).toString('base64');
const check = facts => checkFacts(facts, { inspect: async () => { throw new Error('offline'); } });

test('server OCR reads the fixtures; a prescription medicine offered for sale is red', async () => {
  // A price two lines below the product name is still that product's price (shop cards and
  // chat bubbles split them), so these offers are red. The research peptide stays a warning
  // in this legacy checker.
  const expected = {
    'chat-papa-mounjaro.png': [/MOUNJARO/, /SENZA RICETTA/i, 'prescription', 'red', 'fail'],
    'shop-retatrutide-research-use.png': [/Retatrutide/, /research use only/i, 'unauthorised', 'amber', 'warn'],
    'shop-wegovy-no-prescription.png': [/Wegovy/, /11111111111/, 'prescription', 'red', 'fail']
  };
  for (const [name, [a, b, signal, verdict, status]] of Object.entries(expected)) {
    const facts = await readFactsOnServer({ data: await fixture(name), mediaType: 'image/png' });
    assert.match(facts.transcript, a, name);
    assert.match(facts.transcript, b, name);
    const result = await check(facts);
    assert.equal(result.verdict, verdict, name);
    assert.ok(result.checks.some(c => c.id === signal && c.status === status), name);
  }
});

test('the bot reads a screenshot with server OCR when no AI is configured', async () => {
  const png = Buffer.from(await fixture('shop-retatrutide-research-use.png'), 'base64');
  const sent = [];
  const fetchImpl = async (url, init) => {
    if (url.includes('/file/bot')) return { ok: true, arrayBuffer: async () => png.buffer.slice(png.byteOffset, png.byteOffset + png.length) };
    const method = url.split('/').pop();
    if (method === 'sendMessage') sent.push(JSON.parse(init.body));
    return { ok: true, json: async () => ({ ok: true, result: method === 'getFile' ? { file_path: 'p.png' } : true }) };
  };
  const bot = createTelegramBot({ token: 'T:1', check, read: readFactsOnServer, nearest: nearestPharmacies, shortageFor, fetchImpl, log: {} });
  await bot.handleUpdate({ update_id: 1, message: { chat: { id: 5, type: 'private' }, from: { language_code: 'it' }, photo: [{ file_id: 'x', width: 900, height: 600 }] } });
  assert.match(sent[0].text, /^🟡 <b>Fermati e verifica<\/b>/);
  assert.match(sent[0].text, /Retatrutide: non autorizzato in Italia/);
});
