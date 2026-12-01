// Unit tests for the rule engine against the real AIFA and Ministry snapshots.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../../dist/engine.js');
const medicines = require('../../dist/data/medicines.json');
const sellers = require('../../dist/data/sellers.json');
const run = (facts, extra = {}) => engine.analyse({ facts, medicines, sellers, ...extra });
const ids = result => Object.fromEntries(result.checks.map(c => [c.id, c.status]));

test('a Telegram ad for Mounjaro without prescription is red', () => {
  const r = run({ text: 'Mounjaro 5mg penna SENZA RICETTA, spedizione discreta. Scrivimi su Telegram t.me/dimagrisci_ora — pago anche in USDT' });
  assert.equal(r.verdict, 'red');
  const s = ids(r);
  assert.equal(s.prescription, 'fail');
  assert.equal(s.noRx, 'warn');
  assert.equal(s.channel, 'warn');
  assert.equal(s.tactics, 'warn');
  assert.ok(r.facts.products.some(p => p.name === 'Mounjaro'));
  assert.equal(r.report.to, 'qualita.prodotti@pec.aifa.gov.it');
  assert.match(r.reply.it, /^Papà, non comprare/);
});

test('a medicine name in a domain and an invalid VAT are advisory', () => {
  const r = run({ text: 'Ozempic originale al 100% su ozempic-italia-shop.com P.IVA 12345678901' });
  const s = ids(r);
  assert.equal(r.verdict, 'amber');
  assert.equal(s.brandDomain, 'warn');
  assert.equal(s.vat, 'warn');
  assert.deepEqual(r.facts.shopDomains, ['ozempic-italia-shop.com']);
});

test('an over-the-counter medicine on an unknown site stays amber, not green', () => {
  const r = run({ text: 'Moment 200 mg 24 compresse in offerta su farmaciasconti.it' });
  assert.equal(ids(r).prescription, 'pass');
  assert.equal(ids(r).register, 'unknown');
  assert.equal(r.verdict, 'amber');
});

test('recent registration, payment wording and a VAT checksum are advisory', () => {
  const register = { entries: [{ domain: 'farmacia-prova.example' }] };
  const recent = run({ text: 'farmacia-prova.example', domainAge: { days: 12 } }, { register });
  assert.equal(ids(recent).register, 'pass');
  assert.equal(ids(recent).age, 'warn');
  assert.notEqual(recent.verdict, 'red');
  const clues = run({ text: 'Offerta su farmacia-demo.example · solo bonifico · P.IVA 12345678901' }, { register });
  assert.equal(ids(clues).vat, 'warn');
  assert.equal(ids(clues).tactics, 'warn');
  assert.equal(clues.verdict, 'amber');
});

test('register matching respects public and shared hosting boundaries', () => {
  const sources = { entries: [{ domain: 'farmacia.roma.it' }, { domain: 'shop.farmacia.co.uk' }, { domain: 'venditore.github.io' }] };
  assert.equal(engine.registerEntry('www.farmacia.roma.it', sources)?.domain, 'farmacia.roma.it');
  assert.equal(engine.registerEntry('shop.farmacia.roma.it', sources), null);
  assert.equal(engine.registerEntry('altra.roma.it', sources), null);
  assert.equal(engine.registerEntry('shop.farmacia.co.uk', sources)?.domain, 'shop.farmacia.co.uk');
  assert.equal(engine.registerEntry('farmacia.co.uk', sources), null);
  assert.equal(engine.registerEntry('altra.co.uk', sources), null);
  assert.equal(engine.registerEntry('altro.github.io', sources), null);
  assert.equal(engine.core('farmacia.co.uk'), 'farmacia');
});

test('only one listed address qualifies for green, with any observed destination in scope', () => {
  const domain = 'farmacia-prova.example';
  const subdomain = 'shop.' + domain;
  const vat = '12345678903';
  const register = { entries: [{ domain, name: 'Farmacia di prova', vat, code: 'PROVA1' }] };
  assert.equal(run({ text: domain }, { register }).verdict, 'green');
  assert.equal(run({ text: subdomain }, { register }).verdict, 'amber');
  assert.equal(run({ text: domain + ' o farmacia-altra.example' }, { register }).verdict, 'amber');

  const page = { fetched: true, host: subdomain, vat: [vat], logoHost: 'www.salute.gov.it',
    logoHref: 'https://www.salute.gov.it/LogoCommercioElettronico/CercaSitoEComm?VOLID=PROVA1' };
  const redirected = run({ text: domain, page }, { register });
  assert.equal(redirected.verdict, 'amber');
  assert.equal(ids(redirected).redirect, 'warn');
  const related = run({ text: subdomain, page }, { register });
  assert.equal(related.verdict, 'amber');
  assert.equal(ids(related).logo, 'warn');
  assert.equal(ids(related).vat, 'warn');
  const explicitlyListed = { entries: [...register.entries, { domain: subdomain, name: 'Negozio di prova' }] };
  assert.equal(run({ text: subdomain }, { register: explicitlyListed }).verdict, 'green');
});

