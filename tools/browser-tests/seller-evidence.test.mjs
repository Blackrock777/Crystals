import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { checkSeller, sellerAddress, directory } = require('../../dist/seller-evidence.js');
const register = { built: '2026-11-29', entries: [
  { domain: 'farmaciaporta.test', code: 'P1', codes: ['P1', 'P2'] },
  { domain: 'farmaciaporto.test', code: 'Q1' }
] };
const entry = (code, host = 'www.salute.gov.it') =>
  `https://${host}/LogoCommercioElettronico/CercaSitoEComm?useMode=getDettaglio&VOLID=${code}`;
const check = (seller, badge, data = register) => checkSeller({ seller, badge, register: data });

test('the badge and exact registered seller must identify the same entry', () => {
  const matching = check('https://www.farmaciaporta.test/offer', entry('P2'));
  assert.equal(matching.listing, 'listed');
  assert.equal(matching.badgeState, 'matching');
  assert.deepEqual(matching.entryHosts, ['farmaciaporta.test']);
  const crossed = check('farmaciaporto.test', entry('P1'));
  assert.equal(crossed.listing, 'listed');
  assert.equal(crossed.badgeState, 'different');
  assert.deepEqual(crossed.entryHosts, ['farmaciaporta.test']);
  const subdomain = check('shop.farmaciaporta.test', entry('P1'));
  assert.equal(subdomain.listing, 'missing');
  assert.equal(subdomain.badgeState, 'different');
  assert.equal(subdomain.officialUrl, directory);
});

test('a government homepage, unknown entry code and missing snapshot stay unverified', () => {
  assert.equal(check('farmaciaporta.test', 'https://www.salute.gov.it/').badgeState, 'noEntry');
  assert.equal(check('farmaciaporta.test', entry('P1&VOLID=Q1')).badgeState, 'noEntry');
  assert.equal(check('farmaciaporta.test', entry('P1&useMode=')).badgeState, 'noEntry');
  assert.equal(check('farmaciaporta.test', entry('NEWMISSING')).badgeState, 'unknownEntry');
  assert.equal(check('farmaciaporta.test', entry('P1', 'salute.gov.it.example')).badgeState, 'otherSource');
  assert.equal(check('farmaciaporta.test', entry('P1'), null).listing, 'unavailable');
  assert.equal(check('farmaciaporta.test', entry('P1'), null).badgeState, 'unknownEntry');
});

test('a forwarded message can contain one seller, while credentials and multiple hosts require clarification', () => {
  assert.deepEqual(sellerAddress('Papà dice: https://farmaciaporta.test/offer!'), { host: 'farmaciaporta.test' });
  assert.equal(sellerAddress('https://farmaciaporta.test@farmaciaporto.test/').error, 'invalid');
  assert.equal(sellerAddress('https://farmaciaporta.test e https://farmaciaporto.test').error, 'multiple');
});

test('a different opened address scopes the badge evidence to that destination', () => {
  const result = checkSeller({
    seller: 'farmaciaporto.test', opened: 'https://farmaciaporta.test/buy', badge: entry('P1'), register
  });
  assert.equal(result.host, 'farmaciaporto.test');
  assert.equal(result.openedHost, 'farmaciaporta.test');
  assert.equal(result.destinationChanged, true);
  assert.equal(result.badgeState, 'matching');
  assert.deepEqual(result.entryHosts, ['farmaciaporta.test']);
  assert.equal(result.officialUrl, entry('P1'));
  const same = checkSeller({ seller: 'farmaciaporta.test', opened: 'www.farmaciaporta.test', badge: entry('P1'), register });
  assert.equal(same.destinationChanged, false);
  assert.equal(checkSeller({ seller: 'farmaciaporta.test', opened: 'https://farmaciaporta.test:8443/', register }).field, 'opened');
});
