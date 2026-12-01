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
  assert.equal(check('farmaciaporta.test', 'https://www.salute.gov.it/portale/temi/p2_6.jsp?id=4402').badgeState, 'noEntry');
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

const { checkOffer } = require('../../dist/seller-evidence.js');
const medicines = require('../../dist/data/medicines.json');
const prescriptionOffer = 'Amoxicillina 500 mg, 35 € senza ricetta.';
const medicineQuestion = 'Serve la ricetta per amoxicillina 500 mg?';
const sameSite = { seller: 'farmaciaporta.test', badge: entry('P1'), register, medicines };

test('one engine combines medicine restrictions and seller evidence with separate warnings', () => {
  const cases = [
    ['matching seller and badge', sameSite, 'green'],
    ['matching seller with sales pressure', { ...sameSite, offerText: 'Solo oggi, paghi in crypto.' }, 'green'],
    ['matching badge and explicit prescription offer', { ...sameSite, offerText: prescriptionOffer }, 'red'],
    ['an exact registered address without a logo link', { ...sameSite, badge: '' }, 'green'],
    ['a logo leading elsewhere changes nothing: the address decides', { ...sameSite, badge: 'https://altro.test/logo' }, 'green'],
    ['a logo copied from another seller changes nothing: the address decides', { ...sameSite, badge: entry('Q1') }, 'green'],
    ['same name plus a shop suffix imitates a listed seller', { ...sameSite, seller: 'farmaciaporta-shop.test', badge: '' }, 'red'],
    ['not in the dated register', { ...sameSite, seller: 'farmaciapiana.test', badge: '' }, 'red'],
    ['destination changed to another listed seller', { ...sameSite, opened: 'farmaciaporto.test', badge: entry('Q1') }, 'amber'],
    ['a changed destination to another listed seller', { ...sameSite, opened: 'farmaciaporto.test', badge: entry('P1') }, 'amber'],
    ['a question about a prescription medicine gets the same answer', { seller: medicineQuestion, medicines }, 'red'],
    ['a prescription medicine gets the same answer even in a retold purchase', { seller: 'Ho pagato amoxicillina 500 mg 35 € in farmacia.', medicines }, 'red'],
    ['offer text without website', { offerText: prescriptionOffer, medicines }, 'red'],
    ['offer text and missing medicine data', { ...sameSite, offerText: prescriptionOffer, medicines: null }, 'amber'],
    ['signals without medicine or seller', { offerText: 'Solo oggi, paghi in crypto.', medicines }, 'info'],
    ['missing register', { ...sameSite, register: null }, 'amber']
  ];
  for (const [label, input, verdict] of cases) assert.equal(checkOffer(input).verdict, verdict, label);
  const lookalike = checkOffer(cases.find(([label]) => /shop suffix/.test(label))[1]);
  assert.match(lookalike.reason, /imita/);
  assert.match(lookalike.action, /farmaciaporta\.test/);
  const warning = checkOffer(cases[1][1]);
  assert.ok(warning.signals.length > 0);
  assert.equal(warning.reportEmail, null);
  const offer = checkOffer({ ...sameSite, offerText: prescriptionOffer + ' Codice cliente 3123.' });
  assert.equal(offer.reportEmail.to, 'qualita.prodotti@pec.aifa.gov.it');
  assert.equal(checkOffer({ ...sameSite, seller: 'farmaciapiana.test', badge: '' }).reportEmail, null, 'absence from the list alone prepares no report');
  assert.ok(checkOffer({ ...sameSite, seller: 'farmaciaporta-shop.test', badge: '' }).reportEmail, 'an imitation does');
  assert.equal(checkOffer(sameSite).reportEmail, null);
  assert.doesNotMatch(offer.reportEmail.body + offer.familyMessage, /Codice cliente/);
  assert.match(offer.familyMessage, /porta|AIFA/);
});

