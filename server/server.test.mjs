// Unit tests for the server modules (no network, no API key needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicAddress, normaliseUrl, analyseHtml, domainAge, requestOnce, resetRdapBootstrap } from './inspect.mjs';
import http from 'node:http';
import { buildRequest, toFacts, extractFacts, FACTS_SCHEMA, ExtractionError } from './extract.mjs';
import { createLimiter } from './limits.mjs';

test('SSRF guard rejects private, loopback and special addresses', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '0.0.0.0', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1'])
    assert.equal(isPublicAddress(ip), false, ip);
  for (const ip of ['8.8.8.8', '151.101.1.1', '2a00:1450:4001::200e']) assert.equal(isPublicAddress(ip), true, ip);
});

test('only plain http(s) URLs on default ports with real hostnames are accepted', () => {
  assert.equal(normaliseUrl('farmacia.it').href, 'https://farmacia.it/');
  for (const bad of ['file:///etc/passwd', 'http://127.0.0.1/', 'http://localhost/', 'https://a.it:8443/', 'https://u:p@a.it/', 'javascript:alert(1)', 'ftp://a.it'])
    assert.equal(normaliseUrl(bad), null, bad);
});

test('genuine EU logo link to the Ministry is detected', () => {
  const html = `<html><title>Farmacia Rossi</title><body><a href="https://www.salute.gov.it/portale/temi/soggetti.jsp?id=123"><img src="/img/logo-comune.png" alt="Logo comune"></a>
    <p>Aggiungi al carrello · Tachipirina compresse</p><footer>P.IVA 01234567890</footer></body></html>`;
  const r = analyseHtml(html, 'https://farmaciarossi.it/');
  assert.equal(r.logoHost, 'www.salute.gov.it');
  assert.equal(r.title, 'Farmacia Rossi');
  assert.equal(r.sellsMedicines, true);
  assert.match(r.text, /P\.IVA 01234567890/);
});

test('a fake logo that links back to the shop is reported with its real target', () => {
  const html = `<a href="/verifica-ministero"><img src="/logo_ministero_salute.png" alt="Logo comune europeo"></a>`;
  const r = analyseHtml(html, 'https://farmacia-sicura24.shop/');
  assert.equal(r.logoHost, 'farmacia-sicura24.shop');
});

test('a page with no logo has no logo link', () => {
  assert.equal(analyseHtml('<a href="/cart">Carrello</a>', 'https://x.it/').logoHref, null);
});

test('domain age reads the RDAP registration event', async () => {
  const twoYears = new Date(Date.now() - 730 * 86_400_000).toISOString();
  const fake = async url => {
    assert.match(url, /^https:\/\/rdap\.nic\.it\/domain\/farmaciarossi\.it$/);
    return { ok: true, json: async () => ({ events: [{ eventAction: 'registration', eventDate: twoYears }] }) };
  };
  resetRdapBootstrap();
  const r = await domainAge('www.farmaciarossi.it', async (url, init) => url.includes('iana.org') ? { ok: false, status: 500 } : fake(url, init));
  assert.equal(r.days, 730);
  resetRdapBootstrap();
  assert.equal((await domainAge('x.com', async () => ({ ok: false, status: 404 }))).days, null);
});

test('the Claude request asks for facts with a strict schema and refusal fallbacks', () => {
  const req = buildRequest({ data: 'AAAA', mediaType: 'image/png', note: '' });
  assert.equal(req.model, 'claude-opus-5-5');
  assert.equal(req.fallbacks, 'default');
  assert.deepEqual(req.betas, ['server-side-fallback-2026-07-01']);
  assert.equal(req.output_config.format.type, 'json_schema');
  assert.equal(req.output_config.format.schema, FACTS_SCHEMA);
  assert.equal(req.messages[0].content[0].type, 'image');
  assert.match(req.system, /Do not judge legality/);
});

test('model output is normalised into engine facts', () => {
  const facts = toFacts({
    is_relevant: true, transcript: 'Mounjaro senza ricetta', domains: ['HTTPS://www.Shop.it/x'], products: ['Mounjaro'],
    phrases: [{ type: 'noRx', quote: 'senza ricetta' }, { type: 'bogus', quote: 'x' }], vat: ['IT 012 345 678 90', '123'],
    channel: 'marketplace', seller_name: 'Shop', price: '€350'
  });
  assert.deepEqual(facts.domains, ['shop.it']);
  assert.deepEqual(facts.vat, ['01234567890']);
  assert.deepEqual(facts.phrases, { noRx: 'senza ricetta' });
  assert.equal(facts.channel, 'messaging');
});

test('extractFacts parses the text block and surfaces refusals as errors', async () => {
  const ok = { beta: { messages: { create: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ is_relevant: true, transcript: 't', domains: [], products: ['Ozempic'], phrases: [], vat: [], channel: 'social', seller_name: '', price: '' }) }] }) } } };
  assert.deepEqual((await extractFacts(ok, { data: 'A', mediaType: 'image/png' })).products, ['Ozempic']);
  const refused = { beta: { messages: { create: async () => ({ stop_reason: 'refusal', content: [] }) } } };
  await assert.rejects(extractFacts(refused, { data: 'A', mediaType: 'image/png' }), e => e instanceof ExtractionError && e.code === 'refused');
});