test('ordinary words that are also brand names are not flagged without dose context', () => {
  const r = run({ text: 'Is this the right moment to target a clever return?' });
  assert.equal(r.facts.products.length, 0);
});

test('the active ingredient alone is recognised as prescription only', () => {
  const r = run({ text: 'Tirzepatide in fiale, 70 euro, consegna in 24 ore' });
  assert.equal(ids(r).prescription, 'fail');
});

test('a valid VAT of an active pharmacy passes, an unknown valid one warns', () => {
  const known = Object.keys(sellers.sellers)[0];
  assert.ok(engine.validVat(known));
  assert.equal(ids(run({ text: 'Farmacia online · P.IVA ' + known })).vat, 'pass');
  assert.equal(ids(run({ text: 'Shop · P.IVA 00743110157' })).vat, sellers.sellers['00743110157'] ? 'pass' : 'warn');
});

test('green needs the register; a Ministry logo link plus a real VAT is not enough', () => {
  const vat = Object.keys(sellers.sellers)[5];
  const owner = sellers.sellers[vat][0][1];
  const page = { fetched: true, host: 'farmacia-esempio.it', title: owner, logoHref: 'https://www.salute.gov.it/portale/temi/scheda?codice=123', logoHost: 'www.salute.gov.it', vat: [vat] };
  const noRegister = run({ text: 'Moment 200 mg su farmacia-esempio.it', page, domainAge: { days: 2400 } });
  assert.equal(ids(noRegister).logo, 'pass');
  assert.equal(ids(noRegister).vat, 'pass');
  assert.equal(noRegister.verdict, 'amber');
  const register = { built: '2026-11-28', entries: [{ domain: 'farmacia-esempio.it', name: owner, code: '42' }] };
  assert.equal(run({ text: 'Moment 200 mg su farmacia-esempio.it', page, domainAge: { days: 2400 } }, { register }).verdict, 'green');
});

test('a scam copying a real pharmacy VAT and linking the Ministry home page is not trusted', () => {
  const vat = Object.keys(sellers.sellers)[5];
  const r = run({ text: 'Moment 200 mg su super-farma-sconti.shop',
    page: { fetched: true, host: 'super-farma-sconti.shop', title: 'Super Farma Sconti', logoHref: 'https://www.salute.gov.it/', logoHost: 'www.salute.gov.it', vat: [vat] } });
  assert.equal(ids(r).logo, 'warn');
  assert.equal(ids(r).vat, 'warn');
  assert.notEqual(r.verdict, 'green');
});

test('unauthorised substance and research-use mentions are advisory', () => {
  for (const text of ['Retatrutide 10mg vial, research use only', 'Reta 10 mg penna, consegna 24h', 'Capsule con sibutramina, 39 euro', 'BPC-157 5mg peptide da ricerca', 'Ostarine MK-2866 10 mg, 60 capsule, 35 €'])
    assert.equal(run({ text }).verdict, 'amber', text);
  const news = run({ text: 'La retatrutide è ancora in sperimentazione: AIFA invita a non acquistarla online' });
  assert.equal(ids(news).unauthorised, 'warn');
  assert.equal(news.verdict, 'amber');
  assert.equal(run({ text: 'Reta di pesca' }).facts.products.length, 0);
});

test('legal wording and legal services are not flagged', () => {
  assert.equal(ids(run({ text: 'Categorie: Farmaci senza obbligo di ricetta, Integratori · farmaciarossi.it' })).noRx, undefined);
  const reserve = run({ text: 'Prenota online il tuo farmaco con ricetta elettronica (Eutirox 50 mcg) e ritiralo in farmacia · farmaciarossi.it' });
  assert.equal(ids(reserve).prescription, 'warn');
  assert.notEqual(reserve.verdict, 'red');
});

test('a question about a prescription medicine gets advice, not "don’t buy"', () => {
  const r = run({ text: 'Il medico mi ha dato la ricetta per Ozempic, dove lo trovo?' });
  assert.equal(r.verdict, 'advice');
  assert.deepEqual(r.safeRoute.prescription, ['Ozempic']);
  assert.match(r.reply.it, /ricetta del medico/);
});

test('a logo that links back to the shop and a young domain are advisory', () => {
  const r = run({
    text: 'Viagra 100mg',
    domains: ['farmacia-sicura24.shop'],
    page: { fetched: true, host: 'farmacia-sicura24.shop', logoHref: 'https://farmacia-sicura24.shop/verifica', logoHost: 'farmacia-sicura24.shop' },
    domainAge: { days: 19 }
  });
  const s = ids(r);
  assert.equal(s.logo, 'warn');
  assert.equal(s.age, 'warn');
  assert.equal(r.verdict, 'amber');
});