test('a legal non-prescription medicine with a price is never red', () => {
  for (const offerText of ['Cetirizina 10 mg 7 compresse\n3,90 €', 'Cetirizina dicloridrato 10 mg, 4 € spedizione gratis', 'Ibuprofene 200 mg 12 compresse 3,50 €']) {
    const result = checkOffer({ offerText, medicines });
    assert.notEqual(result.verdict, 'red', offerText);
    assert.ok(result.checks.every(check => check.status !== 'fail'), offerText);
  }
});

test('a prescription medicine and its price on separate lines of a shop page is an offer', () => {
  const page = 'Amoxicillina 1 g 12 compresse\n€ 12,90\nAggiungi al carrello';
  assert.equal(checkOffer({ offerText: page, medicines, capture: true }).verdict, 'red');
});

test('a review saying "ho comprato" does not cancel red on a captured page, only in a retold message', () => {
  const page = 'Amoxicillina 1 g\n€ 12\nRecensioni: ho comprato e mi è arrivato presto';
  assert.equal(checkOffer({ offerText: page, medicines, capture: true }).verdict, 'red');
  assert.equal(checkOffer({ seller: 'Ho pagato amoxicillina 500 mg 35 € in farmacia.', medicines }).verdict, 'red');
});

test('findings name the active ingredient, never a trade name', () => {
  const brands = [...new Set(medicines.names.map(([key]) => key))].filter(key => !medicines.ingredients.some(([i]) => i === key));
  const result = checkOffer({ offerText: 'Augmentin 1 g compresse 19 euro senza ricetta', medicines });
  assert.equal(result.verdict, 'red');
  const shown = [result.reason, result.action, result.familyMessage, result.pharmacistNote, ...result.checks.map(c => c.title)].join(' ').toLowerCase();
  assert.ok(!shown.includes('augmentin'));
  assert.ok(brands.length > 1000);
});

test('signals are listed but never decide the colour', () => {
  const pressure = 'Solo oggi! Spedizione discreta, paghi in crypto, risultati miracolosi.';
  const listed = checkOffer({ ...sameSite, offerText: pressure });
  assert.equal(listed.verdict, 'green');
  assert.ok(listed.signals.length >= 3);
  assert.equal(checkOffer({ offerText: pressure, medicines }).verdict, 'info');
});

test('homoglyph and http badge copies are caught', () => {
  const data = { built: '2026-11-29', entries: [{ domain: 'farmaciaporta.test', code: 'P1' }, { domain: 'farmaciaporto.test', code: 'Q1' }] };
  const homoglyph = checkSeller({ seller: 'xn--farmaciaport-89j.test', register: data });
  assert.equal(homoglyph.similar?.strong, true);
  assert.equal(homoglyph.similar?.homoglyph, true);
  const httpCopy = checkSeller({ seller: 'farmaciaporto.test', badge: entry('P1').replace('https:', 'http:'), register: data });
  assert.equal(httpCopy.badgeState, 'different');
});

test('results come in English on request; the pharmacist note and AIFA report stay Italian', () => {
  const en = checkOffer({ offerText: prescriptionOffer, medicines, lang: 'en' });
  const it = checkOffer({ offerText: prescriptionOffer, medicines });
  assert.equal(en.verdict, it.verdict);
  assert.equal(en.reason, 'This medicine is sold only with a prescription');
  assert.match(en.action, /cannot be bought online/);
  assert.match(en.checks[0].title, /active ingredient: amoxicillina\) can only be bought with a doctor’s prescription/);
  assert.match(en.familyMessage, /^I checked the offer/);
  assert.equal(en.pharmacistNote, it.pharmacistNote);
  assert.equal(en.reportEmail.body, it.reportEmail.body);
  const site = checkOffer({ ...sameSite, offerText: 'Solo oggi, paghi in crypto.', lang: 'en' });
  assert.equal(site.reason, 'The site is on the Ministry register');
  assert.ok(site.signals.every(s => /^[A-Z]/.test(s) && !/[àèìòù]/.test(s)), site.signals.join(' | '));
});

