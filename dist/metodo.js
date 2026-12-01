'use strict';
// Metodo e numeri: how Secondo Clic decides, which official data it uses, and how often it is
// wrong, measured. The numbers come from dist/data/metrics.json, written by
// tools/eval/write-metrics.mjs from the same evaluations the tests run.
const copy = {
  it: {
    title: 'Come funziona la verifica',
    lead: 'Nessun verdetto viene inventato da un modello. La lettura (testo, screenshot, sito) produce fatti; regole fisse li confrontano con i dati ufficiali di AIFA e del Ministero della Salute. Ogni regola cita la sua fonte. Qui trovi i risultati dei test scritti dal team.',
    tiles: { scams: 'offerte simulate con restrizione AIFA (rosso)', falseRed: 'falsi “Non comprare” su testi legittimi, domande e notizie', green: 'siti autorizzati che risultano verdi', fakes: 'imitazioni generate dai siti autorizzati che vengono segnalate' },
    tilesNote: m => `Casi di prova scritti dal team sui modelli descritti da AIFA, EMA/HMA e Interpol: ${m.cases.groups.scam} offerte sospette simulate, ${m.cases.groups.legit} testi legittimi, ${m.cases.groups.question} domande, ${m.cases.groups.other} notizie e messaggi qualsiasi. Il benchmark del registro usa i ${m.register.sites.toLocaleString('it-IT')} siti reali e ${m.register.unregistered} domini di prova costruiti da nomi di farmacie. Aggiornato al ${m.built}.`,
    rules: 'Le regole', rulesHint: 'Ogni controllo nella ricevuta corrisponde a una di queste righe, con la fonte cliccabile.',
    rCheck: 'Controllo', rRule: 'Regola', rSource: 'Fonte',
    data: 'I dati', dataHint: 'Copie locali di open data ufficiali, con la data dell’aggiornamento. Funzionano anche senza rete.',
    tests: 'Le misure', testsHint: 'I test usano testi scritti dal team e domini generati. Per misurare la prestazione sul campo serve uno studio separato.',
    repro: 'Riproducilo',
    limits: 'I limiti, detti chiaramente',
    tools: 'Strumenti', toolsHint: 'Per verificare senza copiare e incollare.',
    bookmarklet: '✚ Verifica con Secondo Clic',
    bookmarkletHint: 'Trascina il pulsante nella barra dei preferiti. Su qualunque pagina, un clic manda l’indirizzo (e il testo selezionato) a Secondo Clic.',
    shareTarget: 'Su Android, Secondo Clic installato come app compare nel menu “Condividi” di WhatsApp e Telegram: inoltra un messaggio e lo verifichi.',
    licence: 'Dati: licenza IODL 2.0 (AIFA e Ministero della Salute). Software: PolyForm Noncommercial 1.0.0.',
    footer: 'Secondo Clic non sostituisce il farmacista o il medico. Dà prove, non garanzie.',
    source: 'Codice sorgente',
    offline: 'Le misure non si caricano. Ricarica la pagina.',
    cmd: 'npm run setup\nnpm test                             \nnode tools/eval/run-eval.mjs           # casi etichettati\nnode tools/eval/register-eval.mjs      # registro del Ministero',
    facts: m => [
      ['AIFA · Banca dati farmaci', `${m.data.medicines.names.toLocaleString('it-IT')} medicinali e ${m.data.medicines.ingredients.toLocaleString('it-IT')} principi attivi con regime di dispensazione`, m.data.medicines.built],
      ['AIFA · Confezioni autorizzate', `${m.data.packs.packages.toLocaleString('it-IT')} confezioni (codici AIC) di ${m.data.packs.products.toLocaleString('it-IT')} prodotti`, m.data.packs.built],
      ['Ministero della Salute · Venditori online autorizzati', `${m.data.register.sites.toLocaleString('it-IT')} siti, ${m.data.register.regions} regioni e province autonome`, m.data.register.built],
      ['Ministero della Salute · Farmacie e parafarmacie', `${m.data.sellers.count.toLocaleString('it-IT')} esercizi attivi con partita IVA; ${m.data.pharmaciesGeo.count.toLocaleString('it-IT')} farmacie con coordinate`, m.data.sellers.built],
      ['AIFA · Farmaci carenti', `${m.data.shortages.count.toLocaleString('it-IT')} medicinali con l’indicazione AIFA`, m.data.shortages.updated],
    ],
    measures: m => [
      [`${m.cases.scamRed} / ${m.cases.scams}`, 'offerte simulate → restrizione AIFA (rosso)'],
      [`${m.cases.scamAmber} / ${m.cases.scams}`, 'offerte simulate → fermati e verifica (giallo)'],
      [`${m.cases.falseRed} / ${m.cases.nonScams}`, 'testi legittimi, domande e notizie → “Non comprare” (falsi allarmi)'],
      [`${m.cases.questionsAdvised} / ${m.cases.questions}`, 'domande su un medicinale → consiglio, non verdetto'],
      [`${m.register.green.toLocaleString('it-IT')} / ${m.register.sites.toLocaleString('it-IT')}`, 'siti del registro → verde'],
      [`${m.register.flagged.toLocaleString('it-IT')} / ${m.register.lookalikes.toLocaleString('it-IT')}`, `imitazioni generate (-shop, lettera doppia, altro dominio) → avviso di somiglianza (${m.register.genericControls} controlli con nome generico)`],
      [`${m.register.falseRed} / ${m.register.unregistered}`, 'domini da nomi di farmacie vere non registrate → rosso (devono essere 0)']
    ],
    limitList: [
      'Una verifica dà prove, non una garanzia: non sostituisce il farmacista o il medico.',
      'Il registro e i dati AIFA sono copie con una data: un venditore autorizzato dopo quella data risulta “da verificare”, mai “non autorizzato”.',
      'I casi di prova sono testi scritti dal team: la precisione sugli screenshot reali dipende anche dalla lettura OCR.',
      'Un codice AIC registrato prova che la confezione esiste in Italia, non che la scatola in mano sia autentica.',
      'L’elenco delle sostanze non autorizzate è curato a mano e controllato sulla banca dati AIFA: non è esaustivo.',
    ],
    at: 'agg.'
  },
  en: {
    title: 'How verification works',
    lead: 'No verdict is made up by a model. Reading (text, screenshot, website) produces facts; fixed rules compare them with official data from AIFA and Italy’s Ministry of Health. Each rule cites its source. The results below come from team-authored tests.',
    tiles: { scams: 'simulated offers with an AIFA restriction (red)', falseRed: 'false “Don’t buy” on legitimate texts, questions and news', green: 'authorised sites that come out green', fakes: 'imitations generated from authorised sites that get flagged' },
    tilesNote: m => `Test cases written by the team on the patterns described by AIFA, EMA/HMA and Interpol: ${m.cases.groups.scam} simulated suspicious offers, ${m.cases.groups.legit} legitimate texts, ${m.cases.groups.question} questions, ${m.cases.groups.other} news and everyday messages. The register benchmark uses the ${m.register.sites.toLocaleString('en-GB')} real sites and ${m.register.unregistered} test domains generated from pharmacy names. Updated ${m.built}.`,
    rules: 'The rules', rulesHint: 'Every check on a receipt corresponds to one of these rows, with its source.',
    rCheck: 'Check', rRule: 'Rule', rSource: 'Source',
    data: 'The data', dataHint: 'Local copies of official open data, with their update date. They work offline too.',
    tests: 'The measurements', testsHint: 'The tests use team-authored messages and generated domains. Field performance requires a separate study.',
    repro: 'Reproduce it',
    limits: 'The limits, stated plainly',
    tools: 'Tools', toolsHint: 'To check without copying and pasting.',
    bookmarklet: '✚ Check with Secondo Clic',
    bookmarkletHint: 'Drag the button to your bookmarks bar. On any page, one click sends its address (and the selected text) to Secondo Clic.',
    shareTarget: 'On Android, Secondo Clic installed as an app appears in the “Share” menu of WhatsApp and Telegram: forward a message and it is checked.',
    licence: 'Data: Italian Open Data Licence 2.0 (AIFA and Ministry of Health). Software: PolyForm Noncommercial 1.0.0.',
    footer: 'Secondo Clic does not replace a pharmacist or doctor. It gives evidence, not guarantees.',
    source: 'Source code',
    offline: 'The measurements could not be loaded. Reload the page.',
    cmd: 'npm run setup\nnpm test                             \nnode tools/eval/run-eval.mjs           # labelled cases\nnode tools/eval/register-eval.mjs      # Ministry register',
    facts: m => [
      ['AIFA · Medicines database', `${m.data.medicines.names.toLocaleString('en-GB')} medicines and ${m.data.medicines.ingredients.toLocaleString('en-GB')} active ingredients with their dispensing class`, m.data.medicines.built],
      ['AIFA · Authorised packs', `${m.data.packs.packages.toLocaleString('en-GB')} packs (AIC codes) of ${m.data.packs.products.toLocaleString('en-GB')} products`, m.data.packs.built],
      ['Ministry of Health · Authorised online sellers', `${m.data.register.sites.toLocaleString('en-GB')} sites, ${m.data.register.regions} regions and autonomous provinces`, m.data.register.built],
      ['Ministry of Health · Pharmacies and parafarmacie', `${m.data.sellers.count.toLocaleString('en-GB')} active outlets with VAT number; ${m.data.pharmaciesGeo.count.toLocaleString('en-GB')} pharmacies with coordinates`, m.data.sellers.built],
      ['AIFA · Medicines in shortage', `${m.data.shortages.count.toLocaleString('en-GB')} medicines with AIFA’s advice`, m.data.shortages.updated],
    ],
    measures: m => [
      [`${m.cases.scamRed} / ${m.cases.scams}`, 'simulated offers → AIFA restriction (red)'],
      [`${m.cases.scamAmber} / ${m.cases.scams}`, 'simulated offers → stop and check (amber)'],
      [`${m.cases.falseRed} / ${m.cases.nonScams}`, 'legitimate texts, questions and news → “Don’t buy” (false alarms)'],
      [`${m.cases.questionsAdvised} / ${m.cases.questions}`, 'questions about a medicine → advice, not a verdict'],
      [`${m.register.green.toLocaleString('en-GB')} / ${m.register.sites.toLocaleString('en-GB')}`, 'register sites → green'],
      [`${m.register.flagged.toLocaleString('en-GB')} / ${m.register.lookalikes.toLocaleString('en-GB')}`, `generated imitations (-shop, doubled letter, other TLD) → resemblance warning (${m.register.genericControls} generic-name controls)`],
      [`${m.register.falseRed} / ${m.register.unregistered}`, 'domains from real, unregistered pharmacy names → red (must be 0)']
    ],
    limitList: [
      'A check gives evidence, not a guarantee: it does not replace a pharmacist or doctor.',
      'The register and the AIFA data are dated copies: a seller authorised after that date shows as “to check”, never as “not authorised”.',
      'The test cases are texts written by the team: accuracy on real screenshots also depends on OCR reading.',
      'A registered AIC code proves the pack exists in Italy, not that the box in hand is genuine.',
      'The list of unauthorised substances is curated by hand and checked against the AIFA database: it is not exhaustive.',
    ],
    at: 'updated'
  }
};
// The rules, as the engine applies them. src: a key of SecondoClic.SOURCES (engine.js).
const RULES = [
  { it: ['Sostanza da verificare', 'Le sostanze sperimentali o assenti dalla copia AIFA richiedono un controllo con il medico o il farmacista.'], en: ['Substance to check', 'Ask a doctor or pharmacist to check experimental substances and entries absent from the AIFA snapshot.'], src: 'aifa' },
  { it: ['Ricetta', 'Rosso solo quando il testo offre esplicitamente un medicinale che la copia AIFA indica come soggetto a ricetta.'], en: ['Prescription', 'Red requires an explicit offer in the text for a medicine listed as prescription only in the AIFA snapshot.'], src: 'aifa' },
  { it: ['“Senza ricetta”, “ricetta inclusa”', 'Un venditore autorizzato non le promette mai. La categoria “farmaci senza obbligo di ricetta” non è una promessa.'], en: ['“No prescription”, “prescription included”', 'An authorised seller never promises them. The category label “farmaci senza obbligo di ricetta” is not a promise.'], src: 'law' },
  { it: ['“Solo per ricerca”, “compounded”', 'I travestimenti tipici di peptidi e farmaci sperimentali venduti a persone.'], en: ['“Research use only”, “compounded”', 'The usual disguises for peptides and experimental drugs sold to people.'], src: 'glp1Alert' },
  { it: ['Nome alterato', 'Un nome scritto con lettere o numeri insoliti genera un avviso.'], en: ['Altered name', 'An unusual spelling with added letters or digits produces an advisory warning.'], src: 'aifaReport' },
  { it: ['Canale', 'Solo siti di farmacie e parafarmacie autorizzate: mai chat, social o marketplace. Un contatto di assistenza nel footer non è un canale di vendita.'], en: ['Channel', 'Only websites of authorised pharmacies and parafarmacie: never chats, social networks or marketplaces. A support contact in a footer is not a sales channel.'], src: 'law' },
  { it: ['Registro del Ministero', 'Verde solo per un unico indirizzo riportato nella voce ufficiale, con www normalizzato. Un sottodominio richiede una propria voce. Se il sito aperto ha un indirizzo diverso, va verificato separatamente.'], en: ['Ministry register', 'Green applies to one address listed in the official entry, with www normalized. A subdomain needs its own entry. A different destination address needs a separate check.'], src: 'directory' },
  { it: ['Trucchi nell’indirizzo', 'Nome esca prima della “@”, lettere di altri alfabeti o accentate che sembrano uguali (anche in punycode), link accorciati che nascondono il sito.'], en: ['Address tricks', 'A decoy name before the “@”, letters from other alphabets or with accents that look the same (punycode too), shortened links that hide the site.'], src: 'directory' },
  { it: ['Logo comune UE', 'Deve aprire la scheda del venditore su salute.gov.it. Un link alla home del Ministero, o alla scheda di un altro, è un trucco.'], en: ['EU common logo', 'It must open the seller’s own entry on salute.gov.it. A link to the Ministry home page, or to someone else’s entry, is a trick.'], src: 'logo' },
  { it: ['Partita IVA', 'Un errore formale o un numero associato a un altro indirizzo genera un avviso.'], en: ['VAT number', 'A format error or a number listed for another address produces an advisory warning.'], src: 'pharmacies' },
  { it: ['Età del dominio', 'Una registrazione recente invita a verificare l’indirizzo nell’elenco ufficiale.'], en: ['Domain age', 'A recent registration is a cue to verify the address in the official list.'], src: 'rdap' },
  { it: ['Segnali dell’offerta', 'Richieste di pagamento insolite, pacchi anonimi, promesse miracolose e fretta mostrano un avviso.'], en: ['Offer signals', 'Unusual payment requests, anonymous parcels, miracle promises and urgency show an advisory warning.'], src: 'aifaReport' },
  { it: ['Confezione già arrivata', 'Un codice AIC trovato nella copia AIFA identifica la voce, che può risultare sospesa. Indizi di altri mercati, codici incerti o discordanti e data passata richiedono conferma.'], en: ['Pack already arrived', 'An AIC code identifies the entry in the AIFA snapshot, which may be marked as suspended. Foreign markers, uncertain or conflicting codes and passed expiry dates need confirmation.'], src: 'aifa' },
  { it: ['Notizie e domande', 'Un titolo di giornale o una domanda non è un’offerta: consiglio, non verdetto.'], en: ['News and questions', 'A headline or a question is not an offer: advice, not a verdict.'], src: 'aifa' }
];

