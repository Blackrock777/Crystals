/* SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0 */
'use strict';

const api = window.SecondoClicSeller;
const byId = id => document.getElementById(id);
const form = byId('seller-form');
const seller = byId('seller');
const opened = byId('opened');
const badge = byId('badge');
const resultPanel = byId('seller-result');
let revision = 0;
let snapshot;
let demo = false;
let reply = '';

function loadSnapshot() {
  snapshot ||= fetch('./data/register.json').then(response => {
    if (!response.ok) throw new Error('snapshot unavailable');
    return response.json();
  }).then(data => {
    if (!Array.isArray(data?.entries) || !data.entries.length) throw new Error('empty snapshot');
    return data;
  }).catch(() => {
    snapshot = undefined;
    return null;
  });
  return snapshot;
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

function outcomeFor(result) {
  if (result.destinationChanged) {
    return ['pending', 'Si è aperto un altro sito', 'Fermati e confronta l’indirizzo aperto con la voce aggiornata del Ministero.'];
  }
  if (result.badgeState === 'different') {
    return ['pending', 'Il logo rimanda alla scheda di un altro sito', 'Confronta i due indirizzi e consulta la voce aggiornata prima di acquistare.'];
  }
  if (result.badgeState === 'matching') {
    return ['match', 'L’indirizzo coincide con la scheda', 'Per un acquisto reale, controlla la voce aggiornata del Ministero.'];
  }
  if (result.listing === 'listed') {
    return ['pending', 'L’indirizzo compare nella copia dell’elenco', 'Per completare il controllo, confronta il sito con la scheda a cui rimanda il suo logo.'];
  }
  if (result.listing === 'unavailable') {
    return ['pending', 'Copia dell’elenco non disponibile', 'Cerca l’indirizzo nell’elenco ufficiale o chiedi al farmacista.'];
  }
  return ['pending', 'L’indirizzo non compare nella copia dell’elenco', 'Lo stato rimane da verificare. Cerca l’indirizzo esatto nell’elenco aggiornato.'];
}

function showResult(result, focus) {
  const [outcome, title, action] = outcomeFor(result);
  resultPanel.dataset.outcome = outcome;
  byId('outcome-title').textContent = title;
  byId('outcome-detail').textContent = action;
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
  byId('seller-evidence').replaceChildren(...rows);
  const source = demo ? 'Esempio inventato. Il registro simulato riguarda solo questo esercizio.'
    : result.date ? `Fonte dei dati: Ministero della Salute, copia del ${result.date.split('-').reverse().join('/')}.`
      : 'L’elenco aggiornato è consultabile sul sito del Ministero.';
  byId('source-note').textContent = source;
  const official = byId('official-entry');
  official.href = result.officialUrl;
  official.textContent = result.officialUrl === api.directory ? 'Apri l’elenco del Ministero' : 'Apri la scheda del Ministero';
  const plainAddress = host => host.replaceAll('.', '[.]');
  const openedAddress = result.destinationChanged ? ` L’indirizzo che si è aperto è ${plainAddress(result.openedHost)}.` : '';
  const linkedAddress = badgeDiffers ? ` La scheda del logo riporta ${plainAddress(firstEntry)}.` : '';
  const spokenHost = plainAddress(result.host);
  reply = `${demo ? 'Esempio di prova. ' : ''}Ho controllato ${spokenHost}. ${title}.${openedAddress}${linkedAddress} ${source} ${action}\n\nElenco ufficiale: ${api.directory}`;
  resultPanel.hidden = false;
  feedback('');
  if (focus) byId('outcome-title').focus();
}

async function check(focus = true) {
  resetResult();
  const current = revision;
  const input = { seller: seller.value, opened: opened.value, badge: badge.value, demo };
  const initial = api.checkSeller({ ...input, register: demo ? api.demoRegister : null });
  if (initial.error) {
    const messages = {
      invalid: 'Incolla un indirizzo web completo.',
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
  feedback('Cerco l’indirizzo nella copia dell’elenco…');
  const register = await loadSnapshot();
  if (current !== revision) return;
  showResult(api.checkSeller({ ...input, register }), focus);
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
    byId('extra-addresses').open = Boolean(badge.value || opened.value);
    byId('reset-demo').hidden = false;
    modeNote('Esempio con siti inventati e un registro simulato.');
    void check();
  });
}

byId('reset-demo').addEventListener('click', () => {
  demo = false;
  form.reset();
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

if (location.protocol === 'chrome-extension:') {
  const captured = new URLSearchParams(location.hash.slice(1));
  if (captured.has('site')) {
    seller.value = captured.get('site');
    opened.value = captured.get('opened') || '';
    badge.value = captured.get('badge') || '';
    byId('extra-addresses').open = Boolean(badge.value || opened.value);
    const notes = {
      badge: 'Chrome ha letto l’indirizzo aperto e un possibile link del logo. Se hai ricevuto un link diverso, incollalo nel primo campo.',
      link: 'Indirizzo del link selezionato. Il suo logo potrà essere controllato dalla pagina aperta.',
      ambiguous: 'Chrome ha trovato più collegamenti possibili. Incolla quello del logo che vuoi verificare.',
      page: 'Chrome ha letto l’indirizzo aperto. Puoi aggiungere il link del logo o il link che ti hanno mandato.'
    };
    modeNote(notes[captured.get('source')] || notes.page);
    history.replaceState(null, '', location.pathname);
    void check(false);
  }
}

if (/^https?:$/.test(location.protocol) && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