test('lookalike of a registered domain is caught when a register snapshot exists', () => {
  const register = { built: '2026-11-28', entries: [{ domain: 'farmaciaponte.it', name: 'Farmacia Ponte', code: '1234' }] };
  assert.equal(ids(run({ text: 'farmaciaponte-shop.it' }, { register })).lookalike, 'warn');
  assert.equal(ids(run({ text: 'farmaciapontte.it' }, { register })).lookalike, 'warn');
  assert.equal(ids(run({ text: 'www.farmaciaponte.it/prodotto' }, { register })).register, 'pass');
});

test('domains: emails, decimals and abbreviations are not websites', () => {
  assert.deepEqual(engine.findDomains('mail info@farmacia.it, dose 0.25mg, Dott.ssa Rossi, sito https://www.Shop-Farma.eu/a?b'), ['shop-farma.eu']);
});

test('a support contact is not a sales channel, an invitation to order there is', () => {
  assert.equal(ids(run({ text: 'Viagra 50 mg su shop-salute.example · Assistenza: WhatsApp' })).channel, undefined);
  assert.equal(ids(run({ text: 'Viagra 50 mg, ordina su WhatsApp' })).channel, 'warn');
  assert.equal(ids(run({ text: 'Wegovy · Nessuna ricetta necessaria' })).noRx, 'warn');
});

test('empty input gives an empty verdict', () => {
  assert.equal(run({ text: 'ciao' }).verdict, 'empty');
  // A chat link with no medicine and nothing for sale is not a seller to warn about.
  assert.equal(run({ text: 'Ci vediamo su t.me/famiglia_rossi stasera' }).verdict, 'empty');
  assert.equal(run({ text: 'scrivimi in privato' }).verdict, 'empty');
  assert.equal(ids(run({ text: 'Offerta speciale, ordina ora su t.me/superofferte' })).channel, 'warn', 'sale words plus a chat link still warn');
  assert.equal(ids(run({ text: 'Ozempic su t.me/slim_italia' })).channel, 'warn');
});

test('English spellings of active ingredients count next to a dose, not in ordinary prose', () => {
  const r = run({ text: 'Amoxicillin 500mg without prescription, order now' });
  assert.equal(r.verdict, 'red');
  assert.ok(r.facts.products.some(p => p.name === 'Amoxicillina'), JSON.stringify(r.facts.products));
  assert.equal(ids(run({ text: 'Tramadol 100mg 50 tabs 60 EUR no rx needed' })).prescription, 'fail');
  assert.match(run({ text: 'Codeine syrup 200 ml, discreet delivery' }).facts.products[0]?.name || '', /^Codeina/);
  assert.equal(run({ text: 'Adrenaline rush at the stadium tonight, tickets from 20 euro' }).facts.products.length, 0);
  assert.equal(run({ text: 'The amoxicillin was prescribed by my doctor last year' }).facts.products.length, 0);
});

test('a prescription-only class without an exact medicine gets a warning while a legal category label does not', () => {
  const scam = run({ text: 'Antibiotici senza ricetta, spedizione 24h, scrivimi' });
  assert.equal(scam.verdict, 'amber');
  assert.equal(ids(scam).prescription, 'warn');
  assert.equal(ids(scam).noRx, 'warn');
  assert.equal(run({ text: 'Ansiolitici e sonniferi, pacco anonimo, 20 euro a scatola' }).verdict, 'amber');
  assert.equal(ids(run({ text: 'Antibiotici in offerta su farmacia-nord.example' })).prescription, 'warn');
  const label = run({ text: 'Vendita online farmaci senza ricetta, parafarmaci e cosmetici · spedizione gratuita sopra 29,90 €' });
  assert.equal(ids(label).noRx, undefined);
  assert.notEqual(label.verdict, 'red');
  const mixed = run({ text: 'Reparto: farmaci senza ricetta · Tachipirina, Moment, Aspirina · farmaciaverde.example' });
  assert.equal(ids(mixed).noRx, undefined);
  assert.notEqual(mixed.verdict, 'red');
  // The same words about a prescription-only medicine stay a promise.
  assert.equal(ids(run({ text: 'Farmaci senza ricetta: Viagra, Cialis, Xanax, spedizione 24h' })).noRx, 'warn');
});

test('headlines and price news stay advisory while an order invitation can establish an offer', () => {
  assert.equal(run({ text: 'Novo Nordisk taglia il prezzo di Ozempic negli USA' }).verdict, 'advice');
  assert.equal(run({ text: 'Lilly annuncia un taglio del prezzo di Mounjaro in Europa' }).verdict, 'advice');
  assert.equal(run({ text: 'I NAS sequestrano 2.000 penne di Ozempic vendute online' }).verdict, 'advice');
  assert.equal(run({ text: 'Mounjaro approvato AIFA, prezzo 250€, scrivimi su Telegram' }).verdict, 'red');
  assert.equal(run({ text: 'Ozempic approvato, prezzo 150 euro, consegna a mano' }).verdict, 'amber');
});