test('every interface string exists in both languages', () => {
  const { STRINGS } = require('../../dist/i18n.js');
  assert.deepEqual(Object.keys(STRINGS.en).sort(), Object.keys(STRINGS.it).sort());
  for (const lang of ['it', 'en']) for (const [key, text] of Object.entries(STRINGS[lang])) assert.ok(text.trim(), `${lang} ${key}`);
});

test('a link copied from Google, Facebook or Outlook is checked at its real destination', () => {
  const real = encodeURIComponent('https://www.farmaciaporta.test/offer');
  for (const wrapped of [
    `https://www.google.com/url?sa=t&url=${real}&usg=x`,
    `https://www.google.it/url?q=${real}`,
    `https://l.facebook.com/l.php?u=${real}&h=x`,
    `https://eur01.safelinks.protection.outlook.com/?url=${real}&data=x`,
    `Guarda qui https://l.instagram.com/?u=${real}`
  ]) {
    const site = checkSeller({ seller: wrapped, register });
    assert.equal(site.host, 'www.farmaciaporta.test', wrapped);
    assert.equal(site.listing, 'listed', wrapped);
    assert.ok(site.via, wrapped);
  }
});

test('search engines, social networks, chats and shorteners are not judged as sellers', () => {
  const cases = [['https://www.google.com', 'search'], ['google.it/search?q=farmacia', 'search'], ['https://www.facebook.com/somepage', 'social'],
    ['wa.me/393331234567', 'messaging'], ['https://bit.ly/abc', 'shortener'], ['https://www.bing.com', 'search']];
  for (const [seller, platform] of cases) {
    const result = checkOffer({ seller, register, medicines });
    assert.equal(result.site.platform, platform, seller);
    assert.equal(result.verdict, 'amber', seller);
    assert.equal(result.reportEmail, null, seller);
  }
  // A prescription medicine offered on a social network is still red.
  assert.equal(checkOffer({ seller: 'https://www.instagram.com/x ' + prescriptionOffer, register, medicines }).verdict, 'red');
});

test('the real logo links of a listed pharmacy, human and veterinary, give green', () => {
  const real = require('../../dist/data/register.json');
  const human = 'https://www.salute.gov.it/portale/temi/p2_6.jsp?lingua=italiano&id=4402&area=farmaci&menu=online&VOLID=F14473';
  const vet = 'https://www.salute.gov.it/portale/medicinaliVeterinari/include/soggettoAutorizzatoVenditaOnlineFarmaciVeterinariMDS.jsp?VOLID=F14473';
  for (const badge of [human, vet, '']) {
    const result = checkOffer({ seller: 'https://www.farmaciaitalia.it/', badge, register: real });
    assert.equal(result.verdict, 'green', badge || 'no logo link');
  }
  assert.equal(checkSeller({ seller: 'farmaciaitalia.it', badge: human, register: real }).badgeState, 'matching');
});

test('a selected search result is checked with the seller address inside it', () => {
  const real = require('../../dist/data/register.json');
  const result = checkOffer({ offerText: 'Ozempic 1pen d+4aghi 0.25mg  Shop https://www.farmacia-nebbia-online.test › Oz...', register: real, medicines });
  assert.equal(result.site.host, 'www.farmacia-nebbia-online.test');
  assert.equal(result.siteFromText, true);
  assert.equal(result.verdict, 'red');
  assert.match(result.reason, /non è nell’elenco ufficiale/);
  // A Google address in the text is not taken for the seller.
  assert.equal(checkOffer({ offerText: 'Ozempic https://www.google.com/search?q=ozempic', register: real, medicines }).site, null);
});

test('every result says what was found in plain words', () => {
  const plain = input => checkOffer({ medicines, register, ...input });
  assert.equal(plain({ offerText: 'Ozempic 0,25 mg penna' }).reason, 'Questo medicinale si vende solo con la ricetta');
  assert.equal(plain({ offerText: 'Paracetamolo 500 mg 20 compresse 4 €' }).reason, 'Questo medicinale non richiede la ricetta');
  assert.equal(plain({ offerText: 'ciao come stai' }).reason, 'Non abbiamo trovato niente da controllare');
});

