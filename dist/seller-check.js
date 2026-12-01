/* SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0 */
'use strict';

const api = window.SecondoClicSeller;
const byId = id => document.getElementById(id);
const form = byId('seller-form');
const seller = byId('seller');
const opened = byId('opened');
const badge = byId('badge');
const offerText = byId('offer-text');
const resultPanel = byId('seller-result');
let revision = 0;
const snapshots = new Map();
let demo = false;
let reply = '';

function loadSnapshot(name) {
  if (!snapshots.has(name)) {
    const loading = fetch(`./data/${name}.json`).then(response => {
      if (!response.ok) throw new Error('snapshot unavailable');
      return response.json();
    }).then(data => {
      const valid = name === 'medicines'
        ? Array.isArray(data?.names) && Array.isArray(data?.ingredients)
        : Array.isArray(data?.entries) && data.entries.length > 0;
      if (!valid) throw new Error('empty snapshot');
      return data;
    }).catch(() => {
      snapshots.delete(name);
      return null;
    });
    snapshots.set(name, loading);
  }
  return snapshots.get(name);
}

function feedback(message) {
  const box = byId('input-feedback');
  box.textContent = message;
  box.hidden = !message;
}

function modeNote(message) {
  const box = byId('mode-note');
  box.textContent = message;
  box.hidden = !message;
}

function resetResult() {
  revision++;
  resultPanel.hidden = true;
  byId('copy-feedback').hidden = true;
  byId('copy-fallback').hidden = true;
  byId('copy-fallback').value = '';
  reply = '';
  feedback('');
}

function evidenceRow(label, value, { address = false, compareWith } = {}) {
  const row = document.createElement('div');
  const term = document.createElement('dt');
  const detail = document.createElement('dd');
  term.textContent = label;
  detail.classList.toggle('evidence-address', address);
  let start = 0;
  let end = 0;
  if (compareWith && compareWith !== value) {
    const limit = Math.min(value.length, compareWith.length);
    while (start < limit && value[start] === compareWith[start]) start++;
    while (end < limit - start && value.at(-end - 1) === compareWith.at(-end - 1)) end++;
    const difference = value.slice(start, value.length - end);
    if (difference) {
      const mark = document.createElement('mark');
      mark.textContent = difference;
      detail.append(value.slice(0, start), mark, value.slice(value.length - end));
    }
  }
  if (!detail.childNodes.length) detail.textContent = value;
  row.append(term, detail);
  return row;
}

const badgeNotes = {
  matching: 'Il link del logo identifica la scheda dell’indirizzo controllato.',
  different: 'Il link del logo identifica una scheda con un altro indirizzo.',
  notProvided: 'Link del logo non fornito.',
  invalid: 'Il link del logo non è leggibile.',
  otherSource: 'Il link del logo non è un collegamento HTTPS verificabile dell’autorità.',
  noEntry: 'Il link non identifica una scheda precisa.',
  unknownEntry: 'La scheda indicata non è stata trovata nei dati disponibili.'
};

function showSiteEvidence(result) {
  const evidence = byId('seller-evidence');
  evidence.hidden = !result;
  if (!result) {
    evidence.replaceChildren();
    return;
  }
  const [firstEntry] = result.entryHosts;
  const badgeDiffers = result.badgeState === 'different' && result.entryHosts.length === 1;
  const checkedHost = result.openedHost || result.host;
  const rows = [evidenceRow('Indirizzo nel messaggio', result.host, {
    address: true, compareWith: result.destinationChanged ? result.openedHost : badgeDiffers ? firstEntry : null
  })];
  if (result.openedHost) {
    rows.push(evidenceRow('Indirizzo aperto', result.openedHost, {
      address: true, compareWith: result.destinationChanged ? result.host : badgeDiffers ? firstEntry : null
    }));
  }
  if (result.entryHosts.length) {
    rows.push(evidenceRow('Indirizzo nella scheda del logo', result.entryHosts.join(', '), {
      address: true, compareWith: badgeDiffers ? checkedHost : null
    }));
  } else if (result.badgeHost) {
    rows.push(evidenceRow('Sito a cui punta il link del logo', result.badgeHost, { address: true }));
  }
  const authority = demo ? 'Registro simulato' : 'Copia dell’elenco del Ministero';
  const registration = { listed: 'Indirizzo presente', missing: 'Indirizzo non trovato', unavailable: 'Elenco non disponibile' };
  const listing = result.destinationChanged ? registration[result.listing].replace('Indirizzo', 'Indirizzo aperto') : registration[result.listing];
  rows.push(evidenceRow(authority, listing));
  rows.push(evidenceRow('Controllo del logo', badgeNotes[result.badgeState]));
  evidence.replaceChildren(...rows);
}

function listItem(text) {
  const item = document.createElement('li');
  item.textContent = text;
  return item;
}

function showResult(result, focus) {
  resultPanel.dataset.outcome = { red: 'stop', amber: 'pending', green: 'match' }[result.verdict];
  byId('outcome-title').textContent = result.reason;
  byId('outcome-detail').textContent = result.action;
  showSiteEvidence(result.site);

  byId('offer-evidence').hidden = !result.hasOffer;
  byId('offer-checks').replaceChildren(...(
    result.checks.length ? result.checks.map(check => check.title)
      : [result.offerUnavailable ? 'Copia dei dati AIFA non disponibile.' : 'Dal testo non emerge un regime di prescrizione verificabile.']
  ).map(listItem));
  byId('signal-list').replaceChildren(...result.signals.map(listItem));
  const signals = byId('signals');
  signals.open = false;
  signals.hidden = result.signals.length === 0;
  byId('source-note').textContent = result.sourceNote;
  byId('source-note').hidden = !result.sourceNote;

  const official = byId('official-entry');
  official.href = result.officialUrl;
  official.textContent = result.officialUrl === api.aifa ? 'Apri la banca dati AIFA'
    : result.officialUrl === api.directory ? 'Apri l’elenco del Ministero' : 'Apri la scheda del Ministero';
  const report = byId('report-email');
  byId('report').hidden = !result.reportEmail;
  report.removeAttribute('href');
  if (result.reportEmail) {
    const { to, subject, body } = result.reportEmail;
    report.href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }
  reply = result.familyMessage;
  resultPanel.hidden = false;
  feedback('');
  if (focus) byId('outcome-title').focus();
}