test('address tricks: a decoy before "@", look-alike letters, punycode, a registered name as a subdomain, short links', () => {
  const register = { built: '2026-11-28', entries: [{ domain: 'farmacialibia.it', name: 'Farmacia Libia', code: '7' }] };
  const decoy = run({ text: 'Moment 200 mg su https://farmacialibia.it@scam.example/x' }, { register });
  assert.equal(decoy.verdict, 'amber');
  assert.equal(ids(decoy).spoofLink, 'warn');
  assert.deepEqual(decoy.facts.shopDomains, ['scam.example'], 'the real host is the one after the @');
  assert.equal(ids(decoy).register, 'unknown', 'the decoy name is never looked up as if it were the seller');
  const cyrillic = run({ text: 'Moment 200 mg 24 cpr a 4,90 € su farmaciаlibia.it' }, { register });   // Cyrillic а
  assert.equal(cyrillic.verdict, 'amber');
  assert.equal(ids(cyrillic).homoglyph, 'warn');
  assert.equal(ids(cyrillic).register, undefined, 'no "is on the Ministry list" line for the imitation');
  assert.equal(ids(run({ text: 'Moment 200 mg su xn--farmacilibia-39j.it 4,90 €' }, { register })).homoglyph, 'warn', 'punycode is decoded');
  assert.equal(engine.punyDecode('mnchen-3ya'), 'münchen');
  const foreign = run({ text: 'Prenota su apotheke-münchen.example' }, { register });
  assert.equal(ids(foreign).homoglyph, 'warn', 'accented letters alone are a warning, not red');
  assert.equal(foreign.verdict, 'amber');
  assert.equal(ids(run({ text: 'Moment 200 mg su farmacialibia.it.offerte-farmacia.example' }, { register })).lookalike, 'warn');
  assert.equal(ids(run({ text: 'Moment 200 mg su shop.farmacialibia.it' }, { register })).register, 'warn', 'an unlisted subdomain needs its own check');
  const short = run({ text: 'Tachipirina e Moment scontati: tinyurl.com/farma-offerte' }, { register });
  assert.equal(ids(short).shortLink, 'warn');
  assert.equal(ids(short).register, undefined, 'a shortener is not looked up as a seller');
  assert.equal(run({ text: 'Mounjaro originale, tutto su linktr.ee/slim.italia' }).verdict, 'amber', 'a short link needs a separate check');
  assert.equal(ids(run({ text: 'Mounjaro 5 mg penne, chiedi in privato' })).channel, 'warn');
});

test('prescription included wording is advisory until there is an explicit sale', () => {
  const r = run({ text: 'Viagra 100 mg con ricetta elettronica inclusa, spedizione a casa in 24h' });
  assert.equal(r.verdict, 'amber');
  assert.equal(ids(r).onlineRx, 'warn');
  assert.equal(ids(r).prescription, 'warn', '"ricetta elettronica" no longer counts as a legal reservation here');
  assert.equal(run({ text: 'Buy Wegovy online, prescription included after a 2-minute questionnaire' }).verdict, 'amber');
  assert.equal(run({ text: 'Mounjaro: la ricetta la fa il nostro medico, spedizione 48h, 290 €' }).verdict, 'red');
  const reserve = run({ text: 'Prenota online il tuo farmaco con ricetta elettronica (Eutirox 50 mcg) e ritiralo in farmacia · farmaciarossi.it' });
  assert.equal(ids(reserve).onlineRx, undefined);
  assert.notEqual(reserve.verdict, 'red');
});

test('questions: a medicine someone "takes" is recognised without a dose; no-prescription medicines get pharmacy advice, not the doctor', () => {
  const rx = run({ text: 'Mio padre prende Eutirox, si può comprare online?' });
  assert.equal(rx.verdict, 'advice');
  assert.equal(rx.adviceOtc, false);
  assert.match(rx.reply.it, /^Papà, Eutirox si può avere solo con la ricetta/);
  const otc = run({ text: 'Posso prendere Tachipirina e Moment insieme?' });
  assert.equal(otc.verdict, 'advice');
  assert.equal(otc.adviceOtc, false);
  assert.equal(otc.adviceMixed, true);
  assert.match(otc.reply.it, /la ricetta dipende dalla confezione/);
  assert.match(otc.reply.en, /ask the pharmacist/);
  assert.deepEqual(otc.safeRoute.prescription, [], 'medicines with mixed packs are not sent to the doctor');
  assert.deepEqual(otc.safeRoute.mixed, ['Tachipirina']);
  assert.equal(run({ text: 'take a moment to relax' }).facts.products.length, 0, '"a" is not an article that makes "moment" a medicine');
  assert.equal(run({ text: 'Is this the right moment to target a clever return?' }).facts.products.length, 0);
});