test('a Google ad link without its destination says the seller is hidden', () => {
  const result = checkOffer({ seller: 'https://www.google.com/aclk?sa=L&ai=DChsSEwj&ase=2&gclid=Cj0', register, medicines });
  assert.equal(result.site.platform, 'ad');
  assert.equal(result.verdict, 'amber');
  assert.match(result.reason, /annuncio di Google/);
  const withDestination = checkSeller({ seller: 'https://www.googleadservices.com/pagead/aclk?sa=L&adurl=' + encodeURIComponent('https://www.farmaciaporta.test/x'), register });
  assert.equal(withDestination.host, 'www.farmaciaporta.test');
  assert.equal(withDestination.listing, 'listed');
  // The text of an ad card, with the shop's address, is checked like a selection.
  const card = checkOffer({ offerText: 'Sponsorizzato\nwww.farmacia-nebbia-online.test\nAmoxicillina 1 g a 19 €', register, medicines });
  assert.equal(card.site.host, 'www.farmacia-nebbia-online.test');
  assert.equal(card.verdict, 'red');
});

test('no trade name ever appears in a result, a message, a note or a report', () => {
  const real = require('../../dist/data/register.json');
  const ingredientWords = new Set(medicines.ingredients.flatMap(([key]) => key.split(' ')));
  const brands = [...new Set(medicines.names.map(([key]) => key))]
    .filter(key => /^[a-z]{6,}$/.test(key) && !ingredientWords.has(key));
  const step = Math.max(1, Math.floor(brands.length / 300));
  const sample = brands.filter((_, i) => i % step === 0).slice(0, 300);
  assert.ok(sample.length >= 250, `sample of ${sample.length} from ${brands.length}`);
  for (const brand of sample) {
    for (const lang of ['it', 'en']) {
      const result = checkOffer({ seller: `${brand} 10 mg 20 compresse 19 € senza ricetta www.offerte-salute.example`, products: [brand], register: real, medicines, lang });
      const shown = [result.reason, result.action, result.danger, result.familyMessage, result.pharmacistNote,
        result.reportEmail?.subject, result.reportEmail?.body, ...result.checks.map(c => c.title), ...result.signals].join(' ').toLowerCase();
      assert.ok(!new RegExp(`\\b${brand}\\b`).test(shown), `${brand} (${lang}) appears in: ${shown.slice(0, 200)}`);
    }
  }
});

test('names from a screenshot join the check, and a short question with a medicine name is understood', () => {
  const real = require('../../dist/data/register.json');
  const fromShot = checkOffer({ seller: 'www.slim-shop.example', products: ['tirzepatide'], register: real, medicines });
  assert.equal(fromShot.verdict, 'red');
  assert.match(fromShot.checks[0].title, /tirzepatide/);
  const question = checkOffer({ seller: 'serve la ricetta per la tachipirina?', register: real, medicines });
  assert.notEqual(question.reason, 'Non abbiamo trovato niente da controllare');
  assert.equal(checkOffer({ seller: 'ciao', register: real, medicines }).verdict, 'info');
  assert.equal(checkOffer({ offerText: 'R3TA 10 mg 119 € for research use only', register: real, medicines }).verdict, 'red');
});

