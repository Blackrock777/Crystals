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
    if (url.protocol !== 'https:' || !isAuthority) return { state: 'otherSource', host: url.hostname };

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
      officialUrl: !demo && listed?.code ? engine.entryUrl(listed.code) : engine.SOURCES.directory.url
    };
  }

  // Match the register importer's convention for a leading www.
  const comparableHost = host => host.replace(/^www\./, '');
  const signalKeys = ['noRx', 'onlineRx', 'researchUse', 'compounded', 'discreet', 'payment', 'urgency', 'miracle'];
  const purchaseHistory = /\b(?:ho (?:pagato|comprato|acquistato|ritirato)|i (?:paid|bought|picked up))\b/i;
  const directory = engine.SOURCES.directory.url;
  const aifa = engine.SOURCES.aifa.url;

  function offerVerdict(site, restriction, offerUnavailable) {
    if (restriction) return ['red', 'L’offerta riguarda un medicinale con ricetta', 'Chiedi al farmacista o al medico prima di acquistare.'];
    if (site?.destinationChanged) return ['amber', 'Si è aperto un altro sito', 'Fermati e confronta l’indirizzo aperto con la voce aggiornata del Ministero.'];
    if (site?.badgeState === 'different') return ['red', 'Il logo rimanda alla scheda di un altro sito', 'Confronta i due indirizzi e consulta la voce aggiornata prima di acquistare.'];
    if (site?.badgeState === 'matching' && !offerUnavailable) return ['green', 'L’indirizzo coincide con la scheda', 'Per un acquisto reale, controlla la voce aggiornata del Ministero.'];
    if (site?.badgeState === 'matching') return ['amber', 'L’indirizzo coincide. Offerta da verificare', 'I dati AIFA non sono disponibili. Chiedi al farmacista di controllare il medicinale.'];
    if (site?.listing === 'listed') return ['amber', 'L’indirizzo compare nella copia dell’elenco', 'Per completare il controllo, confronta il sito con la scheda a cui rimanda il suo logo.'];
    if (site?.listing === 'unavailable') return ['amber', 'Copia dell’elenco non disponibile', 'Cerca l’indirizzo nell’elenco ufficiale o chiedi al farmacista.'];
    if (site) return ['amber', 'L’indirizzo non compare nella copia dell’elenco', 'Lo stato rimane da verificare. Cerca l’indirizzo esatto nell’elenco aggiornato.'];
    return ['amber', 'Offerta da verificare', 'Chiedi al farmacista di verificare il medicinale. Per controllare anche il venditore, aggiungi il link ricevuto.'];
  }

  function checkOffer({ seller = '', opened = '', badge = '', offerText = '', register, medicines, demo = false }) {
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
    const medicineChecks = (offer?.checks || []).filter(check => check.id === 'prescription' && check.status !== 'unknown').slice(0, 3);
    const restriction = !purchaseHistory.test(text) && medicineChecks.find(check => check.status === 'fail');
    const offerUnavailable = Boolean(text && !medicines);
    const [verdict, reason, action] = offerVerdict(site, restriction, offerUnavailable);
    const signals = signalKeys.flatMap(key => offer?.facts.phrases[key] ? [offer.facts.phrases[key]] : []);
    const checkedHost = site?.openedHost || site?.host;
    if (site?.listing === 'missing') {
      const similar = engine.lookalike(checkedHost, register);
      if (similar?.entry) signals.push(`L’indirizzo somiglia a ${similar.entry.domain}.`);
    }
    const checks = medicineChecks.map(check => ({
      status: check.status === 'fail' && !restriction ? 'info' : check.status,
      title: check.title.it
    }));
    const formatDate = date => date.split('-').reverse().join('/');
    const sourceNote = demo ? 'Esempio inventato. Il registro simulato riguarda solo questo esercizio.' : [
      site?.date ? `Fonte dei dati: Ministero della Salute, copia del ${formatDate(site.date)}.` : '',
      text && medicines?.built ? `Banca dati AIFA, copia del ${formatDate(medicines.built)}.` : ''
    ].filter(Boolean).join(' ');
    const addressText = host => host.replaceAll('.', '[.]');
    const openedNote = site?.destinationChanged ? `L’indirizzo che si è aperto è ${addressText(site.openedHost)}.` : '';
    const linkedNote = site?.badgeState === 'different' && site.entryHosts.length
      ? `La scheda del logo riporta ${site.entryHosts.map(addressText).join(', ')}.` : '';
    const officialUrl = restriction || !site ? aifa : site.officialUrl;
    const familyMessage = [
      demo ? 'Esempio di prova.' : '',
      site ? `Ho controllato ${addressText(site.host)}.` : '',
      `${reason}.`, restriction ? `${restriction.title.it}.` : '', openedNote, linkedNote, sourceNote, action
    ].filter(Boolean).join(' ') + `\n\n${officialUrl === aifa ? 'Banca dati AIFA' : 'Elenco ufficiale'}: ${officialUrl === aifa ? aifa : directory}`;
    const reportEmail = restriction && !demo ? {
      to: engine.reportAddress,
      subject: 'Segnalazione di una possibile offerta di medicinali con ricetta',
      body: [
        'Chiedo una verifica su una possibile offerta di un medicinale con obbligo di ricetta.',
        checkedHost ? `Indirizzo da verificare: ${checkedHost}` : '',
        restriction.title.it,
        'Aggiungo qui il link originale e le informazioni utili alla verifica:'
      ].filter(Boolean).join('\n\n')
    } : null;
    return { site, hasOffer: Boolean(text), offerUnavailable, verdict, reason, action, checks, signals, sourceNote, familyMessage, reportEmail, officialUrl };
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