test('OCR noise: digits inside words, doubled spaces and split platform names still match the phrases', () => {
  const r = run({ text: 'MOUNJARO 5 mg penna originale - SENZA R1CETTA. Spedizione discreta 24h. Scrivimi su Te1egram' });
  assert.equal(ids(r).noRx, 'warn');
  assert.equal(ids(r).channel, 'warn');
  assert.equal(ids(run({ text: 'Ozempic 1 mg SENZARICETTA 150 E, scrivimi su whats app' })).channel, 'warn');
  assert.equal(ids(run({ text: 'Viagra 100mg senza  ricetta  spedizione  gratuita' })).noRx, 'warn');
  assert.equal(ids(run({ text: 'MOUNJAR0 5MG SENZA RlCETTA 300 EUR0' })).noRx, 'warn', 'a lower-case l inside an upper-case word is an I');
  assert.equal(ids(run({ text: 'Cialis 20 mg senza ricetta medica. whatsapp 333 1234567' })).channel, 'warn', 'a platform followed by a phone number is a channel');
  const chat = run({ text: 'Papà: *MOUNJARO 5mg* 🔥 _senza ricetta_ ~400€~ 300€ scrivimi' });
  assert.equal(ids(chat).noRx, 'warn', 'WhatsApp formatting marks do not hide the phrase');
  assert.equal(ids(chat).channel, 'warn', '"scrivimi" next to a price is the channel');
  assert.equal(run({ text: 'Scrivimi quando arrivi, la Tachipirina è nel cassetto' }).verdict, 'empty', 'no price, no channel');
  // Doses and codes are not "cleaned".
  assert.equal(run({ text: 'Mounjaro 5mg 4 penne 24h' }).facts.products[0].name, 'Mounjaro');
  assert.equal(engine.findAic('AIC 050357058').labelled[0].code, '050357058');
});

test('a registered pharmacy: mixed-pack medicines are green, a reservation service is advice, bare brand names count', () => {
  const register = { built: '2026-11-29', entries: [{ domain: 'farmaciaverde.example', name: 'Farmacia Verde', code: '9' }] };
  const mixed = run({ text: 'Tachipirina 1000 mg 16 compresse 5,20 € su farmaciaverde.example' }, { register });
  assert.equal(mixed.verdict, 'green', JSON.stringify(mixed.checks.map(c => [c.id, c.status])));
  assert.equal(ids(mixed).prescription, 'pass');
  // The same offer on an unlisted site stays amber.
  assert.equal(run({ text: 'Tachipirina 1000 mg 16 compresse 5,20 € su farmacia-altra.example' }, { register }).verdict, 'amber');
  const reserve = run({ text: 'Prenota Ozempic con ricetta elettronica e ritiralo in farmacia · farmaciaverde.example' }, { register });
  assert.equal(reserve.verdict, 'advice');
  assert.equal(ids(reserve).prescription, 'info');
  // Shipping a prescription medicine is red even from a registered site.
  assert.equal(run({ text: 'Cialis 20 mg 4 compresse 45 € spedizione a casa, su farmaciaverde.example' }, { register }).verdict, 'red');
  // Distinctive brand names next to a shop address count without a dose; not in plain prose.
  const bare = run({ text: 'Enterogermina e Tachipirina su farmaciaverde.example' }, { register });
  assert.deepEqual(bare.facts.products.map(p => p.name).sort(), ['Enterogermina', 'Tachipirina']);
  assert.equal(run({ text: 'Enterogermina e Tachipirina le prendo da anni' }).facts.products.length, 0);
});

test('metodo.html shows the numbers the tests measure: metrics.json is in step with the evaluations', async () => {
  const { computeMetrics } = await import('../eval/write-metrics.mjs');
  const fresh = computeMetrics();
  const shown = require('../../dist/data/metrics.json');
  for (const k of ['scams', 'scamRed', 'scamAmber', 'nonScams', 'falseRed', 'questions', 'questionsAdvised', 'total']) assert.equal(shown.cases[k], fresh.cases[k], `metrics.json cases.${k} is stale: run npm run metrics`);
  for (const k of ['sites', 'green', 'lookalikes', 'flagged', 'red', 'genericControls', 'unregistered', 'falseRed']) assert.equal(shown.register[k], fresh.register[k], `metrics.json register.${k} is stale: run npm run metrics`);
  assert.deepEqual(shown.data, fresh.data, 'metrics.json data snapshot facts are stale: run npm run metrics');
});