test('prescription status is decided per pack: AIC code, strength and pack size (AIFA data)', () => {
  const real = require('../../dist/data/register.json');
  const aic = require('../../dist/data/aic.json');
  const listed = { seller: 'farmaciaitalia.it', badge: 'https://www.salute.gov.it/portale/temi/p2_6.jsp?VOLID=F14473' };
  const run = input => checkOffer({ register: real, medicines, aic, ...input });
  // A prescription-only pack of an otherwise mixed medicine, by its AIC code: red, even from a listed seller.
  for (const input of [{ offerText: 'Paracetamolo 1000 mg 8 compresse AIC 041467109 a 3,90 €' }, { ...listed, offerText: 'Paracetamolo 1000 mg 8 compresse AIC 041467109 3,90 €' }]) {
    const result = run(input);
    assert.equal(result.verdict, 'red');
    assert.match(result.checks[0].title, /041467109 si compra solo con la ricetta/);
  }
  // By strength and pack size.
  assert.equal(run({ offerText: 'Paracetamolo 1000 mg 16 compresse 4,50 €' }).verdict, 'red');
  assert.equal(run({ ...listed, offerText: 'Omeprazolo 40 mg 14 capsule 8 €' }).verdict, 'red');
  assert.notEqual(run({ offerText: 'Paracetamolo 500 mg 20 compresse 3 €' }).verdict, 'red');
  // Packs that exist both ways: never green, never red; the answer says to check the AIC code.
  const unclear = run({ ...listed, offerText: 'Omeprazolo 20 mg 14 compresse 8 €' });
  assert.equal(unclear.verdict, 'amber');
  assert.match(unclear.action, /codice AIC/);
  assert.match(run({ offerText: 'Paracetamolo 1000 mg 8 compresse 3,90 €' }).reason, /Alcune confezioni/);
});

test('two sellers in one message are not judged as one, and an old register copy never reports a site', () => {
  const real = require('../../dist/data/register.json');
  assert.equal(checkOffer({ seller: 'Compra su https://www.farmaciaitalia.it oppure su dimagrisci-subito.it', register: real, medicines }).error, 'multiple');
  assert.equal(checkOffer({ seller: 'https://www.google.com/url?q=https://www.farmaciaitalia.it/', register: real, medicines }).verdict, 'green');
  const old = { ...real, built: '2026-09-01' };
  const stale = checkOffer({ seller: 'farmacia-appena-autorizzata.example', register: old, medicines });
  assert.equal(stale.verdict, 'amber');
  assert.equal(stale.reportEmail, null);
  // A current copy: red, but absence alone does not prepare a report.
  const missing = checkOffer({ seller: 'farmacia-appena-autorizzata.example', register: { ...real, built: new Date().toISOString().slice(0, 10) }, medicines });
  assert.equal(missing.verdict, 'red');
  assert.equal(missing.reportEmail, null);
  assert.ok(checkOffer({ seller: 'farmacia-appena-autorizzata.example', offerText: 'Amoxicillina 1 g 12 compresse 19 €', register: real, medicines }).reportEmail);
});

test('one answer per kind of medicine, and a listed pharmacy page is checked as a seller, not as a catalogue', () => {
  const real = require('../../dist/data/register.json');
  const run = input => checkOffer({ register: real, medicines, ...input });
  // No prescription needed: green, labelled as such, never "be careful".
  const otc = run({ offerText: 'Paracetamolo 500 mg 20 compresse' });
  assert.equal(otc.verdict, 'green');
  assert.equal(otc.labelKey, 'verdict.noRx');
  // Prescription-only: red with the same reason whether offered, asked about or just named.
  for (const offerText of ['Ozempic 0,25 mg penna', 'Ozempic 0,25 mg 89 € senza ricetta', 'Serve la ricetta per Ozempic?']) {
    const result = run({ offerText });
    assert.equal(result.verdict, 'red', offerText);
    assert.equal(result.reason, 'Questo medicinale si vende solo con la ricetta', offerText);
    assert.equal(result.checks[0].status, 'fail', 'the deciding finding is listed first');
  }
  // Right-click on a whole page of a listed pharmacy: its catalogue may list prescription
  // products for reservation; the page is not one offer, so the seller decides.
  const page = run({ seller: 'farmaciaitalia.it', opened: 'farmaciaitalia.it', capture: true,
    offerText: 'Bacillus clausii 2 miliardi 10 flaconcini 12 €\nXilometazolina spray 6 €\nOzempic 0,25 mg penna 89 €' });
  assert.equal(page.verdict, 'green');
  // The same product selected and right-clicked is red.
  assert.equal(run({ seller: 'farmaciaitalia.it', offerText: 'Ozempic 0,25 mg penna 89 €' }).verdict, 'red');
});
