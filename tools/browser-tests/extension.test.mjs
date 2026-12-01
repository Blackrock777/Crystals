import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { pickBadge, minimiseBadgeLink, buildInput } = require('../../extension/capture.js');
const { build } = await import('../build-extension.mjs');

const entry = (code, scheme = 'https') =>
  `${scheme}://www.salute.gov.it/LogoCommercioElettronico/CercaSitoEComm?useMode=getDettaglio&VOLID=${code}&utm=x`;
const origin = 'https://farmaciaporta.test';

test('the Ministry entry link wins over the shop\'s own header logo', () => {
  const picked = pickBadge([
    { href: origin + '/', label: 'logo-farmacia-porta.png' },
    { href: entry('P1'), label: 'bollino' }
  ], origin);
  assert.equal(picked.badge, 'https://www.salute.gov.it/LogoCommercioElettronico/CercaSitoEComm?VOLID=P1');
});

test('an http copy of the logo link is still read, and tracking parameters are dropped', () => {
  assert.match(pickBadge([{ href: entry('P1', 'http'), label: '' }], origin).badge, /^http:\/\/www\.salute\.gov\.it\/.*VOLID=P1$/);
  assert.doesNotMatch(minimiseBadgeLink(entry('P1')), /utm/);
});

test('a shop logo or a "blue-logo" image is never taken for the EU logo', () => {
  assert.deepEqual(pickBadge([{ href: origin + '/', label: 'logo farmacia porta' }], origin), {});
  assert.deepEqual(pickBadge([{ href: 'https://cdn.example/x', label: 'blue-logo.png' }], origin), {});
  assert.equal(pickBadge([{ href: 'https://altro.example/elenco', label: 'logo comune UE' }], origin).badge, 'https://altro.example');
});

test('two different Ministry entries on one page are ambiguous', () => {
  assert.deepEqual(pickBadge([{ href: entry('P1'), label: '' }, { href: entry('Q1'), label: '' }], origin), { ambiguous: true });
});

test('right-click targets become the right check', () => {
  const page = origin + '/prodotto';
  assert.deepEqual(buildInput({ selectionText: '  Amoxicillina 35 €  ' }, page, null), { text: 'Amoxicillina 35 €', source: 'selection', pageHost: 'farmaciaporta.test' });
  assert.deepEqual(buildInput({ linkUrl: 'https://farmaciaporto.test:8443/x?a=1' }, page, null), { site: 'farmaciaporto.test/x?a=1', source: 'link' });
  assert.equal(buildInput({ linkUrl: 'https://farmaciaporta.test@altro.example/' }, page, null).source, 'hiddenAddress');
  assert.deepEqual(buildInput({ mediaType: 'image', srcUrl: 'https://cdn.example/a.png' }, page, null), { site: 'farmaciaporta.test', source: 'image' });
  const read = buildInput({}, page, { origin, text: 'Testo', candidates: [{ href: entry('P1'), label: '' }] });
  assert.equal(read.source, 'page');
  assert.equal(read.badge, undefined, 'the EU logo is not read');
  assert.equal(read.capture, true);
  assert.equal(read.text, 'Testo');
  assert.equal(buildInput({}, page, { origin: 'https://altro.example', text: 'x', candidates: [] }).text, undefined);
  assert.equal(buildInput({}, 'chrome://extensions', null), null);
});

test('the package holds only the check, with no holders, VAT numbers or inline scripts', async () => {
  const { files, bytes, out } = await build();
  // The per-pack AIC index (2 MB) is the largest file; OCR, server and legacy pages stay out.
  assert.ok(bytes < 4.5e6, `package is ${bytes} bytes`);
  for (const forbidden of [/^server\//, /^ocr\//, /checker/, /packs\.json/, /sellers\.json/, /pharmacies-geo/, /shortages/, /telegram/]) {
    assert.ok(!files.some(f => forbidden.test(f)), String(forbidden));
  }
  const manifest = JSON.parse(await readFile(out + '/manifest.json', 'utf8'));
  assert.deepEqual(manifest.permissions.sort(), ['activeTab', 'contextMenus', 'scripting', 'storage']);
  assert.equal(manifest.host_permissions, undefined);
  const medicines = JSON.parse(await readFile(out + '/data/medicines.json', 'utf8'));
  assert.equal(medicines.holders, undefined);
  assert.ok(medicines.names.every(row => row.length === 4));
  const register = JSON.parse(await readFile(out + '/data/register.json', 'utf8'));
  assert.ok(register.entries.every(e => !('vat' in e) && !('legalName' in e)));
});

test('a page with both the human and the veterinary Ministry logo has one badge', () => {
  const site = 'https://www.farmaciaitalia.it';
  const picked = pickBadge([
    { href: site + '/', label: 'logo farmacia italia' },
    { href: 'https://www.salute.gov.it/portale/temi/p2_6.jsp?lingua=italiano&id=4402&area=farmaci&menu=online&VOLID=F14473', label: '' },
    { href: 'https://www.salute.gov.it/portale/medicinaliVeterinari/include/soggettoAutorizzatoVenditaOnlineFarmaciVeterinariMDS.jsp?VOLID=F14473', label: '' }
  ], site);
  assert.match(picked.badge, /^https:\/\/www\.salute\.gov\.it\/portale\/temi\/p2_6\.jsp\?VOLID=F14473$/);
});

test('a right-clicked Google ad is checked at the shop it advertises', () => {
  const page = 'https://www.google.com/search?q=ozempic';
  const ad = 'https://www.google.com/aclk?sa=L&ai=DChsSEwj&ase=2&gclid=x';
  const origin = 'https://www.google.com';
  assert.deepEqual(buildInput({ linkUrl: ad }, page, { origin, card: { destination: 'https://www.shop-farmaci.test/ozempic?utm=1', text: '' } }),
    { site: 'www.shop-farmaci.test/ozempic?utm=1', source: 'adCard' });
  assert.deepEqual(buildInput({ linkUrl: ad }, page, { origin, card: { destination: '', text: 'Sponsorizzato\nshop-farmaci.test\nOzempic 0,25 mg a 89 €' } }),
    { text: 'Sponsorizzato\nshop-farmaci.test\nOzempic 0,25 mg a 89 €', source: 'adCard' });
  assert.equal(buildInput({ linkUrl: ad }, page, null).source, 'link');
  // A card read on another page is never trusted.
  assert.equal(buildInput({ linkUrl: ad }, page, { origin: 'https://altro.test', card: { destination: 'https://x.test/' } }).source, 'link');
});