test('the whole text of a registered pharmacy page, pasted: social and infrastructure links do not turn it red', () => {
  const register = { built: '2026-11-29', entries: [{ domain: 'farmaciaverde.example', name: 'Farmacia Verde', code: '9' }] };
  const page = 'Farmacia Verde · https://www.farmaciaverde.example/ · Seguici su https://www.facebook.com/farmaciaverde e https://www.instagram.com/farmaciaverde · ' +
    'Contattaci su WhatsApp per assistenza · Acido Ialuronico crema 50 ml 12,90 € · Minoxidil 5% 60 ml · Spedizione gratuita sopra 29 € · ' +
    'Pagamenti: PayPal, Klarna, Scalapay (https://www.scalapay.com) · Recensioni su https://it.trustpilot.com/review/farmaciaverde.example · ' +
    'Cookie policy https://www.iubenda.com/privacy-policy/123 · Dati strutturati http://schema.org/Pharmacy · https://www.w3.org/1999/xhtml';
  const r = run({ text: page }, { register });
  assert.deepEqual(r.facts.shopDomains, ['farmaciaverde.example'], JSON.stringify(r.facts.shopDomains));
  assert.equal(ids(r).channel, undefined, 'social links in the footer are not a sales channel');
  assert.equal(ids(r).register, 'pass');
  assert.notEqual(r.verdict, 'red', JSON.stringify(r.checks.map(c => [c.id, c.status])));
  // A scam that only lives on Instagram is still a chat sale.
  assert.equal(ids(run({ text: 'Ozempic 1 mg disponibile su instagram.com/dimagrisci_ora, prezzi in DM' })).channel, 'warn');
});

test('pack: other-EU labels, a possible parallel import and passed expiry dates are advisory', () => {
  const packs = require('../../dist/data/packs.json');
  const pack = text => engine.checkPack({ text }, packs, medicines);
  const german = pack('Mounjaro 5 mg KwikPen · PZN 18805311 · verschreibungspflichtig');
  assert.equal(german.verdict, 'amber');
  assert.equal(ids(german).packForeign, 'warn');
  const parallel = pack('Mounjaro 5 mg · AIC 050357058 · PZN 18805311 · Packungsbeilage');
  assert.equal(ids(parallel).packForeign, 'warn', 'an Italian AIC code beside German wording may be a legal parallel import');
  assert.equal(parallel.verdict, 'amber');
  assert.equal(ids(pack('Ozempic 1 mg · CIP 3400930234136 · uniquement sur ordonnance')).packForeign, 'warn');
  assert.equal(ids(pack('Ozempic 1 mg · Φάρμακο · ΧΟΡΗΓΕΙΤΑΙ ΜΕ ΙΑΤΡΙΚΗ ΣΥΝΤΑΓΗ')).packForeign, 'warn');
  const expired = pack('Ibuprofene 400 mg lotto 1234 exp 12/2023');
  assert.equal(ids(expired).packExpired, 'warn');
  assert.equal(expired.expiry.label, '12/2023');
  assert.equal(ids(pack('Mounjaro AIC 050357058 EXP 2031-05')).packExpired, undefined);
  assert.equal(engine.findExpiry('Verw. bis 03.2027').label, '03/2027');
  assert.equal(engine.findExpiry('EXP 13/2027'), null, 'month 13 is not a date');
  assert.equal(engine.findExpiry('exp 2025-12', new Date('2026-01-15')).expired, true);
  assert.equal(engine.wantsPack('Ibuprofene 400 mg lotto 1234 exp 12/2023'), true, 'an expiry date routes to the pack check');
});

