// Telegram bot, free AI provider and reader selection, with fake APIs (no network).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTelegramBot, messageText, formatResult } from './telegram.mjs';
import { checkFacts, nearestPharmacies, shortageFor, checkPackFacts, wantsPackCheck } from './check.mjs';
import { extractFactsOpenRouter, parseJsonLoose, buildOpenRouterRequest } from './extract-openrouter.mjs';
import { createReader } from './reader.mjs';
import { ExtractionError } from './extract.mjs';

const noInspect = async () => { throw new Error('offline'); };
const check = facts => checkFacts(facts, { inspect: noInspect });

function fakeTelegram() {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const method = url.split('/').pop();
    const body = init?.body ? JSON.parse(init.body) : null;
    calls.push({ url, method, body });
    if (url.includes('/file/bot')) return { ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
    const result = method === 'getFile' ? { file_path: 'photos/a.jpg' } : true;
    return { ok: true, status: 200, json: async () => ({ ok: true, result }) };
  };
  return { calls, fetchImpl, sent: () => calls.filter(c => c.method === 'sendMessage').map(c => c.body) };
}
const message = (extra, lang = 'it') => ({ update_id: 1, message: { message_id: 1, chat: { id: 42, type: 'private' }, from: { id: 7, language_code: lang }, ...extra } });

function makeBot(overrides = {}) {
  const tg = fakeTelegram();
  const bot = createTelegramBot({ token: 'TEST:TOKEN', check, read: null, nearest: nearestPharmacies, shortageFor, checkPack: checkPackFacts, wantsPack: wantsPackCheck,
    fetchImpl: tg.fetchImpl, log: {}, ...overrides });
  return { bot, tg };
}

test('bot: /start explains itself and offers the location button', async () => {
  const { bot, tg } = makeBot();
  await bot.handleUpdate(message({ text: '/start' }));
  const [m] = tg.sent();
  assert.match(m.text, /Secondo Clic/);
  assert.equal(m.reply_markup.keyboard[0][0].request_location, true);
});

test('bot: unknown commands get the explanation, not a check', async () => {
  const { bot, tg } = makeBot();
  await bot.handleUpdate(message({ text: '/setname' }));
  assert.match(tg.sent()[0].text, /Secondo Clic/);
});

test('bot: a forwarded scam gets a red verdict with sources, reply and safe route', async () => {
  const { bot, tg } = makeBot();
  await bot.handleUpdate(message({ text: 'MOUNJARO 5 mg penna SENZA RICETTA, scrivimi su Telegram', forward_origin: { type: 'channel', chat: { username: 'slim_shop_it' } } }));
  const [m] = tg.sent();
  assert.match(m.text, /^🔴 <b>Non comprare<\/b>/);
  assert.match(m.text, /Mounjaro: serve la ricetta/);
  assert.match(m.text, /<a href="https:\/\/medicinali\.aifa\.gov\.it\/">Fonte: AIFA/);
  assert.match(m.text, /🧭 <b>Cosa fare adesso<\/b>/);
  assert.ok(m.text.indexOf('Cosa fare adesso') < m.text.indexOf('Le prove'));
  assert.ok(m.text.length < 1800, String(m.text.length));
  assert.match(m.text, /Rispondi a papà/);
  assert.equal(m.parse_mode, 'HTML');
  assert.ok(m.text.length <= 4096);
});

test('bot: English users get English, hidden links count, registered pharmacy is green', async () => {
  const { bot, tg } = makeBot();
  await bot.handleUpdate(message({ text: 'Moment 200 mg 24 tablets, this shop', entities: [{ type: 'text_link', offset: 31, length: 4, url: 'https://www.farmacialibia.it/moment' }] }, 'en'));
  const [m] = tg.sent();
  assert.match(m.text, /^🟢 <b>Official checks add up<\/b>/);
  assert.match(m.text, /farmacialibia\.it is on the Ministry list/);
  assert.match(m.text, /VOLID=F9204/);
});

test('bot: a location returns the five nearest pharmacies from open data', async () => {
  const { bot, tg } = makeBot();
  await bot.handleUpdate(message({ location: { latitude: 41.9028, longitude: 12.4964 } }));
  const [m] = tg.sent();
  assert.equal((m.text.match(/^• /gm) || []).length, 5);
  assert.match(m.text, /\(RM\)/);
  assert.match(m.text, /openstreetmap\.org/);
});

test('bot: a screenshot without an AI reader asks for text instead', async () => {
  const { bot, tg } = makeBot();
  await bot.handleUpdate(message({ photo: [{ file_id: 'a', width: 100, height: 100 }] }));
  assert.match(tg.sent()[0].text, /incolla il testo o il link/i);
});

test('bot: a screenshot with an AI reader is read and checked', async () => {
  let got;
  const read = async input => { got = input; return { transcript: 'Retatrutide 10 mg research use only 120 euro', domains: [], products: ['Retatrutide'], phrases: { researchUse: 'research use only' }, vat: [], channel: 'website' }; };
  const { bot, tg } = makeBot({ read });
  await bot.handleUpdate(message({ photo: [{ file_id: 'small', width: 90, height: 90 }, { file_id: 'big', width: 1280, height: 960, file_size: 99999 }] }));
  assert.equal(got.mediaType, 'image/jpeg');
  assert.ok(tg.calls.some(c => c.method === 'getFile' && c.body.file_id === 'big'));
  assert.match(tg.sent()[0].text, /Retatrutide: non autorizzato in Italia/);
});

