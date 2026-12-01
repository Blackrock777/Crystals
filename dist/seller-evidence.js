/* SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const engine = node ? require('./engine.js') : root.SecondoClic;
  const ministry = new Set(['www.salute.gov.it', 'salute.gov.it']);
  const exampleAuthority = 'registro-farmacie.example';
  const entryPath = '/logocommercioelettronico/cercasitoecomm';
  const legacyEntryPath = '/portale/temi/ecommerce_farmaci_integrazione.jsp';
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

  function sellerAddress(value) {
    const text = String(value || '').trim();
    const candidates = /\s/u.test(text) ? text.match(/(?:https?:\/\/|www\.)[^\s<>"«»]+/gi) || [] : [text];
    const urls = candidates.map(candidate => webUrl(candidate.replace(/[.,!?…)\]}]+$/u, '')));
    if (!urls.length || urls.some(url => !url)) return { error: 'invalid' };
    const hosts = [...new Set(urls.map(url => url.hostname.replace(/\.$/, '')))];
    return hosts.length === 1 ? { host: hosts[0] } : { error: 'multiple' };
  }

  function badgeTarget(value, demo) {
    if (!value) return { state: 'notProvided' };
    const url = webUrl(value);
    if (!url) return { state: 'invalid' };
    const isAuthority = demo ? url.hostname === exampleAuthority : ministry.has(url.hostname);
    // Older official logo snippets use http. The protocol is not evidence either way:
    // the entry code is still checked against the snapshot.
    if (!isAuthority) return { state: 'otherSource', host: url.hostname };

    const path = url.pathname.toLowerCase();
    const params = name => [...url.searchParams].filter(([key]) => key.toLowerCase() === name).map(([, val]) => val);
    const ids = params('volid');
    const modes = params('usemode');
    const detailRoute = path === entryPath && modes.length === 1 && modes[0].toLowerCase() === 'getdettaglio';
    if (!(detailRoute || path === legacyEntryPath) || ids.length !== 1 || !codePattern.test(ids[0])) {
      return { state: 'noEntry', host: url.hostname };
    }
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
    const listed = engine.registerEntry(checkedHost, register);
    const badgeInfo = badgeTarget(badge.trim(), demo);
    const matchesCode = entry => engine.entryCodes(entry).some(code => code.toUpperCase() === badgeInfo.code);
    const linked = badgeInfo.state === 'entry'
      ? register?.entries?.filter(matchesCode) || [] : [];
    // Lookalikes: decode punycode and fold confusable letters first, so "farmaciаlibia.it"
    // (Cyrillic а, xn--…) is compared as "farmacialibia.it". A decoded host that is itself
    // registered is a homoglyph copy, the strongest kind of imitation.
    let similar = null;
    if (!listed && available) {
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
      officialUrl: !demo && listed?.code ? engine.entryUrl(listed.code) : engine.SOURCES.directory.url
    };
  }

  // Match the register importer's convention for a leading www.
  const comparableHost = host => host.replace(/^www\./, '');
  const signalKeys = ['noRx', 'onlineRx', 'researchUse', 'compounded', 'discreet', 'payment', 'urgency', 'miracle'];
  const signalText = {
    noRx: 'Promette di vendere senza ricetta.',
    onlineRx: 'Offre una ricetta online insieme al medicinale.',
    researchUse: 'Dice “solo per ricerca”: è il travestimento tipico delle sostanze non autorizzate.',
    compounded: 'Parla di preparati “galenici” venduti a distanza.',
    discreet: 'Promette una spedizione anonima o discreta.',
    payment: 'Chiede pagamenti difficili da rintracciare.',
    urgency: 'Mette fretta (“solo oggi”, “ultimi pezzi”).',
    miracle: 'Promette risultati miracolosi.'
  };
  // A person retelling a past purchase is not making an offer. Only for text a person
  // wrote or selected: a shop page with a review saying "ho comprato" is still a shop.
  const purchaseHistory = /\b(?:ho (?:pagato|comprato|acquistato|ritirato)|i (?:paid|bought|picked up))\b/i;
  const directory = engine.SOURCES.directory.url;
  const aifa = engine.SOURCES.aifa.url;

  // Colour comes only from official facts: the AIFA prescription status of a medicine
  // offered for sale, and the seller's own entry in the Ministry register. Warning
  // phrases, domain age and other heuristics are listed as signals and never decide it.
  function offerVerdict(site, restriction, offerUnavailable) {
    if (restriction) return ['red', restriction.unauthorised ? 'Sostanza non autorizzata in Italia' : 'Medicinale con obbligo di ricetta',
      restriction.unauthorised ? 'Non è un medicinale autorizzato: non si vende in farmacia né online. Non acquistarla e parlane con il medico.'
        : 'In Italia i medicinali con ricetta non si vendono online. Non acquistare: chiedi al medico o al farmacista.'];
    if (site?.badgeState === 'different') return ['red', 'Il logo porta alla scheda di un altro sito', 'Il logo è stato copiato da un’altra farmacia. Non acquistare e confronta i due indirizzi.'];
    if (site?.similar?.strong) return ['red', 'L’indirizzo imita una farmacia autorizzata', `Somiglia a ${site.similar.domain}, che è nell’elenco, ma non è lo stesso indirizzo. Non acquistare.`];
    if (site?.listing === 'missing') return ['red', 'Il sito non è nell’elenco del Ministero', 'In Italia può vendere farmaci online solo chi è nell’elenco ufficiale. Non acquistare: chiedi al farmacista.'];
    if (site?.destinationChanged) return ['amber', 'Si è aperto un altro sito', 'Il link porta a un indirizzo diverso. Controlla quello aperto prima di acquistare.'];
    if (site?.badgeState === 'matching' && !offerUnavailable) return ['green', 'Il sito è nell’elenco del Ministero', 'Il logo porta alla sua scheda ufficiale. Online può vendere solo medicinali senza ricetta.'];
    if (site?.badgeState === 'matching') return ['amber', 'Il sito è nell’elenco. Il medicinale è da verificare', 'I dati AIFA non sono disponibili ora. Chiedi al farmacista se il medicinale richiede la ricetta.'];
    if (site?.listing === 'listed') return ['amber', 'Il sito è nell’elenco. Il logo non è verificato', 'Sul sito, il logo deve aprire la sua scheda sul sito del Ministero. Controllalo prima di acquistare.'];
    if (site?.listing === 'unavailable') return ['amber', 'Elenco del Ministero non disponibile', 'Cerca l’indirizzo nell’elenco ufficiale o chiedi al farmacista.'];
    return ['amber', 'Offerta da verificare', 'Chiedi al farmacista. Per controllare anche il venditore, aggiungi il link del sito.'];
  }

  const capitalise = text => text.charAt(0).toUpperCase() + text.slice(1);

  // Medicine findings in plain words, by active ingredient: never a trade name.
  function medicineChecks(offer, medicines, restricted) {
    const offered = new Set(offer?.facts.offered || []);
    const seen = new Set();
    const checks = [];
    for (const product of offer?.facts.products || []) {
      if (product.unauthorised) {
        if (!seen.has('unauthorised')) checks.push({ status: restricted ? 'fail' : 'warn', title: 'Contiene una sostanza non autorizzata in Italia' });
        seen.add('unauthorised');
        continue;
      }
      const ingredient = engine.ingredientOf(product, medicines);
      const label = ingredient ? `Principio attivo ${ingredient}` : 'Il medicinale citato';
      if (seen.has(label)) continue;
      seen.add(label);
      if (product.rxOnly) checks.push({ status: restricted && offered.has(product.key) ? 'fail' : 'info', title: `${label}: serve la ricetta (AIFA)` });
      else if (product.mixed) checks.push({ status: 'info', title: `${label}: alcune confezioni richiedono la ricetta (AIFA)` });
      else checks.push({ status: 'pass', title: `${label}: senza obbligo di ricetta (AIFA)` });
    }
    return checks.slice(0, 3);
  }

  function checkOffer({ seller = '', opened = '', badge = '', offerText = '', register, medicines, demo = false, capture = false }) {
    const message = seller.trim();
    const address = message && sellerAddress(message);
    const explicitUrl = /https?:\/\/|(?:^|\s)www\./i.test(message);
    const domains = !explicitUrl && address?.error === 'invalid' ? engine.findDomains(message) : [];
    if (domains.length > 1) return { error: 'multiple', field: 'seller' };
    const website = explicitUrl || address?.host || address?.error === 'multiple' ? message : domains[0];
    if (!website && !message && !offerText.trim() && !opened.trim()) return { error: 'empty', field: 'seller' };
    if (!website && badge.trim() && !opened.trim()) return { error: 'missingSite', field: 'seller' };

    const site = website || opened.trim()
      ? checkSeller({ seller: website || opened, opened: website ? opened : '', badge, register, demo }) : null;
    if (site?.error) return site;
    const text = [message && (message !== website || /\s/u.test(message)) ? message : '', offerText.trim()].filter(Boolean).join('\n');
    const offer = text ? engine.analyse({ facts: { text }, medicines }) : null;
    const retold = !capture && purchaseHistory.test(text);
    const offeredRx = (offer?.facts.products || []).find(p => p.rxOnly && (offer.facts.offered || []).includes(p.key));
    const offeredUnauth = offer?.facts.offer && (offer.facts.products || []).find(p => p.unauthorised);
    const restriction = retold ? null : offeredRx || offeredUnauth || null;
    const offerUnavailable = Boolean(text && !medicines);
    const [verdict, reason, action] = offerVerdict(site, restriction, offerUnavailable);
    const checks = medicineChecks(offer, medicines, Boolean(restriction));
    const signals = signalKeys.filter(key => offer?.facts.phrases[key]).map(key => signalText[key]);
    if (site?.similar && !site.similar.strong) signals.push(`L’indirizzo somiglia a ${site.similar.domain}, che è nell’elenco.`);
    if (site?.similar?.homoglyph) signals.push('L’indirizzo usa lettere di un altro alfabeto che sembrano uguali alle nostre.');

    const checkedHost = site?.openedHost || site?.host;
    const formatDate = date => date.split('-').reverse().join('/');
    const registerDate = site?.date ? formatDate(site.date) : null;
    const medicinesDate = text && medicines?.built ? formatDate(medicines.built) : null;
    const sourceNote = demo ? 'Esempio inventato con un registro simulato.' : [
      registerDate ? `Elenco del Ministero della Salute aggiornato al ${registerDate}.` : '',
      medicinesDate ? `Banca dati AIFA aggiornata al ${medicinesDate}.` : ''
    ].filter(Boolean).join(' ');
    // Addresses are written with [.] so a messaging app does not turn them into links.
    const addressText = host => host.replaceAll('.', '[.]');
    const openedNote = site?.destinationChanged ? `Il link apre ${addressText(site.openedHost)}.` : '';
    const linkedNote = site?.badgeState === 'different' && site.entryHosts.length
      ? `Il logo porta alla scheda di ${site.entryHosts.map(addressText).join(', ')}.` : '';
    const officialUrl = restriction || !site ? aifa : site.officialUrl;
    const familyMessage = [
      demo ? 'Esempio di prova.' : '',
      site ? `Ho controllato ${addressText(site.host)} con il clic giusto.` : 'Ho controllato l’offerta con il clic giusto.',
      `${reason}.`, openedNote, linkedNote, action, sourceNote
    ].filter(Boolean).join(' ') + `\n\n${officialUrl === aifa ? 'Banca dati AIFA' : 'Elenco ufficiale'}: ${officialUrl === aifa ? aifa : directory}`;
    const pharmacistNote = [
      'Buongiorno, ho ricevuto questa offerta di un medicinale e vorrei un suo parere prima di acquistare.',
      checkedHost ? `Sito: ${checkedHost}` : '',
      checks.length ? checks.map(c => `- ${c.title}`).join('\n') : '',
      `Esito del controllo: ${reason}.`,
      'Posso acquistarlo in sicurezza o serve la ricetta del medico?'
    ].filter(Boolean).join('\n');
    const reportEmail = verdict === 'red' && !demo ? {
      to: engine.reportAddress,
      subject: restriction ? 'Segnalazione: possibile vendita online di un medicinale con ricetta' : 'Segnalazione: sito che vende medicinali e non risulta nell’elenco ufficiale',
      body: [
        'Buongiorno, segnalo un’offerta online di medicinali da verificare.',
        checkedHost ? `Indirizzo: ${checkedHost}` : '',
        `Esito del controllo: ${reason}.`,
        checks.filter(c => c.status === 'fail').map(c => c.title).join('\n'),
        sourceNote,
        'Allego il link originale e uno screenshot dell’offerta:'
      ].filter(Boolean).join('\n\n')
    } : null;
    return { site, hasOffer: Boolean(text), offerUnavailable, verdict, reason, action, checks, signals, sourceNote,
      registerDate, familyMessage, pharmacistNote, reportEmail, officialUrl };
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