const $ = id => document.getElementById(id);
let lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'it';
let metrics = null, offline = false;
const t = () => copy[lang];
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

let wall = null, wallKey = '';
function render() {
  document.documentElement.lang = lang;
  const c = t();
  for (const node of document.querySelectorAll('[data-t]')) { const v = c[node.dataset.t]; if (typeof v === 'string') node.textContent = v; }
  for (const code of ['it', 'en']) $(code).setAttribute('aria-pressed', String(code === lang));
  $('cmd').textContent = c.cmd;
  $('limits').replaceChildren(...c.limitList.map(x => el('li', null, x)));
  // Rules, with their official sources from the engine.
  const sources = window.SecondoClic?.SOURCES || {};
  $('rules').replaceChildren(...RULES.map(r => {
    const tr = el('tr'), [name, rule] = r[lang], src = sources[r.src];
    const td = el('td');
    if (src) { const a = el('a', null, src.label[lang]); a.href = src.url; a.target = '_blank'; a.rel = 'noopener'; td.append(a); }
    tr.append(el('td', null, name), el('td', null, rule), td);
    return tr;
  }));
  // Bookmarklet: sends the page address and the selected text to this very deployment.
  const base = location.origin + location.pathname.replace(/[^/]*$/, 'checker.html');
  $('bookmarklet').href = `javascript:(function(){var s=String(window.getSelection&&getSelection()||'').trim();location.href='${base}?lang=${lang}&q='+encodeURIComponent(location.href+(s?'\\n'+s:''));})();`;
  if (offline) { $('status').textContent = c.offline; return; }
  if (!metrics) return;
  const m = metrics;
  $('status').textContent = '';
  $('tiles').replaceChildren(...[
    ['scams', `${m.cases.scamRed}/${m.cases.scams}`, ''], ['falseRed', `${m.cases.falseRed}/${m.cases.nonScams}`, ''],
    ['green', `${m.register.green.toLocaleString(lang === 'en' ? 'en-GB' : 'it-IT')}/${m.register.sites.toLocaleString(lang === 'en' ? 'en-GB' : 'it-IT')}`, ''],
    ['fakes', `${m.register.flagged.toLocaleString(lang === 'en' ? 'en-GB' : 'it-IT')}/${m.register.lookalikes.toLocaleString(lang === 'en' ? 'en-GB' : 'it-IT')}`, '']
  ].map(([k, v, cls]) => { const d = el('div', 'tile ' + cls); d.append(el('strong', null, v), el('span', null, c.tiles[k])); return d; }));
  $('tilesNote').textContent = c.tilesNote(m);
  $('data').replaceChildren(...c.facts(m).map(([name, what, at]) => { const li = el('li'); li.append(el('strong', null, name), document.createTextNode(`: ${what} (${c.at} ${at})`)); return li; }));
  $('tests').replaceChildren(...c.measures(m).map(([n, what]) => { const li = el('li'); li.append(el('strong', null, n), document.createTextNode(' ' + what)); return li; }));
}

for (const code of ['it', 'en']) $(code).addEventListener('click', () => {
  lang = code;
  const url = new URL(location.href); url.searchParams.set('lang', code); history.replaceState(null, '', url);
  render();
});
render();
fetch('./data/metrics.json').then(r => r.ok ? r.json() : Promise.reject(new Error(String(r.status))))
  .then(m => { metrics = m; render(); })
  .catch(() => { offline = true; render(); });