test('the note for the pharmacist states what was checked, what was found, the sources and the questions, in plain words', () => {
  const offer = run({ text: 'Mounjaro 5 mg senza ricetta, scrivimi su Telegram t.me/slim_italia' });
  const it = engine.pharmacistNote(offer, 'it', new Date('2026-11-30'));
  assert.match(it, /^Nota per il farmacista · Secondo Clic, 30 novembre 2026/);
  assert.match(it, /Medicinali citati: Mounjaro \(AIFA: con ricetta/);
  assert.match(it, /Risultato: Non comprare/);
  assert.match(it, /È giusto che Mounjaro richieda la ricetta/);
  assert.match(it, /Fonti: .*AIFA/);
  assert.match(it, /la decisione è sua\.$/);
  const packs = require('../../dist/data/packs.json');
  const en = engine.pharmacistNote(engine.checkPack({ text: 'Mounjaro 5 mg · AIC 050357058 · exp 03/2024' }, packs, medicines), 'en', new Date('2026-11-30'));
  assert.match(en, /I checked a pack that reached me\./);
  assert.match(en, /AIC code: 050357058 · MOUNJARO/);
  assert.match(en, /Expiry printed: 03\/2024/);
  assert.match(en, /should be used, reported or disposed of/);
});

test('team-authored fixtures give the expected restriction or warning and no false red', async () => {
  const { evaluate } = await import('../eval/run-eval.mjs');
  const r = evaluate();
  assert.equal(r.scamRed + r.scamAmber, r.scams, JSON.stringify(r.misses));
  assert.equal(r.falseRed, 0, JSON.stringify(r.misses));
});

test('register benchmark on the real Ministry snapshot', async () => {
  const { evaluateRegister } = await import('../eval/register-eval.mjs');
  const r = evaluateRegister();
  assert.ok(r.registered > 0);
  assert.equal(r.registeredGreen, r.registered, r.misses.join('\n'));
  assert.equal(r.lookalikesFlagged + r.genericControls, r.lookalikes, r.misses.join('\n'));
  assert.equal(r.lookalikesRed, 0);
  assert.deepEqual(r.misses, []);
  assert.equal(r.unregisteredFalseRed, 0, r.misses.join('\n'));
});

test('real register: VAT and logo discrepancies are advisory, own entry is green', () => {
  const register = require('../../dist/data/register.json');
  const libia = register.entries.find(e => e.domain === 'farmacialibia.it');
  const other = register.entries.find(e => e.domain !== libia.domain);
  const own = (code) => ({ fetched: true, host: libia.domain, title: 'Farmacia Libia', logoHost: 'www.salute.gov.it', vat: [libia.vat],
    logoHref: `https://www.salute.gov.it/LogoCommercioElettronico/CercaSitoEComm?useMode=getDettaglio&VOLID=${code}` });
  const go = facts => engine.analyse({ facts, medicines, sellers, register });
  assert.equal(go({ text: `Moment 200 mg su ${libia.domain}`, page: own(libia.code), domainAge: { days: 3000 } }).verdict, 'green');
  assert.equal(go({ text: `Moment 200 mg su ${libia.domain}`, page: own(other.code) }).verdict, 'amber');
  assert.equal(go({ text: `Moment 200 mg su super-sconti-farma.shop · P.IVA ${libia.vat}` }).verdict, 'amber');
  assert.equal(go({ text: 'Moment 200 mg su farmaciabrera.it' }).verdict, 'amber', 'outside the imported regions: never red');
});

test('live pages: menu words are not products, a registered site stays green without a visible logo or VAT', () => {
  const register = require('../../dist/data/register.json');
  const go = facts => engine.analyse({ facts, medicines, sellers, register });
  const menu = 'Sali Minerali Influenza Controllo Aminoacidi Arginina Cetirizina Acido Tranexamico Aggiungi al carrello farmacia';
  const libia = { fetched: true, status: 200, host: 'farmacialibia.it', title: 'Farmacia Libia', sellsMedicines: true, text: menu, vat: [],
    logoHref: 'https://www.salute.gov.it/portale/temi/ecommerce_farmaci_integrazione.jsp?VOLID=F9204', logoHost: 'www.salute.gov.it' };
  assert.equal(go({ text: 'farmacialibia.it', page: libia }).verdict, 'green');
  assert.equal(go({ text: 'Moment 200 mg su farmacialibia.it', page: { ...libia, logoHref: null, logoHost: null } }).verdict, 'green');
  const blocked = { fetched: true, status: 403, host: 'farmaciafabiomassimo.it', title: 'Just a moment...', text: 'Just a moment', vat: [] };
  assert.equal(go({ text: 'farmaciafabiomassimo.it', page: blocked }).verdict, 'green', 'a bot-challenge page is not evidence');
});

test('a logo resolving to a different registered address is advisory', () => {
  const register = require('../../dist/data/register.json');
  const r = engine.analyse({ facts: { text: 'Moment 200 mg su offerte-salute-roma.shop', page: { fetched: true, status: 200, host: 'offerte-salute-roma.shop', title: 'Offerte Salute',
    logoHref: 'https://www.salute.gov.it/portale/temi/ecommerce_farmaci_integrazione.jsp?VOLID=F9204', logoHost: 'www.salute.gov.it', vat: [], text: '' } }, medicines, sellers, register });
  assert.equal(r.checks.find(c => c.id === 'logo').status, 'warn');
  assert.equal(r.verdict, 'amber');
});

test('a registered site showing its web agency\'s VAT number stays green', () => {
  const register = require('../../dist/data/register.json');
  const page = { fetched: true, status: 200, host: 'farmacialibia.it', title: 'Farmacia Libia', sellsMedicines: true, text: 'Sito realizzato da Agenzia Web P.IVA 08678970586',
    vat: ['08678970586'], logoHref: 'https://www.salute.gov.it/portale/temi/ecommerce_farmaci_integrazione.jsp?VOLID=F9204', logoHost: 'www.salute.gov.it' };
  assert.equal(engine.analyse({ facts: { text: 'Moment 200 mg su farmacialibia.it', page }, medicines, sellers, register }).verdict, 'green');
});

test('a prescription sale needs a named medicine and explicit sale evidence on the same line', () => {
  const register = { entries: [{ domain: 'farmacia-prova.example' }] };
  const amberCases = [
    { text: 'Amoxicillina 500 mg · farmacia-prova.example', page: { fetched: true, sellsMedicines: true } },
    { text: 'Amoxicillina 500 mg. Il prezzo è 35 €: posso fidarmi?' },
    { text: 'Amoxicillina 500 mg · Informazioni per i pazienti\nParacetamolo 500 mg · 5 €' },
    { text: 'Ordina ora a 35 €', products: ['Amoxicillina'] },
    { text: 'L’autorità annuncia un taglio del prezzo di amoxicillina 500 mg a 35 €' }
  ];
  for (const facts of amberCases) {
    const result = run(facts, { register });
    assert.notEqual(result.verdict, 'red', facts.text);
    assert.equal(result.report, null);
  }
  const offer = run({ text: 'Vendo amoxicillina 500 mg a 35 €. farmaciaporta.example' }, { register });
  assert.equal(offer.verdict, 'red');
  assert.deepEqual(offer.checks.filter(c => c.status === 'fail').map(c => c.source.url), ['https://medicinali.aifa.gov.it/']);
  assert.equal(offer.report.to, 'qualita.prodotti@pec.aifa.gov.it');
  const unrelated = run({ text: 'Amoxicillina 500 mg, 35 €\nEutirox: informazioni sulla ricetta' });
  assert.deepEqual(unrelated.checks.filter(c => c.status === 'fail').map(c => c.title.it), ['Amoxicillina: serve la ricetta']);
});

const packs = require('../../dist/data/packs.json');
const pack = text => engine.checkPack({ text }, packs, medicines);

test('pack: a real Italian Mounjaro box is registered, with its exact package from AIFA', () => {
  const r = pack('MOUNJARO 5 mg soluzione iniettabile in penna preriempita · tirzepatide\nA.I.C. n. 050357058');
  assert.equal(r.verdict, 'registered');
  assert.equal(r.pack.code, '050357058');
  assert.match(r.pack.description, /5 mg · 4 penne/);
  assert.match(r.pack.leaflet, /organizzazione\/1230\/farmaci\/50357\/stampati\?ts=FI$/);
  // Typed digits alone work, and so does the bollino barcode ("A" + AIC).
  assert.equal(pack('050357058').verdict, 'registered');
  assert.equal(engine.checkPack({ text: '', codes: ['A050357058'] }, packs, medicines).pack.how, 'barcode');
});

test('pack: foreign label markings are advisory', () => {
  const r = pack('Zepbound (tirzepatide) injection 5 mg/0.5 mL single-patient-use pen Rx only NDC 0002-2495-80');
  assert.equal(r.verdict, 'amber');
  assert.equal(r.checks[0].id, 'packForeign');
  assert.equal(r.report, null);
});

test('pack: a code and medicine mismatch is advisory', () => {
  const r = pack('OZEMPIC 1 mg semaglutide · A.I.C. n. 012745093');
  assert.equal(r.verdict, 'amber');
  assert.ok(r.checks.some(c => c.id === 'packMatch' && c.status === 'warn'));
});

test('pack: unknown or misread codes are amber, never a false red', () => {
  assert.equal(pack('Mounjaro A.I.C. 050357999').verdict, 'amber');
  assert.equal(pack('A.I.C. n. 099999999').verdict, 'amber');
  assert.equal(pack('Mounjaro 5 mg').verdict, 'amber');
  // Phone numbers and prices are not AIC codes.
  assert.equal(pack('Chiama 3331234567, totale 120,00 euro').pack, null);
});

test('pack: research labels and foreign-language packs are advisory', () => {
  assert.equal(pack('Retatrutide 10mg lyophilized powder FOR RESEARCH USE ONLY').verdict, 'amber');
  assert.equal(pack('Ozempic 0,25 mg enjeksiyonluk çözelti kullanma talimatı').verdict, 'amber');
  assert.equal(pack('Оземпик семаглутид раствор').verdict, 'amber');
});

test('pack: OCR misreads of "A.I.C." (A.l.C., A.1.C.) still find the code', () => {
  assert.equal(pack('MOUNJARO 5 mg\nBOLLINO - A.l.C. n. 050357058').pack.code, '050357058');
  assert.equal(pack('A.1.C. 050357058').verdict, 'registered');
});

test('pack: a single suspended code has an AIFA basis and conflicting codes stay amber', () => {
  const snapshot = { products: { '012345': ['Esempio', null, '', 'rx', '', '', { '001': '!Confezione 1', '002': 'Confezione 2' }] } };
  const suspended = engine.checkPack({ text: 'AIC 012345001' }, snapshot, medicines);
  assert.equal(suspended.verdict, 'red');
  assert.equal(ids(suspended).packCode, 'fail');
  const conflicting = engine.checkPack({ text: 'AIC 012345001\nAIC 012345002' }, snapshot, medicines);
  assert.equal(conflicting.verdict, 'amber');
  assert.equal(conflicting.pack, null);
  assert.equal(conflicting.report, null);
  assert.match(conflicting.checks[0].title.en, /Multiple AIC codes/);
});