test('rate limits are per client, and behind a proxy the client is the forwarded address', () => {
  let t = 0;
  const direct = createLimiter({ now: () => t });
  const proxied = createLimiter({ trustProxy: true, now: () => t });
  const req = (ip, forwarded) => ({ socket: { remoteAddress: ip }, headers: forwarded ? { 'x-forwarded-for': forwarded } : {} });
  // Without a proxy the header is ignored: a client cannot pick its own bucket.
  assert.equal(direct.clientIp(req('10.0.0.9', '1.2.3.4')), '10.0.0.9');
  assert.equal(proxied.clientIp(req('10.0.0.9', '192.0.2.10, 203.0.113.12')), '203.0.113.12');
  assert.equal(proxied.clientIp(req('10.0.0.9', '198.51.100.11, 203.0.113.12')), '203.0.113.12');
  assert.equal(proxied.clientIp(req('10.0.0.9', '192.0.2.10, invalid')), '10.0.0.9');
  assert.equal(proxied.clientIp(req('10.0.0.9', '2001:db8::2')), '2001:db8::2');
  assert.equal(proxied.clientIp(req('10.0.0.9')), '10.0.0.9');
  for (let i = 0; i < 3; i++) assert.equal(proxied.allowed('1.2.3.4', 'x', 3), true);
  assert.equal(proxied.allowed('1.2.3.4', 'x', 3), false, 'fourth request in the window is refused');
  assert.equal(proxied.allowed('5.6.7.8', 'x', 3), true, 'another person in the room still gets through');
  assert.equal(proxied.allowed('1.2.3.4', 'r', 3), true, 'buckets are separate');
  t += 11 * 60_000;
  assert.equal(proxied.allowed('1.2.3.4', 'x', 3), true, 'the window resets');
});

test('a real HTTP request goes to the pinned address (regression: lookup must honour opts.all)', async () => {
  const server = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end('<title>Farmacia</title><p>Aggiungi al carrello</p>'); });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  try {
    const url = new URL(`http://farmacia-esempio.example:${server.address().port}/`);
    const r = await requestOnce(url, { address: '127.0.0.1', family: 4 });
    assert.equal(r.status, 200);
    assert.match(r.html, /<title>Farmacia<\/title>/);
  } finally { server.close(); }
});

test('domain age uses the IANA bootstrap, falls back, and reports why it failed', async () => {
  resetRdapBootstrap();
  const seen = [];
  const fake = async url => {
    seen.push(url);
    if (url === 'https://data.iana.org/rdap/dns.json') return { ok: true, json: async () => ({ services: [[['it'], ['https://rdap.registry.example/it/']]] }) };
    if (url.startsWith('https://rdap.registry.example/')) throw new Error('down');
    if (url === 'https://rdap.nic.it/domain/shop.it') return { ok: true, json: async () => ({ events: [{ eventAction: 'registration', eventDate: '2020-01-01T00:00:00Z' }] }) };
    return { ok: false, status: 404 };
  };
  const it = await domainAge('www.shop.it', fake);
  assert.equal(it.created, '2020-01-01');
  assert.deepEqual(seen.slice(0, 3), ['https://data.iana.org/rdap/dns.json', 'https://rdap.registry.example/it/domain/shop.it', 'https://rdap.nic.it/domain/shop.it']);
  const com = await domainAge('shop.com', fake);
  assert.equal(com.status, 404);
  assert.ok(seen.includes('https://rdap.verisign.com/com/v1/domain/shop.com'));
  assert.equal((await domainAge('www.farmacia.roma.it', fake)).domain, 'farmacia.roma.it');
  assert.ok(seen.includes('https://rdap.nic.it/domain/farmacia.roma.it'));
  assert.equal((await domainAge('www.farmacia.co.uk', fake)).domain, 'farmacia.co.uk');
  assert.ok(seen.includes('https://rdap.org/domain/farmacia.co.uk'));
  assert.equal((await domainAge('esempio.github.io', () => assert.fail('Shared hosts should skip RDAP'))).error, 'shared-hosting');
  resetRdapBootstrap();
  assert.equal((await domainAge('x.it', async () => { throw new Error('boom'); })).error, 'network');
  resetRdapBootstrap();
});

test('the page text keeps the footer, where the VAT number usually is', () => {
  const html = '<body>' + '<p>prodotto</p>'.repeat(4000) + '<footer>P.IVA 17104311000</footer></body>';
  assert.match(analyseHtml(html, 'https://farmacialibia.it/').text, /17104311000/);
});

test('a local vision model (Ollama) is used without a key, and reads through the same facts contract', async () => {
  const { createReader } = await import('./reader.mjs');
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '```json\n{"is_relevant":true,"transcript":"Penna 5 mg senza ricetta 89 € www.dimagrisci-subito.example","domains":["www.dimagrisci-subito.example"],"products":["tirzepatide"],"phrases":[{"type":"noRx","quote":"senza ricetta"}],"vat":[],"channel":"social","seller_name":"","price":"89 €"}\n```' } }] }) };
  };
  const reader = createReader({ VISION_LOCAL_MODEL: 'qwen2.5vl:7b' }, { fetchImpl });
  assert.equal(reader.provider, 'local');
  const facts = await reader.read({ data: 'aGVsbG8=', mediaType: 'image/png' });
  assert.equal(calls[0].url, 'http://localhost:11434/v1/chat/completions');
  assert.equal(calls[0].headers.authorization, undefined);
  assert.equal(calls[0].body.model, 'qwen2.5vl:7b');
  assert.deepEqual(facts.domains, ['dimagrisci-subito.example']);
  assert.deepEqual(facts.products, ['tirzepatide']);
  assert.equal(facts.phrases.noRx, 'senza ricetta');
});