async function check(focus = true) {
  resetResult();
  const current = revision;
  const input = { seller: seller.value, opened: opened.value, badge: badge.value, offerText: offerText.value, demo };
  const initial = api.checkOffer({ ...input, register: demo ? api.demoRegister : null });
  if (initial.error) {
    const messages = {
      empty: 'Incolla il link o il testo di un’offerta.',
      invalid: 'Incolla un indirizzo web completo.',
      missingSite: 'Aggiungi il link del sito a cui appartiene il logo.',
      multiple: 'Ci sono più siti. Incolla un solo indirizzo nel campo.',
      realDemo: 'L’esempio usa indirizzi inventati. Per verificare un sito reale, torna alla verifica.'
    };
    feedback(messages[initial.error]);
    if (initial.field) byId(initial.field).focus();
    return;
  }
  if (demo) {
    showResult(initial, focus);
    return;
  }
  feedback('Controllo i dati disponibili…');
  const [register, medicines] = await Promise.all([
    initial.site ? loadSnapshot('register') : null,
    initial.hasOffer ? loadSnapshot('medicines') : null
  ]);
  if (current !== revision) return;
  showResult(api.checkOffer({ ...input, register, medicines }), focus);
}

form.addEventListener('submit', event => { event.preventDefault(); void check(); });
form.addEventListener('input', resetResult);

for (const button of document.querySelectorAll('[data-example]')) {
  button.addEventListener('click', () => {
    demo = true;
    const example = api.samples[button.dataset.example];
    seller.value = example.seller;
    opened.value = example.opened || '';
    badge.value = example.badge;
    offerText.value = '';
    byId('offer-field').open = false;
    byId('extra-addresses').open = Boolean(badge.value || opened.value);
    byId('reset-demo').hidden = false;
    modeNote('Esempio con siti inventati e un registro simulato.');
    void check();
  });
}

byId('reset-demo').addEventListener('click', () => {
  demo = false;
  form.reset();
  byId('offer-field').open = false;
  byId('extra-addresses').open = false;
  byId('reset-demo').hidden = true;
  modeNote('');
  resetResult();
  seller.focus();
});

const replyButton = byId('copy-reply');
if (typeof navigator.share === 'function') replyButton.textContent = 'Condividi la risposta';
replyButton.addEventListener('click', async () => {
  if (!reply) return;
  const current = revision;
  if (typeof navigator.share === 'function') {
    try { await navigator.share({ text: reply }); return; }
    catch (error) { if (error.name === 'AbortError' || revision !== current) return; }
  }
  const box = byId('copy-feedback');
  try {
    await navigator.clipboard.writeText(reply);
    if (current !== revision) return;
    box.textContent = 'Risposta copiata.';
  } catch {
    if (current !== revision) return;
    const fallback = byId('copy-fallback');
    fallback.hidden = false;
    fallback.value = reply;
    fallback.focus();
    fallback.select();
    box.textContent = 'La risposta è selezionata. Copiala dal campo qui sotto.';
  }
  box.hidden = false;
});

async function restoreCapture() {
  const key = new URLSearchParams(location.hash.slice(1)).get('capture');
  if (!key || !/^capture-[0-9a-f-]{36}$/i.test(key)) return;
  const current = revision;
  history.replaceState(null, '', location.pathname);
  const storage = chrome.storage.session;
  let input;
  try {
    input = (await storage.get(key))[key];
    await storage.remove(key);
  } catch {
    if (revision === current) modeNote('Il testo selezionato non è disponibile. Puoi incollarlo qui.');
    return;
  }
  if (revision !== current) return;
  if (!input || Date.now() - input.time > 120000) {
    modeNote('Il collegamento di verifica è scaduto. Avvia un nuovo controllo dalla pagina.');
    return;
  }
  seller.value = input.site || '';
  opened.value = input.opened || '';
  badge.value = input.badge || '';
  offerText.value = input.text || '';
  byId('extra-addresses').open = Boolean(badge.value || opened.value);
  const notes = {
    badge: 'Chrome ha letto la pagina e un possibile link del logo. Se hai ricevuto un link diverso, incollalo nel primo campo.',
    link: 'Indirizzo del link selezionato. Il suo logo potrà essere controllato dalla pagina aperta.',
    image: 'Indirizzo associato all’immagine. Puoi aggiungere il testo dell’offerta.',
    selection: 'Testo selezionato. Se conosci il sito del venditore, aggiungi il link nel primo campo.',
    ambiguous: 'Chrome ha trovato più collegamenti possibili. Incolla quello del logo che vuoi verificare.',
    page: 'Chrome ha letto la pagina aperta. Puoi aggiungere il link del logo.'
  };
  modeNote(notes[input.source] || notes.page);
  if (input.source === 'selection') byId('offer-field').open = true;
  void check(false);
}

if (location.protocol === 'chrome-extension:') void restoreCapture();
if (/^https?:$/.test(location.protocol) && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
