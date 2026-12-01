/* SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const engine = node ? require('./engine.js') : root.SecondoClic;
  const ministry = new Set(['www.salute.gov.it', 'salute.gov.it']);
  const exampleAuthority = 'registro-farmacie.example';
  const entryPath = '/logocommercioelettronico/cercasitoecomm';
  const codePattern = /^[a-z0-9]{1,24}$/i;
  const hostPattern = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.?$/i;

  function webUrl(value) {
    if (!value || /[\s\\]/u.test(value)) return null;
    const candidate = /^https?:\/\//i.test(value) ? value : 'https://' + value;
    let url;
    try { url = new URL(candidate); } catch { return null; }
    if (url.username || url.password || url.port || !hostPattern.test(url.hostname)) return null;
    if (/^\d+(?:\.\d+){3}$/.test(url.hostname)) return null;
    return url;
  }

  // Links copied from a search result, a social post or an email are often wrappers
  // ("google.com/url?q=<real site>"). The seller is the destination inside, not Google.
  const GOOGLE = /(?:^|\.)google\.(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/;
  function wrappedTarget(url) {
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    const path = url.pathname.toLowerCase();
    const param = (...names) => names.map(n => url.searchParams.get(n)).find(Boolean) || null;
    if (GOOGLE.test(host) && ['/url', '/imgres', '/aclk'].includes(path)) return param('q', 'url', 'adurl', 'imgrefurl');
    if (GOOGLE.test(host) && path === '/search') {
      const query = param('q');
      return query && /^(?:https?:\/\/|www\.)\S+$/i.test(query.trim()) ? query.trim() : null;
    }
    if (/(?:^|\.)googleadservices\.com$|(?:^|\.)doubleclick\.net$/.test(host)) return param('adurl', 'ds_dest_url', 'url');
    if (/^(?:l|lm)\.facebook\.com$|^l\.messenger\.com$|^l\.instagram\.com$|^l\.threads\.net$/.test(host)) return param('u');
    if (/\.safelinks\.protection\.outlook\.com$/.test(host)) return param('url');
    if (/(?:^|\.)youtube\.com$/.test(host) && path === '/redirect') return param('q');
    if (host === 'out.reddit.com') return param('url');
    if (/(?:^|\.)duckduckgo\.com$/.test(host) && path === '/l/') return param('uddg');
    if (/(?:^|\.)bing\.com$/.test(host) && path === '/ck/a') {
      const u = param('u');
      if (u && u.startsWith('a1')) {
        try { return atob(u.slice(2).replace(/-/g, '+').replace(/_/g, '/')); } catch { return null; }
      }
    }
    return null;
  }

  const isAdLink = url => {
    const host = url.hostname.toLowerCase();
    return (GOOGLE.test(host) && /^\/(?:aclk|pagead\/aclk)$/i.test(url.pathname)) || /(?:^|\.)googleadservices\.com$|(?:^|\.)doubleclick\.net$/.test(host);
  };

  function unwrap(url) {
    let via = null;
    for (let hop = 0; hop < 3; hop++) {
      const inner = wrappedTarget(url);
      const next = inner && webUrl(inner.trim());
      if (!next) break;
      via ||= url.hostname.replace(/^www\./, '');
      url = next;
    }
    return { url, via };
  }

  // Sites that are never the seller: a search engine, a social network, a chat or a link
  // shortener. Checking them against the pharmacy register would say nothing useful.
  function platformOf(host) {
    const h = String(host || '').toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
    const is = list => list.some(d => h === d || h.endsWith('.' + d));
    if (GOOGLE.test(h) || is(['bing.com', 'duckduckgo.com', 'yahoo.com', 'ecosia.org', 'qwant.com', 'baidu.com', 'yandex.com', 'yandex.ru', 'startpage.com', 'search.brave.com'])) return 'search';
    if (is(['whatsapp.com', 'wa.me', 't.me', 'telegram.me', 'telegram.org', 'messenger.com', 'signal.me', 'snapchat.com'])) return 'messaging';
    if (is(['facebook.com', 'fb.com', 'fb.me', 'instagram.com', 'tiktok.com', 'x.com', 'twitter.com', 'youtube.com', 'youtu.be', 'reddit.com', 'linkedin.com', 'pinterest.com', 'threads.net', 'tumblr.com', 'vk.com'])) return 'social';
    if (is(['bit.ly', 't.co', 'tinyurl.com', 'goo.gl', 'ow.ly', 'buff.ly', 'is.gd', 'cutt.ly', 'rebrand.ly', 'shorturl.at', 'lnkd.in', 'tiny.cc', 'rb.gy', 'shorturl.com', 'linktr.ee'])) return 'shortener';
    return null;
  }

  function sellerAddress(value) {
    const text = String(value || '').trim();
    const candidates = /\s/u.test(text) ? text.match(/(?:https?:\/\/|www\.)[^\s<>"«»]+/gi) || [] : [text];
    const urls = candidates.map(candidate => webUrl(candidate.replace(/[.,!?…)\]}]+$/u, '')));
    if (!urls.length || urls.some(url => !url)) return { error: 'invalid' };
    const found = urls.map(unwrap);
    const hosts = [...new Set(found.map(({ url }) => url.hostname.replace(/\.$/, '')))];
    if (hosts.length !== 1) return { error: 'multiple' };
    const via = found.find(f => f.via)?.via || null;
    // An ad click link whose destination is not written in it: Google resolves it on its
    // own servers, so the seller cannot be known from the link alone.
    const ad = found.some(({ url }) => isAdLink(url));
    return { host: hosts[0], ...(via ? { via } : {}), ...(ad ? { ad } : {}) };
  }

  function badgeTarget(value, demo) {
    if (!value) return { state: 'notProvided' };
    const url = webUrl(value);
    if (!url) return { state: 'invalid' };
    const isAuthority = demo ? url.hostname === exampleAuthority : ministry.has(url.hostname);
    // Older official logo snippets use http. The protocol is not evidence either way:
    // the entry code is still checked against the snapshot.
    if (!isAuthority) return { state: 'otherSource', host: url.hostname };

    // Real logos link to several Ministry pages (p2_6.jsp, CercaSitoEComm, the veterinary
    // register). The page does not matter; one VOLID entry code identifies the seller.
    const ids = [...url.searchParams].filter(([key]) => key.toLowerCase() === 'volid').map(([, val]) => val.trim());
    if (ids.length !== 1 || !codePattern.test(ids[0])) return { state: 'noEntry', host: url.hostname };
    return { state: 'entry', host: url.hostname, code: ids[0].toUpperCase() };
  }

  function checkSeller({ seller, opened = '', badge = '', register, demo = false }) {
    const address = sellerAddress(seller);
    if (address.error) return { ...address, field: 'seller' };
    const { host } = address;
    const destination = opened.trim() ? sellerAddress(opened) : {};
    if (destination.error) return { ...destination, field: 'opened' };
    const openedHost = destination.host || null;
    const checkedHost = openedHost || host;
    const destinationChanged = comparableHost(checkedHost) !== comparableHost(host);
    if (demo && ![host, checkedHost].every(value => value.endsWith('.example'))) return { error: 'realDemo' };
    const available = Boolean(register?.entries?.length);
    const platform = address.ad ? 'ad' : platformOf(checkedHost);
    const listed = engine.registerEntry(checkedHost, register);
    const badgeInfo = badgeTarget(badge.trim(), demo);
    const matchesCode = entry => engine.entryCodes(entry).some(code => code.toUpperCase() === badgeInfo.code);
    const linked = badgeInfo.state === 'entry'
      ? register?.entries?.filter(matchesCode) || [] : [];
    // Lookalikes: decode punycode and fold confusable letters first, so "farmaciаlibia.it"
    // (Cyrillic а, xn--…) is compared as "farmacialibia.it". A decoded host that is itself
    // registered is a homoglyph copy, the strongest kind of imitation.
    let similar = null;
    if (!listed && available && !platform) {
      const plain = engine.skeleton(engine.unpuny(comparableHost(checkedHost)));
      const copied = plain !== comparableHost(checkedHost) && engine.registerEntry(plain, register);
      const near = copied ? { entry: copied, strong: true } : engine.lookalike(plain, register);
      if (near?.entry) similar = { domain: near.entry.domain, strong: Boolean(near.strong), homoglyph: Boolean(copied) };
    }
    let badgeState = badgeInfo.state;
    if (badgeState === 'entry') {
      badgeState = matchesCode(listed) ? 'matching' : linked.length ? 'different' : 'unknownEntry';
    }
    return {
      host,
      openedHost,
      destinationChanged,
      date: register?.built || null,
      listing: listed ? 'listed' : available ? 'missing' : 'unavailable',
      badgeState,
      badgeHost: badgeInfo.host,
      entryHosts: badgeState === 'matching' ? [listed.domain] : linked.map(entry => entry.domain),
      similar,
      platform,
      via: address.via || null,
      officialUrl: !demo && listed?.code ? engine.entryUrl(listed.code) : engine.SOURCES.directory.url
    };
  }

  // Match the register importer's convention for a leading www.
  const comparableHost = host => host.replace(/^www\./, '');
  const signalKeys = ['noRx', 'onlineRx', 'researchUse', 'compounded', 'discreet', 'payment', 'urgency', 'miracle'];
  // Results in Italian or English. The pharmacist note and the AIFA report stay Italian:
  // their readers are an Italian pharmacist and AIFA.
  const TEXT = {
    it: {
      signal: {
        noRx: 'Promette di vendere senza ricetta.',
        onlineRx: 'Offre una ricetta online insieme al medicinale.',
        researchUse: 'Dice “solo per ricerca”: è il travestimento tipico delle sostanze non autorizzate.',
        compounded: 'Parla di preparati “galenici” venduti a distanza.',
        discreet: 'Promette una spedizione anonima o discreta.',
        payment: 'Chiede pagamenti difficili da rintracciare.',
        urgency: 'Mette fretta (“solo oggi”, “ultimi pezzi”).',
        miracle: 'Promette risultati miracolosi.'
      },
      similar: d => `L’indirizzo somiglia a ${d}, che è nell’elenco.`,
      homoglyph: 'L’indirizzo usa lettere di un altro alfabeto che sembrano uguali alle nostre.',
      verdict: {
        unauthorised: ['Questa sostanza non è un medicinale autorizzato in Italia', 'Non si vende in farmacia né online. Non comprarla e parlane con il medico.'],
        prescription: ['Questo medicinale si vende solo con la ricetta', 'In Italia non si può comprare online. Si compra in farmacia, con la ricetta del medico. Non comprarlo qui.'],
        imitation: d => ['Questo sito imita una farmacia autorizzata', `Il nome assomiglia a ${d}, ma è un altro indirizzo. Non comprare qui.`],
        missingStale: ['Questo sito non è nella nostra copia dell’elenco, che ha più di un mese', 'Potrebbe essere stato autorizzato da poco: cerca l’indirizzo nell’elenco ufficiale del Ministero prima di comprare.'],
        missing: ['Questo sito non è nell’elenco ufficiale delle farmacie online', 'In Italia possono vendere farmaci online solo i siti nell’elenco del Ministero della Salute. Non comprare qui.'],
        redirected: ['Il link apre un sito diverso da quello scritto', 'Controlla l’indirizzo che si è aperto prima di comprare.'],
        green: ['Il sito è nell’elenco del Ministero', 'L’indirizzo coincide con una farmacia autorizzata alla vendita online. Online può vendere solo medicinali senza ricetta.'],
        noRxNeeded: ['Questo medicinale non richiede la ricetta', 'Si può comprare in farmacia, oppure online da una farmacia autorizzata. Per controllare un sito, incolla il suo link.'],
        listedNoAifa: ['Il sito è nell’elenco ufficiale, ma non abbiamo potuto controllare il medicinale', 'I dati AIFA non sono disponibili ora. Chiedi al farmacista se serve la ricetta.'],
        unavailable: ['Non siamo riusciti a leggere l’elenco ufficiale', 'Riprova tra poco, oppure cerca il sito nell’elenco del Ministero.'],
        packUnclear: ['Alcune confezioni di questo medicinale richiedono la ricetta', 'Online si possono vendere solo le confezioni senza ricetta. Controlla il codice AIC sulla confezione o chiedi al farmacista.'],
        listedPack: ['Il sito è nell’elenco ufficiale. Controlla la confezione', 'La farmacia è autorizzata, ma online può vendere solo le confezioni senza ricetta: alcune di questo medicinale la richiedono. Controlla il codice AIC.'],
        offer: ['Non abbiamo trovato niente da controllare', 'Incolla il link del sito che vende, oppure il nome del medicinale.'],
        platform: {
          ad: ['Questo è un annuncio di Google: il link nasconde il sito del venditore', 'Dal link non si vede chi vende. Apri l’annuncio e controlla il sito che si apre, oppure fai clic destro sulla pagina del negozio.'],
          search: ['È un motore di ricerca, non il venditore', 'Apri il risultato e controlla l’indirizzo della farmacia, oppure incolla qui il link del sito che vende.'],
          social: ['È un social network, non una farmacia', 'In Italia i farmaci si vendono online solo sui siti delle farmacie autorizzate. Se il post porta a un sito, controlla quel link.'],
          messaging: ['È una chat, non una farmacia', 'I farmaci non si vendono via chat. Se ti hanno mandato il link di un sito, controlla quello.'],
          shortener: ['Link abbreviato: non mostra il sito vero', 'Non sappiamo dove porta. Chiedi il link completo o, se lo apri, controlla l’indirizzo che compare.']
        }
      },
      check: {
        unauthorised: 'Contiene una sostanza non autorizzata in Italia',
        ingredient: i => `Il medicinale indicato (principio attivo: ${i})`,
        unnamed: 'Il medicinale indicato',
        rx: l => `${l} si compra solo con la ricetta del medico`,
        mixed: l => `${l}: alcune confezioni si comprano senza ricetta, altre solo con la ricetta`,
        otc: l => `${l} si può comprare senza ricetta`,
        rxPack: l => `${l}: in questa dose e confezione si compra solo con la ricetta`,
        mixedPack: l => `${l}: alcune confezioni di questa dose richiedono la ricetta. Il codice AIC sulla confezione dice quale`,
        aic: c => `La confezione con codice AIC ${c} si compra solo con la ricetta`
      },
      danger: 'I farmaci venduti fuori dai canali autorizzati possono essere falsi: dentro può esserci un’altra sostanza, la dose sbagliata o niente.',
      familyEnd: { red: 'Ne parliamo?', amber: 'Meglio controllare prima di comprare.', green: '', info: '' },
      noOpen: '(non aprirlo)',
      demo: 'Esempio inventato con un registro simulato.',
      registerDate: d => `Elenco del Ministero della Salute aggiornato al ${d}.`,
      aifaDate: d => `Banca dati AIFA aggiornata al ${d}.`,
      opened: h => `Il link apre ${h}.`,
      demoFamily: 'Esempio di prova.',
      checkedSite: h => `Ho controllato il sito ${h} con il clic giusto.`,
      checkedOffer: 'Ho controllato l’offerta con il clic giusto.',
      aifaLink: 'Banca dati AIFA', directoryLink: 'Elenco ufficiale'
    },
    en: {
      signal: {
        noRx: 'Promises to sell without a prescription.',
        onlineRx: 'Offers an online prescription with the medicine.',
        researchUse: 'Says “for research only”: the usual disguise for unauthorised substances.',
        compounded: 'Mentions “compounded” preparations sold at a distance.',
        discreet: 'Promises anonymous or discreet shipping.',
        payment: 'Asks for payments that are hard to trace.',
        urgency: 'Rushes you (“today only”, “last items”).',
        miracle: 'Promises miracle results.'
      },
      similar: d => `The address looks like ${d}, which is on the register.`,
      homoglyph: 'The address uses letters from another alphabet that look like ours.',
      verdict: {
        unauthorised: ['This substance is not an authorised medicine in Italy', 'It is not sold in pharmacies or online. Don’t buy it, and talk to your doctor.'],
        prescription: ['This medicine is sold only with a prescription', 'In Italy it cannot be bought online. You buy it at a pharmacy, with a doctor’s prescription. Don’t buy it here.'],
        imitation: d => ['This site imitates an authorised pharmacy', `The name looks like ${d}, but it is a different address. Don’t buy here.`],
        missingStale: ['This site is not in our copy of the list, which is over a month old', 'It may have been authorised recently: look the address up on the official Ministry list before buying.'],
        missing: ['This site is not on the official list of online pharmacies', 'In Italy only sites on the Ministry of Health list may sell medicines online. Don’t buy here.'],
        redirected: ['The link opens a different site from the one written', 'Check the address that opened before buying.'],
        green: ['The site is on the Ministry register', 'The address matches a pharmacy authorised to sell online. Online it may only sell non-prescription medicines.'],
        noRxNeeded: ['This medicine does not need a prescription', 'You can buy it at a pharmacy, or online from an authorised pharmacy. To check a site, paste its link.'],
        listedNoAifa: ['The site is on the official list, but we couldn’t check the medicine', 'AIFA data is unavailable right now. Ask a pharmacist whether it needs a prescription.'],
        unavailable: ['We couldn’t read the official list', 'Try again shortly, or look the site up on the Ministry list.'],
        packUnclear: ['Some packs of this medicine need a prescription', 'Only packs without a prescription may be sold online. Check the AIC code on the pack or ask a pharmacist.'],
        listedPack: ['The site is on the official list. Check the pack', 'The pharmacy is authorised, but online it may only sell packs without a prescription, and some packs of this medicine need one. Check the AIC code.'],
        offer: ['We found nothing to check', 'Paste the link of the site selling it, or the name of the medicine.'],
        platform: {
          ad: ['This is a Google ad: the link hides the seller’s site', 'The link doesn’t show who is selling. Open the ad and check the site that opens, or right-click on the shop’s page.'],
          search: ['This is a search engine, not the seller', 'Open the result and check the pharmacy’s own address, or paste the link of the site that sells.'],
          social: ['This is a social network, not a pharmacy', 'In Italy medicines are sold online only on the sites of authorised pharmacies. If the post links to a site, check that link.'],
          messaging: ['This is a chat, not a pharmacy', 'Medicines are not sold by chat. If you were sent a site’s link, check that one.'],
          shortener: ['Shortened link: it hides the real site', 'We can’t tell where it leads. Ask for the full link or, if you open it, check the address that appears.']
        }
      },
      check: {
        unauthorised: 'Contains a substance not authorised in Italy',
        ingredient: i => `The medicine mentioned (active ingredient: ${i})`,
        unnamed: 'The medicine mentioned',
        rx: l => `${l} can only be bought with a doctor’s prescription`,
        mixed: l => `${l}: some packs need no prescription, others do`,
        otc: l => `${l} can be bought without a prescription`,
        rxPack: l => `${l}: at this strength and pack size it needs a prescription`,
        mixedPack: l => `${l}: some packs at this strength need a prescription. The AIC code on the pack tells which`,
        aic: c => `The pack with AIC code ${c} needs a prescription`
      },
      danger: 'Medicines sold outside authorised channels can be fake: they may contain another substance, the wrong dose or nothing at all.',
      familyEnd: { red: 'Shall we talk about it?', amber: 'Better to check before buying.', green: '', info: '' },
      noOpen: '(don’t open it)',
      demo: 'Made-up example with a simulated register.',
      registerDate: d => `Ministry of Health register as of ${d}.`,
      aifaDate: d => `AIFA database as of ${d}.`,
      opened: h => `The link opens ${h}.`,
      demoFamily: 'Test example.',
      checkedSite: h => `I checked the site ${h} with Il Clic Giusto.`,
      checkedOffer: 'I checked the offer with Il Clic Giusto.',
      aifaLink: 'AIFA database', directoryLink: 'Official register'
    }
  };
  // A person retelling a past purchase is not making an offer. Only for text a person
  // wrote or selected: a shop page with a review saying "ho comprato" is still a shop.
  const purchaseHistory = /\b(?:ho (?:pagato|comprato|acquistato|ritirato)|i (?:paid|bought|picked up))\b/i;
  const directory = engine.SOURCES.directory.url;
  const aifa = engine.SOURCES.aifa.url;

  // Colour comes only from official facts: the AIFA prescription status of a medicine
  // offered for sale, and the seller's own entry in the Ministry register. Warning
  // phrases, domain age and other heuristics are listed as signals and never decide it.
  // One answer per kind of finding, the same wherever it appears.
  // Seller: an imitation or an address missing from the list is red; an exact listed
  // address is green. The EU logo is not used: anyone can paste a copy of it.
  // Medicine: prescription-only or unauthorised is always red; no prescription needed is
  // green; a medicine whose packs differ is amber with one instruction (check the AIC code).
  function offerVerdict(site, restriction, offerUnavailable, L, found = {}) {
    const v = L.verdict;
    const seller = site && !site.platform;
    if (seller && site.similar?.strong) return ['red', ...v.imitation(site.similar.domain)];
    if (seller && site.listing === 'missing') return found.stale ? ['amber', ...v.missingStale] : ['red', ...v.missing];
    if (restriction?.unauthorised || found.unauthorised) return ['red', ...v.unauthorised];
    if (restriction || found.rx) return ['red', ...v.prescription];
    if (site?.platform) return ['amber', ...v.platform[site.platform]];
    if (site?.destinationChanged) return ['amber', ...v.redirected];
    if (site?.listing === 'listed') {
      if (offerUnavailable) return ['amber', ...v.listedNoAifa];
      if (found.packUnclear) return ['amber', ...v.listedPack];
      return ['green', ...v.green];
    }
    if (site?.listing === 'unavailable') return ['amber', ...v.unavailable];
    if (found.packUnclear) return ['amber', ...v.packUnclear];
    if (found.otc) return ['green', ...v.noRxNeeded];
    return ['info', ...v.offer];
  }

  const RX_CLASSES = new Set(['rx', 'rxl', 'rxs']);
  const COUNT_WORD = /(\d{1,4})\s*(?:x\s*)?(?:compresse|compressa|cpr|capsule|capsula|cps|caps|bustine|bustina|buste|fiale|flaconcini|supposte|cerotti|penne|siringhe|pastiglie|tavolette|confetti)\b/g;
  const DOSE = /(\d+(?:[.,]\d+)?)\s*(mg|g|mcg|µg)\b/g;
  const classOf = list => {
    const cls = String(list || '').split(',').filter(Boolean);
    if (!cls.length) return null;
    return cls.every(c => RX_CLASSES.has(c)) ? 'rx' : cls.some(c => RX_CLASSES.has(c)) ? 'mixed' : 'otc';
  };

  // A medicine that has both prescription and non-prescription packs is placed by the
  // strength and pack size written in the offer (AIFA data, per pack).
  function packClass(product, text, medicines) {
    const ingredient = engine.ingredientOf(product, medicines) || (product.kind === 'ingredient' ? product.key : null);
    const table = ingredient && medicines?.strengths?.[ingredient];
    if (!table) return null;
    const lower = String(text).toLowerCase();
    const counts = [...lower.matchAll(COUNT_WORD)].map(m => String(+m[1]));
    let result = null;
    for (const m of lower.matchAll(DOSE)) {
      const n = parseFloat(m[1].replace(',', '.'));
      const mg = m[2] === 'g' ? n * 1000 : m[2] === 'mg' ? n : n / 1000;
      const byCount = table[String(+mg.toFixed(4))];
      if (!byCount) continue;
      const exact = counts.map(c => byCount[c]).find(Boolean);
      const found = classOf(exact || byCount['*']);
      if (found === 'rx') return 'rx';
      result = result === 'mixed' || found === 'mixed' ? 'mixed' : found;
    }
    return result;
  }

  // AIC codes written in the text (the 9-digit code on every Italian pack), with their class.
  function aicPacks(text, aic) {
    if (!aic?.products || !text) return [];
    const { labelled, bare } = engine.findAic(text);
    return [...labelled.map(l => l.code), ...bare].map(code => ({ code, cls: classOf(aic.products[code.slice(0, 6)]?.[code.slice(6)]) }))
      .filter(p => p.cls);
  }

  // Medicine findings in plain words, by active ingredient: never a trade name.
  function medicineChecks(offer, medicines, restricted, L, packs = {}) {
    const offered = new Set([...(offer?.facts.offered || []), ...(packs.rxKeys || [])]);
    const seen = new Set();
    const checks = [];
    for (const product of offer?.facts.products || []) {
      if (product.unauthorised) {
        if (!seen.has('unauthorised')) checks.push({ status: restricted ? 'fail' : 'warn', title: L.check.unauthorised });
        seen.add('unauthorised');
        continue;
      }
      const ingredient = engine.ingredientOf(product, medicines);
      const label = ingredient ? L.check.ingredient(ingredient) : L.check.unnamed;
      if (seen.has(label)) continue;
      seen.add(label);
      if (product.rxOnly) checks.push({ status: restricted || packs.rxRed ? 'fail' : 'info', title: L.check.rx(label) });
      else if (packs.rxKeys?.includes(product.key)) checks.push({ status: restricted || packs.rxRed ? 'fail' : 'info', title: L.check.rxPack(label) });
      else if (packs.otcKeys?.includes(product.key)) checks.push({ status: 'pass', title: L.check.otc(label) });
      else if (product.mixed && packs.mixedKeys?.includes(product.key)) checks.push({ status: 'info', title: L.check.mixedPack(label) });
      else if (product.mixed) checks.push({ status: 'info', title: L.check.mixed(label) });
      else checks.push({ status: 'pass', title: L.check.otc(label) });
    }
    for (const pack of (packs.aicRx || []).slice(0, 2)) checks.unshift({ status: restricted ? 'fail' : 'info', title: L.check.aic(pack.code) });
    // The finding that decided the colour comes first.
    const rank = { fail: 0, warn: 1, info: 2, pass: 3 };
    return checks.sort((a, b) => rank[a.status] - rank[b.status]).slice(0, 3);
  }

  function checkOffer({ seller = '', opened = '', badge = '', offerText = '', products: readProducts = [], register, medicines, aic = null, demo = false, capture = false, lang = 'it' }) {
    const L = TEXT[lang] || TEXT.it;
    const IT = TEXT.it;
    const message = seller.trim();
    const address = message && sellerAddress(message);
    const explicitUrl = /https?:\/\/|(?:^|\s)www\./i.test(message);
    const domains = !explicitUrl && address?.error === 'invalid' ? engine.findDomains(message) : [];
    if (domains.length > 1) return { error: 'multiple', field: 'seller' };
    let website = explicitUrl || address?.host || address?.error === 'multiple' ? message : domains[0];
    // A selected search result or ad often carries the seller's address in its text
    // ("Ozempic 0,25 mg … https://www.shop.com › ozempic"). One site there is the seller.
    let siteFromText = false;
    if (!website && !opened.trim() && offerText.trim()) {
      const urls = offerText.match(/(?:https?:\/\/|www\.)[^\s<>"«»›]+/gi) || [];
      const hosts = [...new Set(urls.map(u => sellerAddress(u).host).filter(h => h && !platformOf(h)))];
      const named = hosts.length ? hosts : [...new Set(engine.findDomains(offerText).filter(h => !platformOf(h)))];
      if (named.length === 1) { website = named[0]; siteFromText = true; }
    }
    if (!website && !message && !offerText.trim() && !opened.trim()) return { error: 'empty', field: 'seller' };
    if (!website && badge.trim() && !opened.trim()) return { error: 'missingSite', field: 'seller' };
    // A link plus another seller's name in the same message: ask which one to check rather
    // than judging one and staying silent about the other.
    if (website && explicitUrl && address?.host) {
      const main = comparableHost(address.host);
      const others = engine.findDomains(message).map(comparableHost)
        .filter(h => h !== main && !platformOf(h) && !/(?:^|\.)gov\.it$/.test(h) && !(address.via && h === comparableHost(address.via)) && !main.endsWith('.' + h));
      if (others.length) return { error: 'multiple', field: 'seller' };
    }

    const site = website || opened.trim()
      ? checkSeller({ seller: website || opened, opened: website ? opened : '', badge: '', register, demo }) : null;
    if (site?.error) return site;
    const text = [message && (message !== website || /\s/u.test(message)) ? message : '', offerText.trim()].filter(Boolean).join('\n');
    // Names listed by the screenshot reader, and, in a short typed question such as
    // "serve la ricetta per la tachipirina?", a medicine name on its own.
    const shortText = text && text.split(/\s+/).length <= 10;
    const looseNames = shortText && medicines ? engine.findProducts(text, medicines, [], { loose: true }).map(p => p.key) : [];
    const names = [...new Set([...readProducts.filter(n => typeof n === 'string').slice(0, 10), ...looseNames])];
    const offer = text || names.length ? engine.analyse({ facts: { text, products: names }, medicines }) : null;
    const retold = !capture && purchaseHistory.test(text);
    const offeredRx = (offer?.facts.products || []).find(p => p.rxOnly && (offer.facts.offered || []).includes(p.key));
    const offeredUnauth = offer?.facts.offer && (offer.facts.products || []).find(p => p.unauthorised);
    const saleContext = Boolean(offer?.facts.offer || site || capture);
    const packs = { rxKeys: [], otcKeys: [], mixedKeys: [], aicRx: [] };
    for (const product of offer?.facts.products || []) {
      if (!product.mixed) continue;
      const placed = packClass(product, text, medicines);
      if (placed === 'rx') packs.rxKeys.push(product.key);
      else if (placed === 'otc') packs.otcKeys.push(product.key);
      else if (placed === 'mixed') packs.mixedKeys.push(product.key);
    }
    packs.aicRx = aicPacks(text, aic).filter(p => p.cls === 'rx');
    const offeredPack = saleContext ? (offer?.facts.products || []).find(p => packs.rxKeys.includes(p.key)) || (packs.aicRx[0] && { aic: packs.aicRx[0].code }) : null;
    const restriction = retold || (capture && site?.listing === 'listed') ? null : offeredRx || offeredUnauth || offeredPack || null;
    const offerUnavailable = Boolean(text && !medicines);
    const products = offer?.facts.products || [];
    const stale = Boolean(site?.date) && Date.now() - Date.parse(site.date) > 45 * 864e5;
    // A right-click on a whole page of a listed pharmacy reads its catalogue, not one offer:
    // the seller is checked, and the medicines found are listed for information only.
    const catalogue = capture && site?.listing === 'listed';
    const medicines_ = products.filter(p => !p.unauthorised);
    const rxFound = medicines_.some(p => p.rxOnly) || packs.rxKeys.length > 0 || packs.aicRx.length > 0;
    const unresolved = medicines_.some(p => p.mixed && !packs.rxKeys.includes(p.key) && !packs.otcKeys.includes(p.key));
    const found = {
      rx: !catalogue && rxFound,
      unauthorised: !catalogue && products.some(p => p.unauthorised),
      packUnclear: !retold && !catalogue && !rxFound && unresolved,
      otc: !rxFound && !unresolved && medicines_.length > 0,
      medicine: medicines_.length > 0,
      stale
    };
    const [verdict, reason, action] = offerVerdict(site, restriction, offerUnavailable, L, found);
    const [, reasonIt] = offerVerdict(site, restriction, offerUnavailable, IT, found);
    packs.rxRed = found.rx;
    const checks = medicineChecks(offer, medicines, Boolean(restriction), L, packs);
    const checksIt = lang === 'it' ? checks : medicineChecks(offer, medicines, Boolean(restriction), IT, packs);
    const signals = signalKeys.filter(key => offer?.facts.phrases[key]).map(key => L.signal[key]);
    if (site?.similar && !site.similar.strong) signals.push(L.similar(site.similar.domain));
    if (site?.similar?.homoglyph) signals.push(L.homoglyph);

    const checkedHost = site?.openedHost || site?.host;
    const formatDate = date => date.split('-').reverse().join('/');
    const registerDate = site?.date ? formatDate(site.date) : null;
    const medicinesDate = text && medicines?.built ? formatDate(medicines.built) : null;
    const sourceNoteIn = T => demo ? T.demo : [
      registerDate ? T.registerDate(registerDate) : '',
      medicinesDate ? T.aifaDate(medicinesDate) : ''
    ].filter(Boolean).join(' ');
    const sourceNote = sourceNoteIn(L);
    // Addresses are written with [.] so a messaging app does not turn them into links.
    const addressText = host => host.replaceAll('.', '[.]');
    const officialUrl = site && !site.platform ? site.officialUrl : aifa;
    const shownHost = host => verdict === 'red' ? `${addressText(host)} ${L.noOpen}` : host;
    const familyMessage = [
      demo ? L.demoFamily : '',
      site ? L.checkedSite(shownHost(site.host)) : L.checkedOffer,
      `${reason}.`,
      site?.destinationChanged ? L.opened(shownHost(site.openedHost)) : '',
      action, L.familyEnd[verdict]
    ].filter(Boolean).join(' ') + `\n\n${officialUrl === aifa ? L.aifaLink : L.directoryLink}: ${officialUrl === aifa ? aifa : directory}`;
    const danger = verdict === 'red' ? L.danger : '';
    const pharmacistNote = [
      'Buongiorno, ho ricevuto questa offerta di un medicinale e vorrei un suo parere prima di acquistare.',
      checkedHost ? `Sito: ${checkedHost}` : '',
      checksIt.length ? checksIt.map(c => `- ${c.title}`).join('\n') : '',
      `Esito del controllo: ${reasonIt}.`,
      found.rx ? 'Il medico me lo può prescrivere? Ci sono alternative?' : 'Si può comprare senza ricetta? Dove lo posso comprare in sicurezza?'
    ].filter(Boolean).join('\n');
    // A report needs something to act on: a medicine offered against the rules, a copied logo
    // or an imitation, or an unlisted site actually offering medicines. Absence alone is not.
    const reportable = Boolean(restriction) || site?.similar?.strong ||
      (site?.listing === 'missing' && found.medicine && saleContext);
    const reportEmail = verdict === 'red' && reportable && !demo ? {
      to: engine.reportAddress,
      subject: restriction ? 'Segnalazione: possibile vendita online di un medicinale con ricetta' : 'Segnalazione: sito che vende medicinali e non risulta nell’elenco ufficiale',
      body: [
        'Buongiorno, segnalo un’offerta online di medicinali da verificare.',
        `Data e ora del controllo: ${new Date().toLocaleString('it-IT', { timeZone: 'Europe/Rome' })}`,
        checkedHost ? `Indirizzo: ${checkedHost}` : '',
        site?.via ? `Link ricevuto tramite: ${site.via}` : '',
        site?.openedHost && site.destinationChanged ? `Indirizzo indicato nel messaggio: ${site.host}` : '',
        `Esito del controllo: ${reasonIt}.`,
        checksIt.filter(c => c.status === 'fail').map(c => c.title).join('\n'),
        sourceNoteIn(IT),
        'Allego il link originale e uno screenshot dell’offerta:',
        '(Segnalazione preparata con Il Clic Giusto, che confronta il sito con l’elenco del Ministero della Salute e la banca dati AIFA.)'
      ].filter(Boolean).join('\n\n')
    } : null;
    return { site, siteFromText, hasOffer: Boolean(text), offerUnavailable, verdict, reason, action, checks, signals, sourceNote,
      registerDate, familyMessage, pharmacistNote, reportEmail, officialUrl, danger, lang: TEXT[lang] ? lang : 'it',
      labelKey: verdict === 'green' && !site ? 'verdict.noRx' : null };
  }

  const samples = Object.freeze({
    different: { seller: 'farmacia-porto.example', badge: `https://${exampleAuthority}${entryPath}?useMode=getDettaglio&VOLID=DEMO01` },
    match: { seller: 'farmacia-porta.example', badge: `https://${exampleAuthority}${entryPath}?useMode=getDettaglio&VOLID=DEMO01` },
    redirected: {
      seller: 'farmacia-ponte.example',
      opened: 'farmacia-porta.example',
      badge: `https://${exampleAuthority}${entryPath}?useMode=getDettaglio&VOLID=DEMO01`
    },
    missing: { seller: 'farmacia-nebbia.example', badge: '' }
  });
  const demoRegister = Object.freeze({ entries: [{ domain: 'farmacia-porta.example', code: 'DEMO01' }] });

  const api = { checkSeller, checkOffer, sellerAddress, samples, demoRegister, directory, aifa };
  if (node) module.exports = api;
  else root.SecondoClicSeller = api;
})(globalThis);