test('bot: group chats are ignored and the webhook secret is required', async () => {
  const { bot, tg } = makeBot();
  await bot.handleUpdate({ update_id: 2, message: { chat: { id: -1, type: 'group' }, text: 'Mounjaro senza ricetta' } });
  assert.equal(tg.sent().length, 0);
  assert.equal(bot.verify(bot.secret), true);
  assert.equal(bot.verify('nope'), false);
  assert.ok(!bot.secret.includes('TOKEN'));
});

test('message text keeps hidden links and the forwarding channel', () => {
  assert.equal(messageText({ text: 'offerta qui', entities: [{ type: 'text_link', url: 'https://x.example/a' }], forward_origin: { chat: { username: 'chan' } } }), 'offerta qui\nhttps://x.example/a\nt.me/chan');
});

test('formatResult escapes HTML from user content', async () => {
  const r = await check({ text: 'Mounjaro <script>alert(1)</script> senza ricetta' });
  const { text } = formatResult(r, 'it', {});
  assert.ok(!text.includes('<script>'));
});

test('OpenRouter: request carries the image, schema and model; lenient JSON is parsed', async () => {
  const req = buildOpenRouterRequest({ data: 'AAAA', mediaType: 'image/png' }, 'vendor/vision-model:free');
  assert.equal(req.model, 'vendor/vision-model:free');
  assert.match(req.messages[1].content[1].image_url.url, /^data:image\/png;base64,AAAA/);
  assert.match(req.messages[0].content, /JSON Schema/);
  assert.deepEqual(parseJsonLoose('Here you go:\n```json\n{"a":1}\n```'), { a: 1 });
  const fetchImpl = async (url, init) => {
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(init.headers.authorization, 'Bearer sk-or-test');
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '```json\n{"is_relevant":true,"transcript":"Ozempic 1mg","domains":[],"products":["Ozempic"],"phrases":[],"vat":[],"channel":"social","seller_name":"","price":""}\n```' } }] }) };
  };
  const facts = await extractFactsOpenRouter({ data: 'A', mediaType: 'image/png' }, { apiKey: 'sk-or-test', model: 'm', fetchImpl });
  assert.deepEqual(facts.products, ['Ozempic']);
  assert.equal(facts.channel, 'social');
});

test('OpenRouter: errors map to clear codes', async () => {
  for (const [status, code] of [[401, 'config'], [402, 'config'], [429, 'busy'], [500, 'upstream']]) {
    const fetchImpl = async () => ({ ok: false, status, json: async () => ({}) });
    await assert.rejects(extractFactsOpenRouter({ data: 'A', mediaType: 'image/png' }, { apiKey: 'k', model: 'm', fetchImpl }), e => e instanceof ExtractionError && e.code === code, String(status));
  }
});

test('reader selection: Claude first, then OpenRouter, else none', () => {
  assert.equal(createReader({ OPENROUTER_API_KEY: 'k', OPENROUTER_MODEL: 'm' }).provider, 'openrouter');
  assert.equal(createReader({ OPENROUTER_API_KEY: 'k' }).provider, null);
  assert.equal(createReader({}).provider, null);
  assert.equal(createReader({ ANTHROPIC_API_KEY: 'x', OPENROUTER_API_KEY: 'k', OPENROUTER_MODEL: 'm' }).provider, 'claude');
});

test('bot: a research substance leads to professional advice and location only returns pharmacies', async () => {
  const { bot, tg } = makeBot();
  await bot.handleUpdate(message({ text: 'Reta 10 mg for research use only, pagamento in crypto' }));
  const [m] = tg.sent();
  assert.match(m.text, /^🟡 <b>Fermati e verifica<\/b>/);
  assert.match(m.text, /chiedi al medico o al farmacista/);
  assert.doesNotMatch(m.text, /Lilly|clinicaltrials|NCT\d+/i);
  await bot.handleUpdate(message({ location: { latitude: 45.46, longitude: 9.19 } }));
  assert.match(tg.sent()[1].text, /Le farmacie più vicine/);
  assert.doesNotMatch(tg.sent()[1].text, /studi clinici/i);
});

test('bot: a plain question with no offer gets no trials', async () => {
  const { bot, tg } = makeBot();
  await bot.handleUpdate(message({ text: 'Tachipirina 1000 si può comprare online?' }));
  assert.doesNotMatch(tg.sent()[0].text, /🧪/);
});

test('bot: "mi è arrivato" with a US pen gets the pack check and what to do now', async () => {
  const { bot, tg } = makeBot();
  await bot.handleUpdate(message({ text: 'Mi è arrivato questo, è buono? Zepbound tirzepatide NDC 0002-2495-80' }));
  const [m] = tg.sent();
  assert.match(m.text, /^🟡 <b>Non riesco a confermarlo<\/b>/);
  assert.match(m.text, /Cosa fare adesso/);
  assert.match(m.text, /112/);
});

test('bot: an AIC code alone is looked up among authorised packs', async () => {
  const { bot, tg } = makeBot();
  await bot.handleUpdate(message({ text: 'AIC 050357058' }));
  assert.match(tg.sent()[0].text, /Codice registrato in Italia[\s\S]*Mounjaro 5 mg · 4 penne/);
});
