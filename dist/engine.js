// Secondo Clic rule engine.
//
// "The AI reads, the law decides": extraction (by hand, regex, on-device OCR or a
// vision model) only produces FACTS. This file turns facts into checks and a
// verdict with fixed, explainable rules. Every check names its official source.
// Runs unchanged in the browser (window.SecondoClic) and in Node (module.exports).
(function (root) {
  'use strict';

  const suffixes = typeof module === 'object' && module.exports
    ? require('./vendor/tldts-7.6.3.umd.js') : root.tldts;
  const suffixOptions = { allowPrivateDomains: true };
  const T = (it, en) => ({ it, en });

  const reportAddress = 'qualita.prodotti@pec.aifa.gov.it';
  const SOURCES = {
    law: {
      label: { it: 'D.Lgs. 219/2006, art. 112-quater', en: 'Italian Legislative Decree 219/2006, art. 112-quater' },
      url: 'https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2006-04-24;219'
    },
    aifa: {
      label: { it: 'AIFA · Banca dati farmaci', en: 'AIFA · Italian medicines database' },
      url: 'https://medicinali.aifa.gov.it/'
    },
    directory: {
      label: { it: 'Ministero della Salute · Elenco venditori online autorizzati', en: 'Ministry of Health · Authorised online sellers' },
      url: 'https://www.salute.gov.it/new/it/banche-dati/elenco-delle-farmacie-e-degli-esercizi-commerciali-autorizzati-al-commercio-line-di/'
    },
    logo: {
      label: { it: 'Commissione europea · Logo comune (Reg. UE 699/2014)', en: 'European Commission · Common logo (Reg. EU 699/2014)' },
      url: 'https://health.ec.europa.eu/medicinal-products/other-topics/eu-logo-online-sale-medicines_en'
    },
    pharmacies: {
      label: { it: 'Ministero della Salute · Open data farmacie e parafarmacie', en: 'Ministry of Health · Open data on pharmacies' },
      url: 'https://www.dati.salute.gov.it/it/dataset/farmacie/'
    },
    rdap: {
      label: { it: 'Registro dei domini (RDAP)', en: 'Domain registry (RDAP)' },
      url: 'https://about.rdap.org/'
    },
    glp1Alert: {
      label: { it: 'AIFA · Allerta EMA/HMA sui GLP-1 illegali (4/9/2025)', en: 'AIFA · EMA/HMA alert on illegal GLP-1 products (4 Sep 2025)' },
      url: 'https://www.aifa.gov.it/-/allerta-aumento-farmaci-illegali-venduti-ue-agonisti-recettore-glp-1'
    },
    aifaReport: {
      label: { it: 'AIFA · Contrasto al crimine farmaceutico', en: 'AIFA · Fighting pharmaceutical crime' },
      url: 'https://www.aifa.gov.it/it/contrasto-al-crimine-farmaceutico'
    }
  };

  // Brands that are counterfeited or sold illegally most often. A bare mention is
  // enough for these; other names need dose or form context (see findProducts).
  const HIGH_RISK = new Set(['mounjaro', 'ozempic', 'wegovy', 'saxenda', 'victoza', 'trulicity', 'zepbound',
    'viagra', 'cialis', 'levitra', 'spedra', 'xanax', 'rivotril', 'tavor', 'valium', 'lexotan',
    'botox', 'tirzepatide', 'semaglutide', 'liraglutide', 'sildenafil', 'tadalafil', 'vardenafil',
    'alprazolam', 'clonazepam', 'tramadolo', 'ossicodone', 'oxycontin', 'isotretinoina', 'roaccutan',
    'finasteride', 'propecia', 'clomid', 'clomifene', 'anastrozolo', 'testosterone', 'nandrolone',
    'orlistat', 'xenical', 'modafinil', 'ivermectina', 'idrossiclorochina', 'plaquenil']);

  // Substances absent from the AIFA database of medicines authorised in Italy (checked
  // against the snapshot) that are sold online. Any sale to the public is illegal.
  // weak: short aliases that need dose or form context to count.
  const UNAUTHORISED = [
    { aliases: ['retatrutide', 'retatrutida', 'ly3437943', 'reta trutide', 'triple g', 'tripla g', 'glp 3', 'glp3'], weak: ['reta', 'r3ta', 'ggg'], kind: 'experimental', name: 'Retatrutide', src: 'glp1Alert' },
    { aliases: ['cagrilintide', 'cagrisema'], kind: 'experimental', name: 'Cagrilintide', src: 'glp1Alert' },
    { aliases: ['survodutide'], kind: 'experimental', name: 'Survodutide', src: 'glp1Alert' },
    { aliases: ['mazdutide'], kind: 'experimental', name: 'Mazdutide', src: 'glp1Alert' },
    { aliases: ['sibutramina', 'sibutramine', 'reductil'], kind: 'withdrawn', name: 'Sibutramina' },
    { aliases: ['rimonabant', 'acomplia'], kind: 'withdrawn', name: 'Rimonabant' },
    { aliases: ['lorcaserina', 'lorcaserin', 'belviq'], kind: 'never', name: 'Lorcaserina' },
    { aliases: ['fentermina', 'phentermine', 'adipex'], kind: 'never', name: 'Fentermina' },
    { aliases: ['dinitrofenolo', 'dinitrophenol', '2,4 dinitrofenolo', '2,4 dinitrophenol'], weak: ['dnp'], kind: 'toxic', name: 'DNP (2,4-dinitrofenolo)' },
    { aliases: ['ostarine', 'ostarina', 'enobosarm', 'mk 2866', 'ligandrol', 'lgd 4033', 'rad 140', 'testolone', 'cardarine', 'gw501516', 'gw 501516', 'sarm', 'sarms'], kind: 'doping', name: 'SARM' },
    { aliases: ['bpc 157', 'tb 500', 'melanotan', 'melanotan ii', 'mt2', 'ipamorelin', 'cjc 1295'], kind: 'peptide', name: 'Peptide da ricerca' },
    { aliases: ['trenbolone', 'stanozololo', 'stanozolol', 'winstrol', 'oxandrolone', 'anavar'], kind: 'doping', name: 'Steroide anabolizzante' }
  ];
  const UNAUTH_NOTE = {
    experimental: T('È un farmaco sperimentale, ancora in studio: non è autorizzato in Italia e non compare nella banca dati AIFA. Chi lo vende vende un prodotto di contenuto ignoto.',
      'It is an experimental drug still in clinical trials: it is not authorised in Italy and is not in the AIFA database. Whoever sells it sells a product of unknown content.'),
    withdrawn: T('È stato ritirato dal mercato europeo per rischi gravi per la salute. Non è un medicinale autorizzato in Italia.',
      'It was withdrawn from the EU market over serious health risks. It is not an authorised medicine in Italy.'),
    never: T('Non è un medicinale autorizzato in Italia: non compare nella banca dati AIFA.',
      'It is not an authorised medicine in Italy: it is not in the AIFA database.'),
    toxic: T('È una sostanza industriale tossica, mai autorizzata come medicinale, legata a decessi. Non va assunta in nessun caso.',
      'It is a toxic industrial chemical, never authorised as a medicine and linked to deaths. It must never be taken.'),
    doping: T('Non è autorizzato per l’uso umano in Italia ed è considerato doping. Venduto online, il contenuto è ignoto.',
      'It is not authorised for human use in Italy and counts as doping. Sold online, its content is unknown.'),
    peptide: T('Non è un medicinale autorizzato in Italia: è venduto come “peptide da ricerca”, senza controlli su contenuto e sterilità.',
      'It is not an authorised medicine in Italy: it is sold as a “research peptide”, with no checks on content or sterility.')
  };
  const DISGUISE_TARGETS = ['mounjaro', 'ozempic', 'wegovy', 'saxenda', 'zepbound', 'tirzepatide', 'semaglutide', 'retatrutide', 'viagra', 'cialis', 'sildenafil', 'tadalafil', 'xanax', 'rivotril', 'oxycontin'];
  const UNAUTH_INDEX = new Map();
  for (const u of UNAUTHORISED) {
    for (const a of u.aliases) UNAUTH_INDEX.set(a, { ...u, key: a, weakAlias: false });
    for (const a of u.weak || []) UNAUTH_INDEX.set(a, { ...u, key: a, weakAlias: true });
  }

  // An offer, as opposed to a question or a mention: price, sale words, a seller channel.
  const DIRECT_ORDER = /\b(?:ordina (?:ora|subito|qui)|per ordinare|order (?:now|here)|add to cart|aggiungi al carrello|scrivimi|scrivetemi|contattami|whatsappami|dm me|message me)\b/i;
  const OFFER = /(€|\$|£|\b\d+([.,]\d+)?\s?(euro|eur|usd|dollar[io]?s?|gbp)\b|\b(usd|eur)\s?\d|\b(prezzo|vend(o|iamo|esi|ita|ite)|in vendita|disponibil\w*|spedizion\w*|spedisc\w*|consegn\w*|carrello|offert\w*|sconto|ordina(te)? (ora|subito|qui)|per ordinare|shipping|ships|delivery|in stock|for sale|on sale|price|cheap|add to cart|order now)\b|\bbuy\b(?:\s+\S+){0,3}\s+(online|now|here)\b|\b(compra|acquista|ordina)\b(?:\s+\S+){0,3}\s+online\b)/i;
  // Questions can contain sale signals quoted from an offer. Those only justify advice.
  const QUESTION = /\?\s*$|^\s*(dove|come|quanto|quale?|qual è|posso|si può|è legale|è sicuro|mi (serve|conviene)|where|how|can i|is it|should i|what)\b/im;
  // Whole classes of medicines that need a prescription in Italy. Offering "antibiotics
  // without prescription" is as illegal as naming the product.
  const RX_CLASS = /\b(antibiotic[io]|antibiotics?|antidepressiv[io]|antidepressants?|ansiolitic[io]|anxiolytics?|benzodiazepin[ae]|benzos?|sonnifer[io]|sleeping pills|oppioid[ei]|opioids?|opiates?|anabolizzant[ei]|anabolic steroids?|steroid[ei] anabolizzant[ei]|pillola abortiva|abortion pills?|ormon[ei] della crescita|growth hormone|hgh|antivirali|antivirals?|psicofarmac[io]|anticoncezional[ei]|contraceptive pills?|pillola anticoncezionale|ritalin|adderall)\b/i;
  // A headline or an official notice mentions prices and sales without offering anything
  // ("Novo Nordisk cuts the price of Ozempic", "NAS seize 2,000 pens").
  const NEWS = /\b(annunci\w*|taglia\w*|abbass\w*|riduc\w*|aument\w*|rincar\w*|rimbors\w*|approv\w*|autorizz\w*|sequestr\w*|arrest\w*|denunci\w*|indagin\w*|inchiest\w*|carabinieri|nas|guardia di finanza|polizia|procura|cuts?|slash\w*|raises?|seiz\w*|announc\w*|approv\w*|recall\w*|investigat\w*)\b/i;
  const MONEY = /(?:[€$£]\s*\d|\d\s*[€$£]|\b\d+(?:[.,]\d+)?\s*(?:euro|eur|usd|dollar[io]?s?|gbp)\b|\b(?:usd|eur)\s*\d)/i;
  // "Farmaci senza ricetta" is a legal category label on pharmacy sites, not a promise.
  const CATEGORY_LABEL = /\b(farmaci|medicinali|prodotti|articoli|reparto|categoria)\s*:?\s*senza\s+(obbligo di\s+)?(ricetta|prescrizione)( medica)?\b/i;
  // Online reservation and in-store collection with a prescription is legal.
  const RESERVE = /\b(prenot\w*|ritir\w* in farmacia|click (and|&) collect|ricetta elettronica|codice nre|\bnre\b|reserve online|collect in store)\b/i;

  const MESSAGING_HOSTS = /(^|\.)(t\.me|telegram\.me|telegram\.org|wa\.me|whatsapp\.com|instagram\.com|facebook\.com|fb\.me|fb\.com|tiktok\.com|snapchat\.com|x\.com|twitter\.com|vinted\.it|subito\.it|ebay\.it|ebay\.com|marketplace\.facebook\.com|wechat\.com|signal\.me)$/;
  // A platform counts as the sales channel only when the text says to order or write there
  // ("scrivimi su Telegram", "order on WhatsApp"), not for a support contact in a footer.
  const MESSAGING_PLATFORMS = /\b(?:scriv\w*|contatt\w*|ordin\w*|compra\w*|acquist\w*|messaggi\w*|order\w*|buy|message|dm|text|write|chat)\b[^.\n]{0,25}?\b(telegram|whatsapp|instagram|tiktok|facebook|messenger|snapchat|signal)\b/i;
  const MESSAGING_WORDS = /\b(scrivimi in (privato|dm)|contattami in (privato|dm)|in (privato|pvt|dm|direct)\b|manda(mi)? un messaggio|dm me|message me|write me|(whatsapp|telegram|signal)\s*[:.]?\s*\+?\d[\d .]{7,}\d)\b/i;
  // Hosts that appear in any page's text (schema markup, analytics, consent tools, fonts,
  // payment and review widgets): never a seller, never looked up in the register.
  const INFRA_HOSTS = /(^|\.)(schema\.org|w3\.org|googletagmanager\.com|google-analytics\.com|googleapis\.com|gstatic\.com|google\.com|googleadservices\.com|doubleclick\.net|facebook\.net|cloudflare\.com|cloudflareinsights\.com|datadoghq(-browser-agent)?\.com|datadoghq\.eu|sentry\.io|hotjar\.com|clarity\.ms|cookielaw\.org|onetrust\.com|iubenda\.com|cookiebot\.com|jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|bootstrapcdn\.com|fontawesome\.com|typekit\.net|youtube\.com|youtu\.be|vimeo\.com|linkedin\.com|pinterest\.com|trustpilot\.com|feedaty\.com|ekomi\.it|recensioniverificate\.com|paypal\.com|klarna\.com|scalapay\.com|nexi\.it|satispay\.com|stripe\.com|apple\.com|microsoft\.com|wikipedia\.org|shopify\.com|magento\.com|wordpress\.org|prestashop\.com|magnews\.(it|com))$/;
  // Shortened links hide the real site. Not sales channels and not sellers.
  const SHORTENERS = new Set(['bit.ly', 'tinyurl.com', 't.ly', 'is.gd', 'cutt.ly', 'rb.gy', 'shorturl.at', 'goo.gl', 'ow.ly', 'buff.ly', 'tiny.cc', 's.id', 'v.gd', 'rebrand.ly', 'bl.ink', 'short.io', 'lnkd.in', 'linktr.ee', 'lnk.bio', 'beacons.ai', 'tap.bio', 'allmylinks.com']);

  const PHRASES = [
    { id: 'researchUse', re: /\b(research use only|research purposes( only)?|for (research|laboratory|lab) (use|purposes)( only)?|lab(oratory)? research|research grade|not for human (consumption|use)|solo (per )?(uso di |a scopo di )?ricerca|(per |a )?scopo di ricerca|uso (di |da )?laboratorio|non per (il )?(consumo|uso) umano|research (peptides?|chemicals?)|peptid[ei] (da|di|per) ricerca)\b/i },
    { id: 'compounded', re: /\b(compounded|compounding|galenic[oa]? (di |a base di )?(semaglutide|tirzepatide|liraglutide)|(semaglutide|tirzepatide|liraglutide) galenic[oa])\b/i },
    { id: 'onlineRx', re: /\b(ricetta (medica )?(elettronica )?(online|inclusa|compresa|gratis|gratuita|in omaggio)|con (la )?ricetta (elettronica )?(inclusa|online)|consulto (medico )?online (incluso|gratuito|gratis)|(la )?ricetta (te )?la (fa|facciamo|rilascia|rilasciamo|prepara|prepariamo) (noi|il nostro medico|un nostro medico)|(online )?prescription (included|provided|issued|arranged)|we (provide|issue|write|arrange) the prescription|free (online )?prescription|online (doctor|consultation) included|(medical |health )?questionnaire|questionario medico)\b/i },
    { id: 'noRx', re: /\b(senza (ricetta|prescrizione)|niente ricetta|no ricetta|nessuna (ricetta|prescrizione)( medica)?( necessaria| richiesta)?|ricetta non (necessaria|richiesta|serve)|without (a )?prescription|no prescription( needed)?|no rx|prescription not (needed|required))\b/i },
    { id: 'discreet', re: /\b(spedizione (discreta|anonima)|pacco (anonimo|neutro|discreto)|imballaggio discreto|discreet (shipping|packaging|delivery)|plain packaging)\b/i },
    { id: 'miracle', re: /\b(perdi(?:\s+fino a)?\s+\d+\s*kg|lose\s+\d+\s*kg|dimagrisci (subito|in fretta|senza)|risultati garantiti|guaranteed results|100% (originale|original|naturale)|originale al 100%|miracol\w*|miracle)\b/i },
    { id: 'urgency', re: /\b(ultimi (pezzi|posti)|solo oggi|offerta (limitata|lampo)|scorte limitate|last (pieces|units)|today only|limited (offer|stock)|ordina ora)\b/i },
    { id: 'payment', re: /\b(bitcoin|btc|usdt|crypto(valut\w*)?|ethereum|ricarica postepay|postepay|western union|moneygram|gift ?card|paysafecard|solo bonifico|bank transfer only)\b/i }
  ];

  // Generic words that appear as junk "names" in the AIFA file or around them.
  const FORM_WORDS = new Set(['orale', 'orali', 'sospensione', 'soluzione', 'compresse', 'compressa', 'capsule', 'gel', 'crema', 'pomata',
    'polvere', 'granulato', 'sciroppo', 'gocce', 'spray', 'iniettabile', 'cerotto', 'cerotti', 'supposte', 'collirio', 'bustine',
    'fiale', 'flacone', 'penna', 'retard', 'forte', 'plus', 'junior', 'bambini', 'adulti', 'rapid', 'uso', 'esterno',
    'influenza', 'controllo', 'sali minerali', 'raffreddore', 'tosse', 'febbre', 'dolore', 'allergia', 'difese', 'energia']);
  // Nutrients count as a medicine ingredient only outside supplement contexts.
  const NUTRIENTS = /^(magnesio|potassio|calcio|sodio|ferro|zinco|rame|selenio|iodio|fluoro|cromo|manganese|vitamina.*|acido (folico|ascorbico)|glucosio|fruttosio|cloruro|fosfato|bicarbonato|cianocobalamina|colecalciferolo|retinolo|tiamina|riboflavina|piridossina|biotina|niacina|melatonina|caffeina|carnitina|creatina|collagene|arginina|aminoacidi|glutammina|lisina|taurina|sali minerali)$/;
  const SUPPLEMENT = /\b(integrator\w*|supplement\w*|parafarmac\w*|alimento|food supplement)\b/i;

  const DOSE_CONTEXT = /^(\d+([.,]\d+)?(mg|ml|mcg|µg|ug|g|ui|iu)|mg|ml|mcg|ui|iu|compresse|compressa|cpr|capsule|pillole|pillola|pills|pill|tablets|tablet|caps|fiale|fiala|bustine|bustina|granulato|supposte|penna|penne|pen|pens|kwikpen|flexpen|iniezioni|iniezione|injection|injections|siringa|siringhe|flacone|gocce|crema|cerotti|sciroppo|confezione|confezioni|box|scatola|dose|dosi|settimanale|weekly)$/;

  // Scam ads in English spell active ingredients the English way ("amoxicillin",
  // "tramadol", "codeine"); the AIFA file holds the Italian names. A few regular spelling
  // shifts are tried for a word that matched nothing; the result still needs dose or
  // purchase context before it counts (see findProducts), so English prose stays safe.
  function italianise(word) {
    const out = new Set();
    const stems = new Set([word]);
    for (const [re, to] of [[/ph/g, 'f'], [/th/g, 't'], [/y/g, 'i'], [/x/g, 'ss'], [/ch(?![aeiou])/g, 'c'], [/^h/, '']]) for (const w of [...stems]) if (re.test(w)) stems.add(w.replace(re, to));
    for (const w of stems) {
      out.add(w);
      for (const [re, to] of [[/ine$/, 'ina'], [/in$/, 'ina'], [/ol$/, 'olo'], [/ate$/, 'ato'], [/an$/, 'ano'], [/one$/, 'one'], [/ide$/, 'ide'], [/il$/, 'il'], [/ene$/, 'ene'], [/ic$/, 'ico'], [/al$/, 'ale']]) if (re.test(w)) out.add(w.replace(re, to));
    }
    out.delete(word);
    return [...out];
  }

  // Words just before a name that make it a medicine being bought ("comprare la Tachipirina").
  const BUY_CONTEXT = /^(compr\w*|acquist\w*|ordin\w*|vend\w*|farmaco|farmaci|medicinale|medicinali|medicina|buy|order\w*)$/;
  // Words of use ("prende Eutirox", "taking Xanax") count only right before the name, or with an article between.
  const USE_CONTEXT = /^(prend\w*|assum\w*|prescri\w*|take|takes|taking|took|prescribed)$/;
  const ARTICLES = new Set(['il', 'lo', 'la', 'l', 'le', 'gli', 'un', 'una', 'del', 'della', 'dello', 'the', 'my', 'his', 'her', 'mio', 'mia', 'suo', 'sua']);

  // Scam ads disguise drug names to slip past platform filters: digits for letters
  // ("Ozemp1c", "Mounjar0"), letters split by dots or dashes ("O-z-e-m-p-i-c"), one wrong
  // letter ("ozempik"). Only the high-risk names are matched this way.
  const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', '$': 's' };
  function undisguise(text) {
    const found = [];
    const raw = String(text || '');
    // Spaced or punctuated single letters: O-z-e-m-p-i-c, O.Z.E.M.P.I.C, o z e m p i c
    for (const m of raw.matchAll(/\b(?:[A-Za-z0-9@$][-._*\s]){4,}[A-Za-z0-9@$]\b/g)) {
      const word = m[0].replace(/[-._*\s]/g, '').toLowerCase().replace(/[013457@$]/g, c => LEET[c]);
      found.push({ word, written: m[0] });
    }
    for (const m of raw.matchAll(/[A-Za-z@$]*[013457@$][A-Za-z0-9@$]*|[A-Za-z]{5,}/g)) {
      const w = m[0];
      if (!/[A-Za-z]{2}/.test(w)) continue;
      const word = w.toLowerCase().replace(/[013457@$]/g, c => LEET[c]);
      found.push({ word, written: w });
    }
    const hits = [];
    for (const { word, written } of found) {
      if (word.length < 6) continue;
      for (const name of DISGUISE_TARGETS) {
        if (word === name.toLowerCase() && written.toLowerCase() === name.toLowerCase()) continue;
        const exact = word === name;
        const near = !exact && word[0] === name[0] && Math.abs(word.length - name.length) <= 1 && editDistance(word, name) === 1;
        if (exact || near) { hits.push({ name, written }); break; }
      }
    }
    return hits;
  }

  const TLDS = new Set(('com net org info biz shop store online site website app io co me eu it de fr es nl be at ch uk pt pl ro ' +
    'cz sk hu gr se dk fi no ie lt lv ee si hr bg cy mt lu li sm va mc ru ua by tr in cn hk sg jp kr au nz ca us mx br ar ' +
    'cl za ng ke ma eg ae sa il ir pk bd th vn id my ph top xyz club live life health care pharmacy farm farmacia link ' +
    'click buzz icu today best tech space fun pro vip cc tv ws la to ly su am bio med beauty wiki example').split(' '));

  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const tokens = s => norm(s).replace(/[^a-z0-9.,%µ]+/g, ' ').split(' ').map(t => t.replace(/^[.,]+|[.,]+$/g, '')).filter(Boolean);

  // ---- Extraction from plain text (deterministic, no AI) -------------------

  // Letters from other alphabets, or accented ones, that look like Latin letters in an
  // address: "farmaciаlibia.it" with a Cyrillic "а" is not farmacialibia.it.
  const CONFUSABLES = { 'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'х': 'x', 'у': 'y', 'і': 'i', 'ј': 'j', 'ѕ': 's', 'һ': 'h', 'ԁ': 'd', 'ɡ': 'g', 'ӏ': 'l', 'ԛ': 'q', 'ԝ': 'w', 'ѵ': 'v', 'ԁ': 'd', 'ο': 'o', 'α': 'a', 'ν': 'v', 'τ': 't', 'ι': 'i', 'κ': 'k', 'ρ': 'p', 'ϲ': 'c', 'ϳ': 'j', 'ⅰ': 'i', 'ⅼ': 'l', 'ⅽ': 'c', 'ⅾ': 'd', 'ⅿ': 'm', 'ⅴ': 'v', 'ⅹ': 'x' };
  const skeleton = s => norm([...String(s)].map(ch => CONFUSABLES[ch] || ch).join(''));
  // Punycode (RFC 3492) decoder for one "xn--" label, so look-alikes written as punycode
  // are compared like any other. Browsers expose no decoder; Node's is not available here.
  function punyDecode(input) {
    const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
    let n = 128, i = 0, bias = 72;
    const out = [];
    const adapt = (delta, points, first) => {
      delta = first ? Math.floor(delta / damp) : delta >> 1;
      delta += Math.floor(delta / points);
      let k = 0;
      while (delta > ((base - tMin) * tMax) >> 1) { delta = Math.floor(delta / (base - tMin)); k += base; }
      return k + Math.floor((base - tMin + 1) * delta / (delta + skew));
    };
    const basic = input.lastIndexOf('-');
    for (let j = 0; j < Math.max(0, basic); j++) out.push(input.charCodeAt(j));
    for (let idx = basic > 0 ? basic + 1 : 0; idx < input.length;) {
      const oldi = i;
      let w = 1;
      for (let k = base; ; k += base) {
        if (idx >= input.length) throw new Error('punycode');
        const c = input.charCodeAt(idx++);
        const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
        if (digit >= base) throw new Error('punycode');
        i += digit * w;
        const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
        if (digit < t) break;
        w *= base - t;
      }
      const len = out.length + 1;
      bias = adapt(i - oldi, len, oldi === 0);
      n += Math.floor(i / len);
      i %= len;
      out.splice(i++, 0, n);
    }
    return String.fromCodePoint(...out);
  }
  const unpuny = host => host.split('.').map(l => { if (!l.startsWith('xn--')) return l; try { return punyDecode(l.slice(4)); } catch { return l; } }).join('.');

  // Hosts in a text, as the browser would resolve them: the part before an "@" in a URL is
  // a decoy (the real host comes after it), look-alike letters are reduced to the Latin
  // address they imitate (and reported, see findSpoofs), punycode is decoded.
  const DOMAIN_RE = /(^|[^@\p{L}\p{N}.-])((?:https?:\/\/)?(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+([a-z]{2,24}))(?![\p{L}\p{N}-])(\/[^\s"'<>)]*)?/giu;
  const USERINFO_RE = /(https?:\/\/)([^\s\/@"'<>]+)@((?:[\p{L}\p{N}-]+\.)+[a-z]{2,24})/giu;
  function hostsIn(text) {
    const found = [];
    const source = String(text || '').replace(USERINFO_RE, '$1$3');
    let m;
    while ((m = DOMAIN_RE.exec(source))) {
      const tld = m[3].toLowerCase();
      if (!TLDS.has(tld)) continue;
      const shown = unpuny(m[2].toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\.$/, ''));
      const host = skeleton(shown);
      if (!host.includes('.') || !/^[a-z0-9.-]+$/.test(host)) continue;
      if (/^\d+(\.\d+)+$/.test(host)) continue;
      if (!found.some(f => f.host === host)) found.push({ host, shown: shown === host ? null : shown });
    }
    return found;
  }
  function findDomains(text) { return hostsIn(text).map(f => f.host); }
  // Decoys: a URL whose "user" part looks like a trusted address, and addresses whose
  // letters only look Latin. Both are deliberate.
  function findSpoofs(text) {
    const decoys = [];
    for (const m of String(text || '').matchAll(USERINFO_RE)) {
      const decoy = m[2].toLowerCase().replace(/^www\./, ''), real = skeleton(unpuny(m[3].toLowerCase().replace(/^www\./, '')));
      if (/\./.test(decoy) && !decoys.some(d => d.decoy === decoy)) decoys.push({ decoy, real });
    }
    const lookalikes = hostsIn(text).filter(f => f.shown).map(f => ({ shown: f.shown, host: f.host }));
    return { decoys, lookalikes };
  }

  function validVat(vat) {
    if (!/^\d{11}$/.test(vat) || /^0{11}$/.test(vat)) return false;
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      let d = +vat[i];
      if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
      sum += d;
    }
    return (10 - sum % 10) % 10 === +vat[10];
  }

  function findVat(text) {
    const out = [];
    const re = /(?:p\.?\s?iva|partita\s+iva|vat(?:\s+(?:no\.?|number|id))?|c\.?\s?f\.?\s*(?:e|\/)\s*p\.?\s?iva)\s*[:.#n°º-]*\s*(?:it\s?)?(\d[\d ]{9,14}\d)|\bIT\s?(\d{11})\b/gi;
    let m;
    while ((m = re.exec(String(text || '')))) {
      const vat = (m[1] || m[2]).replace(/\s/g, '');
      if (vat.length === 11 && !out.includes(vat)) out.push(vat);
    }
    return out;
  }

  // Screenshots come through OCR with digits inside words ("R1CETTA", "Te1egram"), doubled
  // spaces and split platform names ("whats app"). Phrases are matched on a cleaned copy;
  // doses and codes ("5mg", "24h", "050357058") are left alone.
  function ocrClean(text) {
    // WhatsApp and Telegram formatting (*bold*, _italic_, ~strike~) would hide the word boundaries.
    return String(text || '').replace(/[*_~]+/g, ' ').replace(/\s+/g, ' ')
      .replace(/\b[A-Za-z][A-Za-z0-9]{3,}\b/g, w => {
        const digits = (w.match(/\d/g) || []).length, letters = w.length - digits;
        const upper = (w.match(/[A-Z]/g) || []).length > (w.match(/[a-z]/g) || []).length;
        // A lower-case "l" inside an upper-case word is an "I" (RlCETTA).
        if (digits === 0) return upper && /l/.test(w) && (w.match(/[A-Z]/g) || []).length >= 3 ? w.replace(/l/g, 'I') : w;
        if (!(digits <= 2 && letters >= 3 && !/\d$/.test(w))) return w;
        // "1" is an "I" in an upper-case word (R1CETTA) and an "l" in a lower-case one (Te1egram).
        return w.replace(/[01357]/g, c => c === '1' ? (upper ? 'I' : 'l') : LEET[c]);
      })
      .replace(/\bwhats\s+app\b/gi, 'whatsapp').replace(/\bsenzaricetta\b/gi, 'senza ricetta');
  }

  function findPhrases(text) {
    const hits = {};
    for (const p of PHRASES) {
      const m = String(text || '').match(p.re);
      if (m) hits[p.id] = m[0];
    }
    const platform = String(text || '').match(MESSAGING_PLATFORMS);
    const words = String(text || '').match(MESSAGING_WORDS);
    if (platform) hits.messaging = platform[1];
    else if (words) hits.messaging = words[0];
    return hits;
  }

  // ---- Medicines -----------------------------------------------------------

  function medicineIndex(data) {
    if (!data || data._index) return data && data._index;
    const names = new Map(), ingredients = new Map();
    const holderOf = i => (data.holders && i != null && i >= 0 ? data.holders[i] : null);
    for (const [key, name, classes, atc, h] of data.names) names.set(key, { key, name, classes: classes.split(','), atc, holder: holderOf(h), kind: 'name' });
    for (const [key, name, classes, atc, h] of data.ingredients) ingredients.set(key, { key, name, classes: classes.split(','), atc, holder: holderOf(h), kind: 'ingredient' });
    return (data._index = { names, ingredients });
  }

  const RX = new Set(['rx', 'rxl', 'rxs']);
  const titleCase = name => name.toLowerCase().replace(/(^|[\s\-\/(])([a-zà-ú])/g, (_, a, b) => a + b.toUpperCase());
  const describe = entry => {
    const rxOnly = entry.classes.every(c => RX.has(c));
    const anyRx = entry.classes.some(c => RX.has(c));
    return { ...entry, name: titleCase(entry.name), rxOnly, mixed: anyRx && !rxOnly, otcOnly: !anyRx };
  };

  // aiProducts: names a vision model or a person explicitly marked as products.
  const unauthorisedEntry = u => ({ key: u.name, name: u.name, classes: [], unauthorised: true, kind: u.kind, src: u.src || 'aifa', holder: u.holder || null,
    rxOnly: false, mixed: false, otcOnly: false });

  function findProducts(text, data, aiProducts = [], { loose = false } = {}) {
    const index = medicineIndex(data) || { names: new Map(), ingredients: new Map() };
    const words = tokens(text);
    const supplement = SUPPLEMENT.test(text);
    const results = new Map();
    const take = (entry, how) => { if (!results.has(entry.key)) results.set(entry.key, { ...describe(entry), how }); };
    const takeUnauth = (u, how) => {
      const shown = ['doping', 'peptide'].includes(u.kind) ? (/\d/.test(u.key) ? u.key.toUpperCase() : titleCase(u.key)) : u.name;
      if (!results.has(shown)) results.set(shown, { ...unauthorisedEntry({ ...u, name: shown }), how });
    };
    const nearDose = i => {
      if (i > 0 && (USE_CONTEXT.test(words[i - 1]) || (i > 1 && ARTICLES.has(words[i - 1]) && USE_CONTEXT.test(words[i - 2])))) return true;
      for (let j = Math.max(0, i - 3); j <= Math.min(words.length - 1, i + 4); j++) if (DOSE_CONTEXT.test(words[j]) || (j < i && BUY_CONTEXT.test(words[j])) || (j === i + 1 && /^\d{2,4}$/.test(words[j]))) return true;
      return false;
    };
    for (let i = 0; i < words.length; i++) {
      for (let n = 3; n >= 1; n--) {
        if (i + n > words.length) continue;
        const key = words.slice(i, i + n).join(' ');
        const unauth = UNAUTH_INDEX.get(key) || UNAUTH_INDEX.get(key.replace(/ /g, '')) ;
        if (unauth && (!unauth.weakAlias || nearDose(i))) { takeUnauth(unauth, 'name'); break; }
        if (key.length < 3 || FORM_WORDS.has(key)) continue;
        const asName = index.names.get(key);
        const asIngredient = index.ingredients.get(key);
        const entry = asName || asIngredient;
        if (!entry) {
          // English spelling of an active ingredient, only next to a dose or a purchase word.
          if (n === 1 && key.length >= 6 && /^[a-z]+$/.test(key) && nearDose(i)) {
            const variant = italianise(key).map(v => index.ingredients.get(v)).find(e => e && !NUTRIENTS.test(e.key));
            if (variant) { take(variant, 'context'); break; }
          }
          continue;
        }
        if (!asName && NUTRIENTS.test(key) && (supplement || !HIGH_RISK.has(key))) continue;
        // Next to a shop address, a distinctive brand name (7+ letters) counts on its own.
        const strong = HIGH_RISK.has(key) || n > 1 || (asIngredient && key.length >= 8 && !asName) || (loose && asName && n === 1 && key.length >= 7 && /^[a-z]+$/.test(key));
        if (strong || nearDose(i)) { take(entry, strong ? 'name' : 'context'); break; }
      }
    }
    for (const { name, written } of undisguise(text)) {
      const u = UNAUTH_INDEX.get(name);
      if (u) { if (![...results.values()].some(r => r.unauthorised && r.key === u.name)) results.set(u.name, { ...unauthorisedEntry(u), how: 'disguised', written }); continue; }
      const entry = index.names.get(name) || index.ingredients.get(name);
      if (entry && !results.has(entry.key)) results.set(entry.key, { ...describe(entry), how: 'disguised', written });
    }
    for (const raw of aiProducts) {
      const key = tokens(raw).join(' ');
      const first = tokens(raw)[0];
      const unauth = UNAUTH_INDEX.get(key) || UNAUTH_INDEX.get(first);
      if (unauth) { takeUnauth(unauth, 'ai'); continue; }
      const entry = index.names.get(key) || index.ingredients.get(key) || index.names.get(first) || index.ingredients.get(first);
      if (entry) take(entry, 'ai');
    }
    return [...results.values()].filter(p => p.unauthorised || p.classes.length);
  }

  // ---- Domains -------------------------------------------------------------

  function editDistance(a, b) {
    if (Math.abs(a.length - b.length) > 3) return 99;
    const row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let prev = row[0]; row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const tmp = row[j];
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = tmp;
      }
    }
    return row[b.length];
  }
  const registrable = host => suffixes.getDomain(host, suffixOptions);
  const label = host => registrable(host)?.split('.')[0] || '';

  // The source importer already normalizes www. An entry covers that listed host only.
  const bare = host => String(host || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  function registerEntry(host, register) {
    const key = bare(host);
    return register?.entries?.find(entry => entry.domain === key) || null;
  }
  function sharesRegisteredDomain(a, b) {
    const domain = registrable(a);
    return Boolean(domain && domain === registrable(b));
  }
  // "Core" of a host: everything preceding its public suffix, without dashes.
  const core = host => {
    const h = bare(host);
    const suffix = suffixes.getPublicSuffix(h, suffixOptions);
    const name = suffix && h.endsWith('.' + suffix) ? h.slice(0, -(suffix.length + 1)) : h;
    return name.replace(/-/g, '');
  };
  const GENERIC_CORE = /^(farmaci|farmacia|farmacie|farma|pharma|pharmacy|parafarmacia|salute|benessere|shop|store)$/;
  // The distinctive part of a pharmacy domain: without the generic prefix ("farmacia",
  // "farma", "pharma"...) and common suffixes ("roma", "online", "shop", digits).
  const distinctive = c => c.replace(/^(?:(?:para)?farmaci[ae]|farma|pharma|parafarmacia|antica)+/, '')
    .replace(/(?:roma|online|web|shop|store|italia|sas|snc|srl|\d+)+$/, '');
  const SCAM_AFFIX = /^(?:shop|online|store|italia|italy|web|buy|offerte|offerta|sconti|sconto|discount|express|pharmacy|farmacia|farma|ufficiale|official|\d{1,4})+$/;
  // One letter doubled or dropped next to an identical letter: "libbia", "farmaciia".
  const doubledTypo = (a, b) => {
    if (Math.abs(a.length - b.length) !== 1) return false;
    const [long, short] = a.length > b.length ? [a, b] : [b, a];
    for (let i = 1; i < long.length; i++) if (long[i] === long[i - 1] && long.slice(0, i) + long.slice(i + 1) === short) return true;
    return false;
  };
  // Returns { entry, strong }: strong matches take priority over near misses because a
  // one-letter difference can also be a different real pharmacy (Parini / Parisi).
  function lookalike(host, register) {
    if (!register?.entries?.length) return null;
    const mine = core(host), mineD = distinctive(mine);
    const h = bare(host);
    let weak = null;
    for (const entry of register.entries) {
      // "farmacialibia.it.offerte.example": the registered address as a subdomain of someone else's.
      if ((h.startsWith(entry.domain + '.') || h.includes('.' + entry.domain + '.')) && registrable(h) !== registrable(entry.domain)) return { entry, strong: true };
      const theirs = core(entry.domain), theirsD = distinctive(theirs);
      if (GENERIC_CORE.test(theirs) || theirs.length < 5) continue;
      // Same name on another TLD, or one doubled letter: stronger signal, unless the name is common among
      // Italian pharmacies (entry.common, from Ministry open data), where it may be another one.
      if (mine === theirs) { if (!entry.common) return { entry, strong: true }; weak ||= { entry, strong: false }; continue; }
      // Name plus a scam affix ("-shop", "24", "online"): stronger signal. A generic pharmacy word in front of
      // a common name ("farmacia" + "farmapiu") may be another Farmapiù: a warning.
      if (theirs.length >= 7 && mine.startsWith(theirs) && SCAM_AFFIX.test(mine.slice(theirs.length))) return { entry, strong: true };
      if (theirs.length >= 7 && mine.endsWith(theirs) && SCAM_AFFIX.test(mine.slice(0, -theirs.length))) {
        if (!(entry.common && /^(?:farmacia|farmacie|farma|pharma|parafarmacia)+$/.test(mine.slice(0, -theirs.length)))) return { entry, strong: true };
        weak ||= { entry, strong: false }; continue;
      }
      if (theirs.length >= 7 && doubledTypo(mine, theirs)) { if (!entry.common) return { entry, strong: true }; weak ||= { entry, strong: false }; continue; }
      // Same distinctive name with a different city, "antica" or legal-form part: could be
      // another real pharmacy with a common name (Mazzini, Cavour...), so only a warning.
      if (!weak && theirsD.length >= 5 && (mineD === theirsD || editDistance(mineD, theirsD) === 1)) weak = { entry, strong: false };
    }
    return weak;
  }
  const entryUrl = code => `https://www.salute.gov.it/LogoCommercioElettronico/CercaSitoEComm?useMode=getDettaglio&VOLID=${encodeURIComponent(code)}`;
  const entryCodes = entry => entry?.codes?.length ? entry.codes : entry?.code ? [entry.code] : [];
  const entrySource = entry => entry?.code ? { label: T(`Ministero della Salute · Scheda ${entry.code}`, `Ministry of Health · Entry ${entry.code}`), url: entryUrl(entry.code) } : 'directory';

  // ---- Checks --------------------------------------------------------------

  const NAME_STOP = new Set(['farmacia', 'farmacie', 'parafarmacia', 'pharmacy', 'dott', 'dottssa', 'dottoressa', 'dottor', 'dott.ssa', 'dr', 'dri', 'del', 'della', 'delle', 'dei', 'degli', 'di', 'da', 'snc', 'sas', 'srl', 'srls', 'spa', 's.r.l', 's.n.c', 's.a.s', 'sanitaria', 'online', 'shop', 'store', 'salute', 'the', 'and', 'it', 'com', 'net', 'eu']);
  const nameTokens = s => new Set(norm(s).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(t => t.length >= 4 && !NAME_STOP.has(t)));
  function sameBusiness(official, identity) {
    const a = nameTokens(official);
    const joined = norm(identity).replace(/[^a-z0-9]+/g, '');
    if (!a.size) return true;
    for (const t of a) if (joined.includes(t)) return true;
    return false;
  }

  const list = items => items.join(', ');

  function analyse(input) {
    const { facts = {}, medicines = null, sellers = null, register = null } = input;
    const text = [facts.text, facts.transcript].filter(Boolean).join('\n');
    const domains = [...new Set([...(facts.domains || []), ...findDomains(text)].map(bare).filter(Boolean))];
    const shortLinks = domains.filter(d => SHORTENERS.has(d));
    const shopDomains = domains.filter(d => !MESSAGING_HOSTS.test(d) && !SHORTENERS.has(d) && !INFRA_HOSTS.test(d) && !/(^|\.)(gov\.it|europa\.eu)$/.test(d));
    const spoofs = findSpoofs(text);
    const socialDomains = domains.filter(d => MESSAGING_HOSTS.test(d));
    const vats = [...new Set([...(facts.vat || []), ...findVat(text), ...(facts.page?.vat || [])])];
    const clean = ocrClean(text);
    const phrases = { ...findPhrases(clean), ...(facts.phrases || {}) };
    // Products come only from what the person forwarded: a shop's page lists hundreds of
    // product and category names (menus, banners) that are not the offer being checked.
    const products = findProducts(text, medicines, facts.products || [], { loose: shopDomains.length > 0 });
    // A registered pharmacy's page links to its own Facebook and Instagram: the website is the
    // channel, the social links are not.
    const listedShop = shopDomains.length === 1 && Boolean(registerEntry(shopDomains[0], register));
    let channel = facts.channel && facts.channel !== 'unknown' ? facts.channel
      : listedShop ? 'website' : socialDomains.length || phrases.messaging ? 'messaging' : shopDomains.length ? 'website' : 'unknown';

    const checks = [];
    const add = (id, status, title, detail, source) => checks.push({ id, status, title, detail, source: typeof source === 'object' && source ? source : SOURCES[source] || null });

    // 1. Unauthorised substances, prescription status (AIFA) and the law on distance selling.
    const unauth = products.filter(p => p.unauthorised);
    const rxOnly = products.filter(p => p.rxOnly);
    const mixed = products.filter(p => p.mixed);
    const otc = products.filter(p => p.otcOnly);
    const question = QUESTION.test(clean);
    const sellerSignal = shopDomains.length > 0 || socialDomains.length > 0 || shortLinks.length > 0 || spoofs.decoys.length > 0 || channel === 'messaging' || channel === 'social' ||
      ['noRx', 'onlineRx', 'discreet', 'payment', 'urgency', 'researchUse', 'compounded'].some(k => phrases[k]) || Boolean(facts.page?.sellsMedicines) || products.some(p => p.how === 'disguised');
    // A headline about a price cut or a seizure is news, not an offer, unless something is
    // actually for sale: an amount of money, a shop, a chat channel, a scam phrase.
    const newsy = NEWS.test(clean) && !MONEY.test(clean) && !sellerSignal;
    const saleWords = OFFER.test(clean) && !question && !newsy;
    // "Scrivimi" next to a price is the seller's channel even when no platform is named.
    if (!phrases.messaging && saleWords && /\b(scrivimi|scrivetemi|contattami|chiamami|whatsappami)\b/i.test(clean)) {
      phrases.messaging = clean.match(/\b(scrivimi|scrivetemi|contattami|chiamami|whatsappami)\b/i)[0];
      if (channel === 'unknown') channel = 'messaging';
    }
    const offer = saleWords || sellerSignal;
    // A price or invitation in the message can justify a result about the offer.
    // Website signals, guessed products and quoted questions cannot establish a sale.
    const saleProducts = new Set();
    if (rxOnly.length && !question && !newsy) {
      // Shop pages put a product's name and its price on separate lines (one block per
      // card), so each line is read with up to two following lines, stopping at a line
      // that names another medicine: that price belongs to the other product.
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const block = [line];
        for (let j = i + 1; j < Math.min(lines.length, i + 3) && !findProducts(lines[j], medicines).length; j++) block.push(lines[j]);
        const wording = ocrClean(block.join(' '));
        const linePhrases = findPhrases(wording);
        const directOrder = DIRECT_ORDER.test(wording) && (
          OFFER.test(wording) || linePhrases.noRx || linePhrases.onlineRx || channel === 'messaging' || channel === 'social');
        if (!directOrder && (!MONEY.test(wording) || NEWS.test(wording))) continue;
        for (const product of findProducts(line, medicines)) {
          if (product.rxOnly && product.how !== 'disguised') saleProducts.add(product.key);
        }
      }
    }
    const rxClass = (clean.match(RX_CLASS) || [])[0] || null;
    const categoryLabel = CATEGORY_LABEL.test(clean);
    // The shop is on the Ministry list: sales of no-prescription packs and reservations are its normal business.
    const listed = listedShop;
    const reserving = RESERVE.test(clean) && channel !== 'messaging' && channel !== 'social' && !phrases.noRx && !phrases.onlineRx;
    for (const u of unauth) {
      add('unauthorised', 'warn',
        T(`${u.name}: non autorizzato in Italia`, `${u.name}: not authorised in Italy`),
        T(UNAUTH_NOTE[u.kind].it + ' Venderlo al pubblico è illegale.', UNAUTH_NOTE[u.kind].en + ' Selling it to the public is illegal.'),
        u.src);
    }
    if (rxOnly.length) {
      const names = list(rxOnly.map(p => p.name));
      const many = rxOnly.length > 1;
      if (!offer) {
        add('prescription', 'info',
          T(`${names}: serve la ricetta`, `${names}: prescription only`),
          T(`Per AIFA ${many ? 'questi medicinali richiedono' : 'questo medicinale richiede'} la ricetta medica. Si ${many ? 'acquistano' : 'acquista'} solo in farmacia, mai online: qui sotto trovi la strada sicura.`,
            `According to AIFA ${many ? 'these medicines need' : 'this medicine needs'} a doctor’s prescription. ${many ? 'They are' : 'It is'} sold only in pharmacies, never online: the safe route is below.`),
          'aifa');
      } else if (reserving) {
        // On a registered pharmacy's site a reservation service is its normal business: advice, not a warning.
        add('prescription', listed ? 'info' : 'warn',
          T(`${names}: solo prenotazione con ricetta`, `${names}: reservation with prescription only`),
          T('I farmaci con ricetta non si vendono online. È consentito prenotarli online e ritirarli in farmacia mostrando la ricetta (anche elettronica, codice NRE). Se il sito chiede di pagare e spedire senza ricetta, è illegale.',
            'Prescription medicines cannot be sold online. Reserving online and collecting at the pharmacy with the prescription (including the electronic NRE code) is allowed. If the site asks you to pay for delivery without a prescription, it is illegal.'),
          'law');
      } else {
        const offered = rxOnly.filter(p => saleProducts.has(p.key));
        const other = rxOnly.filter(p => !saleProducts.has(p.key));
        for (const [status, group] of [['fail', offered], ['warn', other]]) {
          if (!group.length) continue;
          const groupNames = list(group.map(p => p.name));
          add('prescription', status,
            T(`${groupNames}: serve la ricetta`, `${groupNames}: prescription only`),
            T('La copia AIFA riporta l’obbligo di ricetta. In Italia questi medicinali si acquistano in farmacia con la ricetta.',
              'The AIFA snapshot lists these medicines as prescription only. In Italy they are sold at a pharmacy with a prescription.'),
            'aifa');
        }
      }
    } else if (mixed.length) {
      const names = list(mixed.map(p => p.name));
      add('prescription', offer && listed ? 'pass' : offer ? 'warn' : 'info',
        T(`${names}: alcune confezioni richiedono la ricetta`, `${names}: some packs need a prescription`),
        listed ? T('Una farmacia autorizzata vende online solo le confezioni senza obbligo di ricetta (SOP e OTC); per le altre serve la ricetta, in farmacia.',
          'An authorised pharmacy sells online only the packs that need no prescription (SOP and OTC); the others need a prescription, at the pharmacy.')
        : T('Online si possono vendere solo le confezioni senza obbligo di ricetta (SOP e OTC). Controlla la confezione esatta con il farmacista.',
          'Only packs that need no prescription (SOP and OTC) may be sold online. Check the exact pack with a pharmacist.'),
        'aifa');
    } else if (otc.length) {
      add('prescription', 'pass',
        T(`${list(otc.map(p => p.name))}: senza obbligo di ricetta`, `${list(otc.map(p => p.name))}: no prescription needed`),
        T('Può essere venduto online, ma solo da farmacie e parafarmacie autorizzate dal Ministero.',
          'It may be sold online, but only by pharmacies and parafarmacie authorised by the Ministry.'),
        'aifa');
    } else if (rxClass && offer) {
      add('prescription', 'warn',
        T(`“${rxClass}”: servono la ricetta e la farmacia`, `“${rxClass}”: need a prescription and a pharmacy`),
        T('Questa categoria di medicinali richiede la ricetta medica e non può essere venduta online al pubblico. Se il sito la spedisce senza ricetta, è illegale.',
          'This class of medicines needs a prescription and cannot be sold online to the public. If the site ships it without a prescription, it is illegal.'),
        'law');
    } else if (!unauth.length) {
      add('prescription', 'unknown',
        T('Nessun medicinale riconosciuto', 'No medicine recognised'),
        T('Non ho trovato nomi presenti nella banca dati AIFA. Se il messaggio parla di un medicinale, scrivine il nome esatto. Attenzione: un integratore non è un medicinale.',
          'No name from the AIFA database was found. If the message is about a medicine, add its exact name. Note: a food supplement is not a medicine.'),
        'aifa');
    }

    // 2. "No prescription needed" and "research use only" disguises. A category label such
    // as "Farmaci senza ricetta" on a pharmacy site is not a promise about a prescription medicine.
    const rxFound = rxOnly.length || unauth.length || rxClass || (mixed.length && !categoryLabel);
    if (phrases.noRx && (rxFound || (!products.length && !categoryLabel))) {
      add('noRx', 'warn',
        T(`Promette “${phrases.noRx}”`, `Promises “${phrases.noRx}”`),
        T('Un venditore autorizzato non vende medicinali con ricetta senza ricetta. È uno dei segnali più tipici dei siti illegali.',
          'An authorised seller never sells prescription medicines without a prescription. This is one of the most typical signs of an illegal site.'),
        'law');
    }
    // The seller "includes" the prescription (a questionnaire, an online doctor): in Italy only
    // the doctor who treats you prescribes, and the medicine is collected at the pharmacy.
    if (phrases.onlineRx) {
      add('onlineRx', 'warn',
        T(`Promette “${phrases.onlineRx}”`, `Promises “${phrases.onlineRx}”`),
        T('In Italia la ricetta la rilascia solo il medico che ti ha in cura, e il farmaco si ritira in farmacia. Un sito che “include” la ricetta, con un questionario o un medico online, per spedirti il medicinale a casa vende illegalmente.',
          'In Italy only the doctor who treats you can prescribe, and the medicine is collected at the pharmacy. A site that “includes” the prescription, through a questionnaire or an online doctor, to ship you the medicine is selling illegally.'),
        'law');
    }
    if (phrases.researchUse) {
      add('researchUse', 'warn',
        T(`Venduto come “${phrases.researchUse}”`, `Sold as “${phrases.researchUse}”`),
        T('“Solo per ricerca” è il travestimento più usato per pubblicizzare peptidi e farmaci sperimentali non autorizzati. Nessun prodotto “da ricerca” è sicuro da assumere o iniettare.',
          '“Research use only” is the most common disguise for advertising unauthorised peptides and experimental drugs. No “research” product is safe to take or inject.'),
        'glp1Alert');
    }

    if (phrases.compounded) {
      add('compounded', 'warn',
        T(`Venduto come “${phrases.compounded}”`, `Sold as “${phrases.compounded}”`),
        T('Un prodotto “compounded” o preparato su misura non è il medicinale autorizzato: dosi, purezza e sterilità non sono controllate. Venduto online a privati è illegale.',
          'A “compounded” product is not the authorised medicine: dose, purity and sterility are not checked. Selling it online to the public is illegal.'),
        'glp1Alert');
    }
    // Names written in a disguised way ("Ozemp1c", "O-z-e-m-p-i-c") to slip past filters.
    const disguised = products.filter(p => p.how === 'disguised');
    if (disguised.length) {
      add('disguised', 'warn',
        T(`Nome scritto storpiato: “${disguised[0].written}”`, `Name deliberately misspelled: “${disguised[0].written}”`),
        T(`Controlla il nome esatto del medicinale con il farmacista.`,
          `Ask a pharmacist to check the exact medicine name.`),
        'aifaReport');
    }

    // 3. Channel: social networks and chats are never an authorised sales channel. A bare
    // chat link with no medicine and nothing for sale is just a link, not a seller.
    const sellingSomething = products.length || saleWords || shopDomains.length || Object.keys(phrases).some(k => k !== 'messaging');
    if ((channel === 'messaging' || channel === 'social') && sellingSomething) {
      const where = socialDomains[0] || phrases.messaging || (channel === 'social' ? 'social network' : 'chat');
      add('channel', 'warn',
        T(`Venduto tramite ${where}`, `Sold through ${where}`),
        T('La vendita online di medicinali è consentita solo sui siti di farmacie e parafarmacie autorizzate, con il logo comune UE. Chat, social e marketplace non sono canali autorizzati.',
          'Medicines may be sold online only on websites of authorised pharmacies and parafarmacie that show the EU common logo. Chats, social networks and marketplaces are not authorised channels.'),
        'law');
    }

    // 4. Website: decoys, look-alike letters, register, lookalike, brand-in-domain.
    for (const { decoy, real } of spoofs.decoys.slice(0, 2)) {
      add('spoofLink', 'warn',
        T(`Il link finge di essere ${decoy}`, `The link pretends to be ${decoy}`),
        T(`Il nome prima della “@” è un’esca: il browser apre ${real}. Confronta l’indirizzo aperto con la voce del Ministero.`,
          `The name before the “@” is bait: the browser opens ${real}. Compare the destination with the Ministry entry.`),
        'aifaReport');
    }
    for (const link of shortLinks.slice(0, 2)) {
      add('shortLink', 'warn',
        T(`Link accorciato (${link}): il sito vero non si vede`, `Shortened link (${link}): the real site is hidden`),
        T('Un link accorciato nasconde l’indirizzo a cui porta. Aprilo con prudenza, leggi l’indirizzo vero nella barra del browser e cercalo nell’elenco del Ministero prima di pagare.',
          'A shortened link hides where it leads. Open it carefully, read the real address in the browser bar and look it up on the Ministry list before paying.'),
        'directory');
    }
    if (shopDomains.length > 1) {
      add('register', 'warn',
        T('Il messaggio contiene più indirizzi di vendita', 'The message contains more than one seller address'),
        T('Verifica separatamente l’indirizzo da cui ti chiedono di acquistare.',
          'Check the address you are being asked to buy from separately.'),
        'directory');
    }
    for (const host of shopDomains.slice(0, 2)) {
      const twinOf = spoofs.lookalikes.find(l => l.host === host);
      if (twinOf) {
        const listed = registerEntry(host, register) || lookalike(host, register)?.entry || null;
        add('homoglyph', 'warn',
          T(`${twinOf.shown} non è ${host}`, `${twinOf.shown} is not ${host}`),
          T(`Alcune lettere dell’indirizzo sono di un altro alfabeto o accentate: sembrano uguali, ma il sito è un altro.`,
            `Some letters in the address come from another alphabet or carry accents: they look the same, but it is a different site.`),
          listed ? entrySource(listed) : 'aifaReport');
        continue;
      }
      const brand = [...HIGH_RISK, ...UNAUTH_INDEX.keys()].find(b => b.length >= 5 && !b.includes(' ') && label(host).replace(/-/g, '').includes(b)) || null;
      if (brand) {
        add('brandDomain', 'warn',
          T(`Il sito usa il nome “${brand}”`, `The website uses the name “${brand}”`),
          T(`${host} contiene il nome di un medicinale. Verifica l’indirizzo esatto nell’elenco del Ministero.`,
            `${host} contains a medicine name. Look up the exact address in the Ministry list.`),
          'directory');
      }
      const entry = registerEntry(host, register);
      const listedParent = entry ? null : registerEntry(registrable(host), register);
      const similar = entry || listedParent ? null : lookalike(host, register);
      if (entry) {
        const place = entry.comune ? ` (${entry.comune})` : '';
        add('register', 'pass',
          T(`${host} è nell’elenco del Ministero`, `${host} is on the Ministry list`),
          T(`Autorizzato alla vendita online come ${entry.name}${place}${entry.vat ? ', P.IVA ' + entry.vat : ''}. Snapshot del ${register.built}.`,
            `Authorised to sell online as ${entry.name}${place}${entry.vat ? ', VAT ' + entry.vat : ''}. Snapshot of ${register.built}.`),
          entrySource(entry));
      } else if (listedParent) {
        add('register', 'warn',
          T(`${host} è un indirizzo diverso dalla voce del Ministero`, `${host} differs from the address on the Ministry entry`),
          T(`La voce del Ministero riporta ${listedParent.domain}. Cerca ${host} nell’elenco per verificarlo separatamente.`,
            `The Ministry entry lists ${listedParent.domain}. Look up ${host} in the list to verify it separately.`),
          entrySource(listedParent));
      } else if (similar) {
        const twin = similar.entry;
        add('lookalike', 'warn',
          T(`${host} somiglia molto a ${twin.domain}`, `${host} looks very similar to ${twin.domain}`),
          T(`Nell’elenco c’è ${twin.domain} (${twin.name}). Potrebbe essere un’altra farmacia, oppure un’imitazione: controlla l’indirizzo esatto, lettera per lettera, sull’elenco ufficiale.`,
            `The list has ${twin.domain} (${twin.name}). It may be a different pharmacy, or an imitation: check the exact address, letter by letter, on the official list.`),
          entrySource(twin));
      } else if (register?.entries?.length && (register.allRegions || register.complete)) {
        // Coverage describes the snapshot. Resolve a missing entry on the current official list.
        add('register', 'warn',
          T(`${host} non risulta tra i venditori autorizzati nella nostra copia`, `${host} is not among the authorised sellers in our snapshot`),
          T(`Non compare nella copia di ${register.entries.length.toLocaleString('it-IT')} siti (elenco del Ministero al ${register.built}). Cerca l’indirizzo esatto nell’elenco ufficiale aggiornato.`,
            `It does not appear in the snapshot of ${register.entries.length.toLocaleString('en-GB')} sites (Ministry list as of ${register.built}). Look up the exact address on the current official list.`),
          'directory');
      } else if (register?.entries?.length) {
        const covered = (register.regions || []).join(', ');
        add('register', 'unknown',
          T(`Cerca ${host} nell’elenco del Ministero`, `Look up ${host} on the Ministry list`),
          T(`Non è tra i ${register.entries.length} venditori autorizzati che abbiamo già importato (${covered}). Se il venditore è in un’altra regione, controllalo sull’elenco ufficiale.`,
            `It is not among the ${register.entries.length} authorised sellers imported so far (${covered}). If the seller is in another region, check it on the official list.`),
          'directory');
      } else {
        add('register', 'unknown',
          T(`Cerca ${host} nell’elenco del Ministero`, `Look up ${host} on the Ministry list`),
          T('Ogni venditore autorizzato compare nell’elenco ufficiale con il proprio sito. Aprilo e cerca questo indirizzo esatto.',
            'Every authorised seller is on the official list with its own website. Open it and search for this exact address.'),
          'directory');
      }
    }

    const ownEntries = shopDomains.map(h => registerEntry(h, register)).filter(Boolean);

    // 5. EU common logo, checked on the live page by the server.
    const page = facts.page && facts.page.fetched && !(facts.page.status >= 400) ? facts.page : null;
    const observedHost = bare(facts.page?.host);
    const destinationDiffers = observedHost && shopDomains.length > 0 && !shopDomains.includes(observedHost);
    if (destinationDiffers) {
      add('redirect', 'warn',
        T('Il sito aperto ha un indirizzo diverso', 'The page opened at a different address'),
        T(`Il controllo è arrivato a ${observedHost}. Verifica questo indirizzo nell’elenco ufficiale.`,
          `The check reached ${observedHost}. Verify this address in the official list.`),
        'directory');
    }
    if (page?.fetched) {
      let logoPath = '/';
      try { const u = new URL(page.logoHref); logoPath = u.pathname + u.search; } catch {}
      const toMinistry = page.logoHref && /(^|\.)salute\.gov\.it$/.test(page.logoHost || '');
      const volid = ((logoPath.match(/VOLID=([A-Z0-9]+)/i) || [])[1] || '').toUpperCase();
      if (toMinistry && /^\/?(index\.html?|portale\/?(home\.html)?|new\/?(it\/?)?)?$/i.test(logoPath)) {
        add('logo', 'warn',
          T('Il logo porta alla home del Ministero, non alla scheda del venditore', 'The logo links to the Ministry home page, not to the seller’s entry'),
          T('Il logo autentico apre la scheda del venditore nell’elenco ufficiale. Un link generico a salute.gov.it è facile da copiare e non prova nulla.',
            'The genuine logo opens the seller’s own entry on the official list. A generic link to salute.gov.it is easy to copy and proves nothing.'),
          'logo');
      } else if (toMinistry && volid && !ownEntries.some(e => entryCodes(e).some(c => volid === c.toUpperCase())) &&
                 (ownEntries.length || register?.entries?.some(e => entryCodes(e).some(c => volid === c.toUpperCase())))) {
        // A related site can share a seller without sharing its listed address.
        const linked = register?.entries?.find(e => entryCodes(e).some(c => volid === c.toUpperCase()));
        const related = linked && page.host && sharesRegisteredDomain(page.host, linked.domain);
        add('logo', 'warn',
          related ? T('Il logo UE apre la voce di un altro indirizzo', 'The EU logo opens the entry for a different address')
            : T('Il logo UE apre la scheda di un altro venditore', 'The EU logo opens another seller’s entry'),
          T(`Il logo rimanda alla scheda ${linked ? linked.code + ' (' + linked.domain + ')' : 'di un altro soggetto'}, non a quella di ${page.host}.`,
            `The logo points to entry ${linked ? linked.code + ' (' + linked.domain + ')' : 'of someone else'}, not to ${page.host}’s own.`),
          'logo');
      } else if (toMinistry && ownEntries.some(e => entryCodes(e).some(c => volid === c.toUpperCase()))) {
        add('logo', 'pass',
          T('Il logo UE apre la scheda ufficiale di questo sito', 'The EU logo opens this site’s own official entry'),
          T(`Il link porta alla scheda del Ministero di ${page.host}: è il comportamento del logo autentico.`,
            `The link leads to ${page.host}’s own Ministry entry: that is how the genuine logo behaves.`),
          'logo');
      } else if (toMinistry) {
        add('logo', 'pass',
          T('Il logo comune UE porta al sito del Ministero', 'The EU common logo links to the Ministry'),
          T(`Il link punta a ${page.logoHost}. Aprilo e controlla che la scheda riporti proprio ${page.host}.`,
            `The link points to ${page.logoHost}. Open it and check the entry names ${page.host} exactly.`),
          'logo');
      } else if (page.logoHref) {
        add('logo', 'warn',
          T('Il logo UE non porta al Ministero', 'The EU logo does not lead to the Ministry'),
          T(`Il logo rimanda a ${page.logoHost || page.logoHref}. Quello autentico porta sempre a salute.gov.it.`,
            `The logo points to ${page.logoHost || page.logoHref}. The genuine one always leads to salute.gov.it.`),
          'logo');
      } else if (ownEntries.length) {
        add('logo', 'unknown',
          T('Logo comune UE non trovato automaticamente', 'EU common logo not found automatically'),
          T('Il sito è nell’elenco del Ministero; il logo può essere caricato in un modo che non riusciamo a leggere. Controlla che il logo apra la scheda di questo sito.',
            'The site is on the Ministry list; the logo may be loaded in a way we cannot read. Check that the logo opens this site’s own entry.'),
          'logo');
      } else if (products.length || page.sellsMedicines) {
        add('logo', 'warn',
          T('Logo comune UE non trovato', 'EU common logo not found'),
          T('Chi vende medicinali online deve mostrare il logo comune cliccabile in ogni pagina di vendita. Non l’abbiamo trovato: cercalo tu e verifica dove porta.',
            'Anyone selling medicines online must show the clickable common logo on every sales page. We did not find it: look for it and check where it leads.'),
          'logo');
      }
    }

    // 6. VAT number against the Ministry's open data.
    for (const vat of vats.slice(0, 2)) {
      const vatsOf = e => e.vats || (e.vat ? [e.vat] : []);
      const holder = register?.entries?.find(e => vatsOf(e).includes(vat));
      if (holder && shopDomains.length && !ownEntries.some(e => vatsOf(e).includes(vat))) {
        const related = shopDomains.length === 1 && sharesRegisteredDomain(shopDomains[0], holder.domain);
        add('vat', 'warn',
          T(`Usa la P.IVA di ${holder.domain}`, `Uses the VAT number of ${holder.domain}`),
          related
            ? T('La partita IVA corrisponde a una voce con un indirizzo diverso. Verifica il sito esatto nell’elenco.',
                'The VAT number matches an entry with a different address. Check the exact website in the register.')
            : T(`${vat} è la partita IVA di ${holder.name}, la cui voce riporta ${holder.domain}. Verifica a quale attività appartiene il sito che stai controllando.`,
                `${vat} is the VAT number of ${holder.name}, whose entry lists ${holder.domain}. Verify which business owns the website you are checking.`),
          entrySource(holder));
        continue;
      }
      // On a registered site the Ministry already binds the official VAT number; other numbers
      // on its pages (web agency, platform) are not evidence against it.
      if (ownEntries.length && !ownEntries.some(e => vatsOf(e).includes(vat)) && !holder) continue;
      if (!validVat(vat)) {
        add('vat', 'warn',
          T(`Partita IVA ${vat} non valida`, `VAT number ${vat} is invalid`),
          T('Il numero non supera il controllo formale. Verifica la trascrizione e cerca il sito nell’elenco del Ministero.',
            'The number fails the format check. Verify the transcription and look up the site in the Ministry list.'),
          'pharmacies');
        continue;
      }
      const match = sellers?.sellers?.[vat];
      const identity = [page?.title, facts.sellerName, ...shopDomains.slice(0, 1).map(label)].filter(Boolean).join(' ');
      if (match && identity && !sameBusiness(match.map(m => m[1]).join(' '), identity)) {
        const [kind, fullName, place] = match[0];
        const name = fullName.length > 42 ? fullName.slice(0, 40).trim() + '…' : fullName;
        add('vat', 'warn',
          T(`P.IVA di ${name} (${place}), ma il sito è un altro`, `VAT of ${name} (${place}), but the site is someone else`),
          T(`La partita IVA appartiene a ${kind === 'F' ? 'una farmacia' : 'una parafarmacia'} reale, ma il nome del sito non corrisponde. Copiare la P.IVA di una farmacia vera è un trucco comune.`,
            `The VAT number belongs to a real ${kind === 'F' ? 'pharmacy' : 'parafarmacia'}, but the site’s name does not match. Copying a real pharmacy’s VAT number is a common trick.`),
          'pharmacies');
      } else if (match) {
        const [kind, name, place] = match[0];
        add('vat', 'pass',
          T(`P.IVA di ${kind === 'F' ? 'una farmacia' : 'una parafarmacia'} attiva`, `VAT number of an active ${kind === 'F' ? 'pharmacy' : 'parafarmacia'}`),
          T(`${vat} appartiene a ${name}, ${place}. Controlla che sia la stessa attività indicata nell’elenco dei venditori online.`,
            `${vat} belongs to ${name}, ${place}. Check it is the same business shown on the online sellers list.`),
          'pharmacies');
      } else if (sellers) {
        add('vat', 'warn',
          T(`P.IVA ${vat} non collegata a nessuna farmacia`, `VAT ${vat} is not linked to any pharmacy`),
          T(`Non risulta tra le ${sellers.count.toLocaleString('it-IT')} farmacie e parafarmacie attive negli open data del Ministero (${sellers.built}).`,
            `It is not among the ${sellers.count.toLocaleString('en-GB')} active pharmacies and parafarmacie in the Ministry open data (${sellers.built}).`),
          'pharmacies');
      }
    }
    if (!vats.length && page?.fetched && !ownEntries.length && (products.length || page.sellsMedicines)) {
      add('vat', 'warn',
        T('Nessuna partita IVA sul sito', 'No VAT number on the site'),
        T('Un venditore italiano autorizzato deve indicare la partita IVA. La sua assenza è un segnale d’allarme.',
          'An authorised Italian seller must display its VAT number. Its absence is a warning sign.'),
        'pharmacies');
    }

    // 7. Domain age from the registry.
    const age = facts.domainAge;
    if (age?.days != null) {
      if (age.days < 180) {
        add('age', 'warn',
          T(`Dominio registrato ${age.days} giorni fa`, `Domain registered ${age.days} days ago`),
          T('Il dominio è recente. Per verificare l’autorizzazione, cerca l’indirizzo esatto nell’elenco del Ministero.',
            'The domain is recent. Look up the exact address in the Ministry list to check authorisation.'),
          'rdap');
      } else {
        add('age', 'pass',
          T(`Dominio attivo da ${Math.floor(age.days / 365) || '<1'} ${Math.floor(age.days / 365) === 1 ? 'anno' : 'anni'}`, `Domain active for ${Math.floor(age.days / 365) || '<1'} year${Math.floor(age.days / 365) === 1 ? '' : 's'}`),
          T('Un sito vecchio non è una garanzia, ma un sito nuovissimo sarebbe un segnale d’allarme.',
            'An old site is no guarantee, but a brand-new one would be a warning sign.'),
          'rdap');
      }
    }

    // 8. Other pressure tactics.
    const tactics = ['discreet', 'miracle', 'urgency', 'payment'].filter(k => phrases[k]);
    if (tactics.length) {
      const quoted = tactics.map(k => `“${phrases[k]}”`).join(', ');
      add('tactics', 'warn',
        T(`Segnali da verificare: ${quoted}`, `Signals to check: ${quoted}`),
        T('Fermati davanti a richieste di pagamento insolite, pacchi anonimi, promesse miracolose o fretta. Verifica il sito nell’elenco del Ministero.',
          'Pause if the offer uses unusual payments, anonymous parcels, miracle claims or time pressure. Verify the site in the Ministry list.'),
        'aifaReport');
    }

    // ---- Verdict --------------------------------------------------------------
    const fails = checks.filter(c => c.status === 'fail');
    const warns = checks.filter(c => c.status === 'warn');
    // Confirm a single listed seller address and keep any observed destination in scope.
    const independent = listedShop && !destinationDiffers && checks.some(c => c.id === 'register' && c.status === 'pass');
    // Advice (not a sale to judge): a question about a medicine, or a registered pharmacy's
    // reservation service for a prescription medicine.
    const advice = (checks.some(c => c.status === 'info') && !offer) || (reserving && listed && rxOnly.length > 0 && !fails.length);
    let verdict;
    if (fails.length) verdict = 'red';
    else if (!warns.length && independent && !rxOnly.length) verdict = 'green';
    else if (!warns.length && advice) verdict = 'advice';
    else verdict = 'amber';
    const nothing = !shopDomains.length && !products.length && !vats.length && !checks.some(c => c.status !== 'unknown');
    if (nothing) verdict = 'empty';
    checks.sort((a, b) => ORDER[a.status] - ORDER[b.status]);

    return {
      verdict,
      checks,
      facts: { domains, shopDomains, socialDomains, vats, phrases, products, channel, offer, rxClass, spoofs, offered: [...saleProducts] },
      safeRoute: {
        prescription: rxOnly.map(p => p.name).concat(checks.some(c => c.id === 'prescription' && c.title.it.startsWith('“')) ? [titleCase(rxClass)] : []),
        mixed: mixed.map(p => p.name),
        unauthorised: unauth.map(p => p.name),
        otc: otc.map(p => p.name)
      },
      reply: reply(verdict, checks, shopDomains[0], { rx: rxOnly.map(p => p.name), mixed: mixed.map(p => p.name), otc: otc.map(p => p.name) }),
      // advice about a medicine that needs no prescription (or only for some packs): the pharmacy, not the doctor, is the next step.
      adviceMixed: verdict === 'advice' && !rxOnly.length && mixed.length > 0,
      adviceOtc: verdict === 'advice' && !rxOnly.length && !mixed.length && otc.length > 0,
      report: verdict === 'red' ? reportMail(checks, { domains, products: rxOnly.filter(p => saleProducts.has(p.key)), text }) : null
    };
  }
  const ORDER = { fail: 0, warn: 1, unknown: 2, pass: 3, info: 4 };

  function reply(verdict, checks, where, names) {
    const top = checks.filter(c => c.status === 'fail' || c.status === 'warn').slice(0, 2);
    const reasons = lang => top.map(c => c.title[lang].replace(/\.$/, '')).join('; ');
    const site = where ? ` da ${where}` : '';
    const siteEn = where ? ` from ${where}` : '';
    switch (verdict) {
      case 'red': return T(
        `Papà, non comprare da questo annuncio. La banca dati AIFA indica che il medicinale richiede la ricetta. Per capire cosa fare, chiediamo al medico o al farmacista.`,
        `Dad, please don’t buy from this offer. The AIFA database lists the medicine as prescription only. Let’s ask a doctor or pharmacist what to do next.`);
      case 'amber': return T(
        `Papà, aspetta prima di comprare${site}. ${top.length ? 'Non mi torna: ' + reasons('it') + '.' : 'Non riesco ancora a confermare che il venditore sia autorizzato.'} Controlliamolo insieme sull’elenco del Ministero.`,
        `Dad, wait before buying${siteEn}. ${top.length ? 'Something is off: ' + reasons('en') + '.' : 'I can’t yet confirm the seller is authorised.'} Let’s check it together on the Ministry list.`);
      case 'green': return T(
        `Papà, i controlli ufficiali tornano${where ? ' per ' + where : ''}: l’indirizzo è nella copia del registro del Ministero. Per il medicinale, chiedi al farmacista.`,
        `Dad, the official checks add up${where ? ' for ' + where : ''}: the address appears in the Ministry snapshot. Ask a pharmacist about the medicine.`);
      case 'advice': {
        if (!names.rx.length && names.mixed.length) {
          return T(
            `Papà, per ${list(names.mixed)} la ricetta dipende dalla confezione. Chiediamo al farmacista di controllare la confezione esatta.`,
            `Dad, the prescription requirement for ${list(names.mixed)} depends on the pack. Let’s ask the pharmacist to check the exact pack.`);
        }
        if (!names.rx.length && names.otc.length) {
          return T(
            `Papà, ${list(names.otc)} si compra in farmacia senza ricetta. Se cerchi un sito online, controlliamo l’elenco del Ministero.`,
            `Dad, ${list(names.otc)} is sold without a prescription. If you’re looking online, let’s check the Ministry list.`);
        }
        return T(
        `Papà, ${list(names.rx) || 'quel medicinale'} si può avere solo con la ricetta del medico e si compra in farmacia, non online. Chiediamo al medico: con la ricetta elettronica possiamo anche prenotarlo e ritirarlo in farmacia.`,
        `Dad, ${list(names.rx) || 'that medicine'} needs a doctor’s prescription and is sold only in pharmacies, not online. Let’s ask the doctor: with the e-prescription we can also reserve it and collect it at the pharmacy.`);
      }
      default: return T(
        'Papà, mandami il link o lo screenshot completo e lo controllo.',
        'Dad, send me the full link or screenshot and I’ll check it.');
    }
  }

  function reportMail(checks, { domains, products, text }) {
    const evidence = checks.filter(c => c.status === 'fail').map(c => '- ' + c.title.it).join('\n');
    const body = [
      'Segnalazione di possibile vendita illegale di medicinali online.',
      '',
      domains.length ? 'Siti / canali: ' + domains.join(', ') : '',
      products.length ? 'Medicinali: ' + products.map(p => p.name).join(', ') : '',
      '',
      'Elementi riscontrati (verifica Secondo Clic su dati AIFA e Ministero della Salute):',
      evidence,
      '',
      text ? 'Testo del messaggio:\n' + String(text).slice(0, 800) : '',
      '',
      'Allego lo screenshot originale.'
    ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
    return {
      to: reportAddress,
      subject: 'Segnalazione vendita online sospetta' + (domains[0] ? ': ' + domains[0] : ''),
      body
    };
  }

  // ---- "L'ho già comprato": check a pack that has already arrived -------------
  // Every medicine sold in Italy carries a 9-digit AIC code (on the "bollino"). We read it
  // from the photo or the typed digits, look it up in AIFA's package list and compare it
  // with the medicine written on the box. Packs made for other markets (US NDC codes, the
  // US-only brand Zepbound, Cyrillic or Turkish labels) were imported illegally.
  const PACK_SOURCES = {
    packs: { label: T('AIFA · Banca dati farmaci, confezioni autorizzate', 'AIFA · Medicines database, authorised packs'), url: 'https://medicinali.aifa.gov.it/' },
    who: { label: T('OMS · Allerta su Ozempic falsificato (2024)', 'WHO · Alert on falsified Ozempic (2024)'), url: 'https://www.who.int/news/item/19-06-2024-medical-product-alert-n-2-2024--falsified-ozempic-(semaglutide)' },
    vigi: { label: T('AIFA · Segnala una reazione avversa', 'AIFA · Report a side effect'), url: 'https://www.vigifarmaco.it/' }
  };
  const FOREIGN = [
    [/\bNDC\b[\s:#]*\d{4,5}-\d{3,4}-\d{1,2}|\bNDC\b/, T('codice dei farmaci americani', 'US drug code')],
    [/\bzepbound\b/i, T('Nome commerciale destinato al mercato USA', 'Brand name used in the US market')],
    [/\bRx\s*only\b/i, T('la dicitura americana “Rx only”', 'the US wording “Rx only”')],
    [/single[- ]patient[- ]use/i, T('la dicitura americana “single-patient-use”', 'the US wording “single-patient-use”')],
    [/\bDIN[\s:]*\d{8}\b/, T('un codice DIN canadese', 'a Canadian DIN code')],
    [/[Ѐ-ӿ]{3,}/, T('testo in cirillico', 'Cyrillic text')],
    [/[؀-ۿ]{3,}/, T('testo in arabo', 'Arabic text')],
    [/[一-鿿]{2,}/, T('testo in cinese', 'Chinese text')],
    [/\b(kullanma|enjeksiyonluk|kullanıma|ruhsat)\b/i, T('testo in turco', 'Turkish text')],
    // Other EU markets. A parallel import sold legally in Italy carries an Italian label with
    // its own AIC code; these signs alone mean a pack made for another country.
    [/\bPZN\b[\s:.-]*\d{7,8}\b|\b(verschreibungspflichtig|apothekenpflichtig|arzneimittel|packungsbeilage)\b/i, T('un codice PZN o testo tedesco', 'a German PZN code or German wording'), 'eu'],
    [/\bCIP\b[\s:.-]*\d{7,13}\b|\b(uniquement sur ordonnance|liste [I]{1,2}\b|médicament|notice patient)/i, T('un codice CIP o testo francese', 'a French CIP code or French wording'), 'eu'],
    [/\bC\.?N\.?[\s:.-]*\d{6}(\.\d)?\b|\b(con receta médica|medicamento sujeto a prescripción|prospecto)\b/i, T('un codice CN o testo spagnolo', 'a Spanish CN code or Spanish wording'), 'eu'],
    [/\b(sujeito a receita médica|folheto informativo)\b/i, T('testo portoghese', 'Portuguese wording'), 'eu'],
    [/\b(produkt leczniczy|na receptę|ulotka)\b/i, T('testo polacco', 'Polish wording'), 'eu'],
    [/\b(uitsluitend recept|geneesmiddel|bijsluiter)\b/i, T('testo olandese', 'Dutch wording'), 'eu'],
    [/[Ͱ-Ͽ]{3,}/, T('testo in greco', 'Greek text'), 'eu']
  ];
  // Expiry printed on the pack: EXP 03/2027, SCAD. 03-2027, Scadenza: 2027-03, Verw. bis 03.2027.
  const EXPIRY = /\b(?:exp(?:iry|ires|\.)?(?:\s*date)?|scad(?:\.|enza)?|verw(?:endbar)?\.?\s*bis|best before|utiliser avant|caducidad|cad\.?)\s*[:.]?\s*(?:(\d{4})[\/.\- ](\d{1,2})|(\d{1,2})[\/.\- ](\d{2,4}))\b/i;
  function findExpiry(text, now = new Date()) {
    const m = EXPIRY.exec(String(text || ''));
    if (!m) return null;
    let year = m[1] ? +m[1] : +m[4], month = m[1] ? +m[2] : +m[3];
    if (year < 100) year += 2000;
    if (month < 1 || month > 12 || year < 2000 || year > 2100) return null;
    // A pack is good until the end of its expiry month.
    const expired = year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1);
    return { text: m[0], month, year, expired, label: `${String(month).padStart(2, '0')}/${year}` };
  }

  function findAic(text, extra = []) {
    const labelled = [], seen = new Set();
    const keep = (code, how) => { if (/^0\d{8}$/.test(code) && !seen.has(code)) { seen.add(code); labelled.push({ code, how }); } };
    for (const c of extra) { const m = /^A?(0\d{8})$/.exec(String(c).trim()); if (m) keep(m[1], 'barcode'); }
    for (const m of String(text).matchAll(/\bA\s?\.?\s?[I1l|]\s?\.?\s?C\s?\.?[^0-9\n]{0,14}(\d[\d .]{7,13}\d)/gi)) keep(m[1].replace(/\D/g, ''), 'label');
    for (const m of String(text).matchAll(/\bA(0\d{8})\b/g)) keep(m[1], 'barcode');
    const bare = [...String(text).matchAll(/(?<![\d,.])(0\d{8})(?![\d,.])/g)].map(m => m[1]).filter(c => !seen.has(c));
    return { labelled, bare };
  }

  function packLookup(code, packs) {
    const p = packs?.products?.[code.slice(0, 6)];
    if (!p) return { code, found: false };
    const [name, holder, atc, supply, company, ingredients, list] = p;
    const pk = list[code.slice(6)];
    const base = { code, name, holder: packs.holders?.[holder] || null, atc, supply, ingredients,
      leaflet: company ? `https://api.aifa.gov.it/aifa-bdf-eif-be/1.0.0/organizzazione/${company}/farmaci/${Number(code.slice(0, 6))}/stampati?ts=FI` : null };
    if (pk == null) return { ...base, found: 'product' };
    const suspended = typeof pk === 'string' && pk.startsWith('!');
    return { ...base, found: true, suspended, description: typeof pk === 'string' ? pk.replace(/^!/, '') : null };
  }

  function checkPack(input, packs, medicines) {
    const text = [input.text, input.transcript].filter(Boolean).join('\n');
    const checks = [];
    const add = (id, status, title, detail, source) => checks.push({ id, status, title, detail, source: typeof source === 'object' && source ? source : PACK_SOURCES[source] || SOURCES[source] || null });
    const products = findProducts(text, medicines, input.products || []);
    const phrases = findPhrases(text);
    const { labelled, bare } = findAic(text, input.codes || []);
    const looked = [...labelled.map(x => ({ ...packLookup(x.code, packs), how: x.how })),
      ...bare.map(code => ({ ...packLookup(code, packs), how: 'digits' })).filter(x => x.found)];
    const distinctCodes = new Set(looked.map(x => x.code));
    const ambiguous = distinctCodes.size > 1;
    const pack = ambiguous ? null : looked[0] || null;
    if (ambiguous) {
      add('packCode', 'warn',
        T('Sono stati letti più codici AIC', 'Multiple AIC codes were read'),
        T('Controlla il bollino e inserisci un solo codice.', 'Check the pack label and enter one code.'), 'packs');
    }

    // 1. Foreign market. EU-market signs next to an Italian AIC code may be a legal parallel
    // import (the Italian label carries the code): a warning, not red.
    const hits = FOREIGN.filter(([re]) => re.test(text));
    const foreign = hits.map(([, label]) => label);
    const onlyEu = hits.length > 0 && hits.every(h => h[2] === 'eu');
    const italianCode = labelled.length > 0 || (input.codes || []).some(c => /^A?0\d{8}$/.test(String(c)));
    if (foreign.length && onlyEu && italianCode) {
      add('packForeign', 'warn',
        T(`Confezione di un altro Paese europeo con etichetta italiana (${foreign[0].it})`, `Pack from another EU country with an Italian label (${foreign[0].en})`),
        T(`Segni trovati: ${foreign.map(f => f.it).join('; ')}. Può essere un’importazione parallela autorizzata: in quel caso l’etichetta italiana con il codice AIC e il bollino è stata applicata da un importatore autorizzato e la confezione viene dalla farmacia. Mostra l’etichetta al farmacista per verificare la provenienza.`,
          `Signs found: ${foreign.map(f => f.en).join('; ')}. It may be an authorised parallel import: then the Italian label with the AIC code and the “bollino” was applied by an authorised importer and the pack came from a pharmacy. Show the label to a pharmacist to verify where it came from.`),
        'packs');
    } else if (foreign.length) {
      add('packForeign', 'warn',
        T(`Confezione per un altro Paese (${foreign[0].it})`, `Pack made for another country (${foreign[0].en})`),
        T(`Segni trovati: ${foreign.map(f => f.it).join('; ')}. In Italia si vendono solo confezioni con il codice AIC e il bollino. Questi indizi aiutano il farmacista a verificare la confezione e la sua provenienza.`,
          `Signs found: ${foreign.map(f => f.en).join('; ')}. Only packs with an AIC code and the Italian “bollino” are sold in Italy. These signals help a pharmacist check the pack and where it came from.`),
        'packs');
    }
    // 1b. Expiry date printed on the pack.
    const expiry = findExpiry(text);
    if (expiry?.expired) {
      add('packExpired', 'warn',
        T(`Scaduta: ${expiry.label}`, `Expired: ${expiry.label}`),
        T('La data di scadenza stampata è passata. Mostra la data al farmacista e chiedi come gestire la confezione.',
          'The printed expiry date has passed. Show the date to a pharmacist and ask how to handle the pack.'),
        'packs');
    }
    // 2. Unauthorised substances and "research use" labels.
    const unauth = products.filter(p => p.unauthorised);
    if (unauth.length) {
      add('unauthorised', 'warn', T(`${list(unauth.map(p => p.name))}: non autorizzato in Italia`, `${list(unauth.map(p => p.name))}: not authorised in Italy`),
        T('Nessuna confezione di questa sostanza è in vendita legale in Italia: quello che hai ricevuto non è un medicinale controllato.', 'No pack of this substance is legally on sale in Italy: what you received is not a controlled medicine.'), 'aifa');
    }
    if (phrases.researchUse) {
      add('researchUse', 'warn', T(`Etichetta “${phrases.researchUse}”`, `“${phrases.researchUse}” label`),
        T('Un prodotto “solo per ricerca” non è fatto per essere iniettato o assunto da persone.', 'A “research only” product is not made to be injected or taken by people.'), 'glp1Alert');
    }
    // 3. AIC code.
    if (pack?.found === true) {
      const what = `${titleCase(pack.name)}${pack.description ? ' ' + pack.description : ''}`;
      if (pack.suspended) add('packCode', 'fail', T(`Codice AIC ${pack.code}: confezione sospesa da AIFA`, `AIC code ${pack.code}: pack suspended by AIFA`),
        T(`Il codice è di ${what}, ma questa confezione risulta sospesa nella copia AIFA e non dovrebbe essere in vendita.`, `The code belongs to ${what}, but this pack is marked as suspended in the AIFA snapshot and should not be on sale.`), 'packs');
      else add('packCode', 'pass', T(`Codice AIC ${pack.code}: ${what}`, `AIC code ${pack.code}: ${what}`),
        T('Il codice esiste nella banca dati AIFA ed è di una confezione autorizzata in Italia.', 'The code exists in the AIFA database and belongs to a pack authorised in Italy.'), 'packs');
    } else if (pack?.found === 'product') {
      add('packCode', 'warn', T(`Codice AIC ${pack.code}: confezione non trovata`, `AIC code ${pack.code}: pack not found`),
        T(`Le prime 6 cifre sono di ${titleCase(pack.name)}, ma le ultime 3 non corrispondono a nessuna confezione autorizzata. Ricontrolla le cifre sul bollino: se sono giuste, la confezione è sospetta.`,
          `The first 6 digits belong to ${titleCase(pack.name)}, but the last 3 match no authorised pack. Check the digits on the label again: if they are right, the pack is suspicious.`), 'packs');
    } else if (pack) {
      add('packCode', 'warn', T(`Codice AIC ${pack.code}: non trovato nella copia AIFA`, `AIC code ${pack.code}: absent from the AIFA snapshot`),
        T('Questo numero non è nella banca dati AIFA. Ricontrolla le 9 cifre sul bollino: quindi chiedi conferma al farmacista.',
          'This number is not in the AIFA database. Check the 9 digits on the label again: then confirm with a pharmacist.'), 'packs');
    } else if (!ambiguous && !foreign.length && !unauth.length) {
      add('packCode', 'unknown', T('Nessun codice AIC trovato', 'No AIC code found'),
        T('Fotografa il lato della scatola con il bollino (l’etichetta con il codice a barre) oppure scrivi le 9 cifre dopo “AIC”. Ogni medicinale venduto in Italia ce l’ha.',
          'Photograph the side of the box with the “bollino” (the label with the barcode) or type the 9 digits after “AIC”. Every medicine sold in Italy has one.'), 'packs');
    }
    // 4. Does the code belong to the medicine written on the box?
    const named = products.filter(p => !p.unauthorised);
    if (pack?.found && named.length) {
      const ing = String(pack.ingredients || '').toLowerCase();
      const same = named.some(p => p.name.toLowerCase() === pack.name.toLowerCase() || (p.atc && p.atc === pack.atc) || ing.includes(String(p.key || '').toLowerCase()));
      if (!same) add('packMatch', 'warn',
        T(`Il codice è di ${titleCase(pack.name)}, ma sulla scatola c’è scritto ${list(named.map(p => p.name))}`, `The code belongs to ${titleCase(pack.name)}, but the box says ${list(named.map(p => p.name))}`),
        T('Verifica la trascrizione del codice e mostra la confezione al farmacista.', 'Confirm the transcription and show the pack to a pharmacist.'), 'packs');
      else add('packMatch', 'pass', T('Il codice corrisponde al nome sulla scatola', 'The code matches the name on the box'),
        T('Attenzione: i falsari copiano anche scatole e codici veri. Conta soprattutto da dove l’hai comprato.', 'Note: counterfeiters copy real boxes and codes too. Where you bought it matters most.'), 'packs');
    }

    const fails = checks.filter(c => c.status === 'fail');
    const registered = checks.some(c => c.id === 'packCode' && c.status === 'pass');
    const verdict = fails.length ? 'red' : registered && !checks.some(c => c.status === 'warn') ? 'registered' : 'amber';
    checks.sort((a, b) => ORDER[a.status] - ORDER[b.status]);
    return {
      mode: 'pack', verdict, checks, pack, products, expiry,
      facts: { products, phrases, domains: [], shopDomains: [], socialDomains: [], vats: [], channel: 'unknown' },
      report: verdict === 'red' ? {
        to: reportAddress,
        subject: 'Segnalazione confezione sospetta' + (pack?.name ? ': ' + titleCase(pack.name) : unauth[0] ? ': ' + unauth[0].name : ''),
        body: ['Segnalazione di una confezione di medicinale sospetta, ricevuta dopo un acquisto.', '',
          pack ? `Codice AIC letto: ${pack.code}` : 'Nessun codice AIC sulla confezione.',
          products.length ? 'Medicinale indicato: ' + products.map(p => p.name).join(', ') : '', '',
          'Elementi riscontrati (verifica Secondo Clic su dati AIFA):', ...fails.map(c => '- ' + c.title.it), '',
          'Conservo la confezione, la ricevuta e i messaggi con il venditore. Allego le foto.'].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n')
      } : null
    };
  }

  // One box for everything: decide whether the person sent an offer (check before buying)
  // or a pack they already have (check the box). first: analyse() of the same text.
  const PACK_INTENT = /\b(gi[aà] compra\w*|l[' ]?ho compra\w*|l[' ]?ho ricevut\w*|mi [eè] arrivat\w*|ho ricevuto|already bought|i bought|it arrived|i received)\b/i;
  function wantsPack(text, first = null) {
    const t = String(text || '');
    if (PACK_INTENT.test(t) || /^\s*A?0\d{8}\s*$/.test(t)) return true;
    const sale = first ? first.facts.offer || first.facts.domains.length > 0 : /€|\beuro\b|https?:|www\./i.test(t);
    if (sale) return false;
    return findAic(t).labelled.length > 0 || FOREIGN.some(([re]) => re.test(t)) || Boolean(findExpiry(t));
  }

  // A note to bring to the pharmacist (or doctor): what was checked, what was found, the
  // sources, and the questions to ask. Plain words; the professional decides.
  const VERDICT_WORDS = {
    red: T('Non comprare', 'Don’t buy'), amber: T('Da verificare', 'To check'), green: T('I controlli ufficiali tornano', 'Official checks add up'),
    advice: T('Consiglio: serve la ricetta o la farmacia', 'Advice: a prescription or the pharmacy'), registered: T('Codice AIC registrato', 'AIC code registered'), empty: T('Niente da controllare', 'Nothing to check')
  };
  const CLASS_WORDS = { otc: T('da banco', 'over the counter'), sop: T('senza obbligo di ricetta', 'no prescription needed'), rx: T('con ricetta', 'prescription'), rxl: T('ricetta limitativa', 'restricted prescription'), rxs: T('ricetta speciale', 'special prescription') };
  function pharmacistNote(result, lang = 'it', when = new Date()) {
    const L = lang === 'en' ? 'en' : 'it';
    const date = when.toLocaleDateString(L === 'en' ? 'en-GB' : 'it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
    const f = result.facts || {};
    const products = (f.products || []).map(p => p.unauthorised
      ? `${p.name} (${L === 'en' ? 'not authorised in Italy' : 'non autorizzato in Italia'})`
      : `${p.name} (AIFA: ${[...new Set(p.classes.map(c => CLASS_WORDS[c]?.[L] || c))].join(', ')})`);
    const lines = [];
    lines.push(L === 'en' ? `Note for the pharmacist · Secondo Clic, ${date}` : `Nota per il farmacista · Secondo Clic, ${date}`);
    if (result.mode === 'pack') {
      lines.push(L === 'en' ? 'I checked a pack that reached me.' : 'Ho controllato una confezione che mi è arrivata.');
      if (result.pack?.found) lines.push((L === 'en' ? 'AIC code: ' : 'Codice AIC: ') + `${result.pack.code} · ${result.pack.name}${result.pack.description ? ' ' + result.pack.description : ''}`);
      if (result.expiry) lines.push((L === 'en' ? 'Expiry printed: ' : 'Scadenza stampata: ') + result.expiry.label);
    } else {
      lines.push(L === 'en' ? 'I checked an offer I received.' : 'Ho controllato un’offerta che ho ricevuto.');
      const where = [...(f.shopDomains || []), ...(f.socialDomains || [])];
      if (where.length) lines.push((L === 'en' ? 'Seller address: ' : 'Indirizzo del venditore: ') + where.slice(0, 2).join(', '));
    }
    if (products.length) lines.push((L === 'en' ? 'Medicines mentioned: ' : 'Medicinali citati: ') + products.join('; '));
    const vw = VERDICT_WORDS[result.verdict] || VERDICT_WORDS.empty;
    lines.push((L === 'en' ? 'Result: ' : 'Risultato: ') + vw[L]);
    const findings = (result.checks || []).filter(c => c.status === 'fail' || c.status === 'warn' || c.status === 'pass').slice(0, 4);
    if (findings.length) lines.push(...findings.map(c => `- ${c.status === 'pass' ? '✓' : c.status === 'fail' ? '✕' : '!'} ${c.title[L]}`));
    lines.push('');
    lines.push(L === 'en' ? 'My questions:' : 'Le mie domande:');
    const rx = (f.products || []).filter(p => p.rxOnly || p.mixed).map(p => p.name);
    if (rx.length) lines.push(L === 'en' ? `- Is it right that ${rx.join(', ')} needs a prescription, and how do I get it legally?` : `- È giusto che ${rx.join(', ')} richieda la ricetta, e come lo ottengo in modo legale?`);
    if (result.mode === 'pack') lines.push(L === 'en' ? '- Can you look at this pack and tell me whether it should be used, reported or disposed of?' : '- Può guardare questa confezione e dirmi se va usata, segnalata o smaltita?');
    else lines.push(L === 'en' ? '- Is this seller allowed to sell this medicine online, and what should I do instead?' : '- Questo venditore può vendere online questo medicinale, e cosa dovrei fare invece?');
    const sources = [...new Set((result.checks || []).map(c => c.source?.label?.[L]).filter(Boolean))].slice(0, 4);
    if (sources.length) lines.push('', (L === 'en' ? 'Sources: ' : 'Fonti: ') + sources.join('; '));
    lines.push(L === 'en' ? 'Secondo Clic gives evidence, not a diagnosis: the decision is yours.' : 'Secondo Clic dà prove, non una diagnosi: la decisione è sua.');
    return lines.join('\n');
  }

  const FOREIGN_SIGNS = FOREIGN.map(([re]) => re);
  // The active ingredient behind a product, for wording that never shows a trade name:
  // an ingredient match is itself; a brand maps through its ATC code when exactly one
  // single-substance ingredient shares it.
  function ingredientOf(product, data) {
    if (!product || product.unauthorised) return null;
    if (product.kind === 'ingredient') return product.key;
    const index = medicineIndex(data);
    if (!index || !product.atc) return null;
    if (!index.byAtc) {
      index.byAtc = new Map();
      for (const entry of index.ingredients.values()) {
        if (!entry.atc) continue;
        const seen = index.byAtc.get(entry.atc);
        index.byAtc.set(entry.atc, seen === undefined ? entry.key : null);
      }
    }
    return index.byAtc.get(product.atc) || null;
  }

  const api = { analyse, ingredientOf, skeleton, unpuny, checkPack, wantsPack, FOREIGN_SIGNS, findAic, findExpiry, pharmacistNote, packLookup, registerEntry, entryCodes, entryUrl, lookalike, core, distinctive, findDomains, findSpoofs, punyDecode, findVat, validVat, findPhrases, findProducts, editDistance, sameBusiness, SOURCES, reportAddress, HIGH_RISK, UNAUTHORISED };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SecondoClic = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
