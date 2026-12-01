// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
'use strict';

const OFFICIAL_DIRECTORY = 'https://www.salute.gov.it/new/it/banche-dati/elenco-delle-farmacie-e-degli-esercizi-commerciali-autorizzati-al-commercio-line-di/';
const cases = {
  copy: {
    host: 'farmacia-porto.example', entry: 'farmacia-porta.example', available: true,
    message: '«Mi hanno girato questa offerta per una nuova terapia. Dice “senza ricetta, solo oggi”. Prima di pagare, puoi controllare il sito?»',
    education: '“Solo oggi” mette fretta. Se un medicinale richiede una prescrizione, la normativa italiana ne vieta la vendita online al pubblico.'
  },
  match: {
    host: 'farmacia-porta.example', entry: 'farmacia-porta.example', available: true,
    message: '«Ho trovato questo sito. Prima di fare qualsiasi acquisto, mi aiuti a capire se l’indirizzo è nell’elenco?»',
    education: 'Una voce corrispondente riguarda l’indirizzo di vendita. Per dubbi su un medicinale o sulle regole di fornitura, chiedi al farmacista.'
  },
  missing: {
    host: 'farmacia-luna.example', entry: null, available: true,
    message: '«Questo sito dice di essere in regola. Nell’elenco non trovo la voce. Come posso controllare?»',
    education: 'La dichiarazione del venditore è un punto di partenza. Cerca lo stesso indirizzo nella voce dell’autorità.'
  },
  offline: {
    host: 'farmacia-nebbia.example', entry: null, available: false,
    message: '«Il venditore dice che il sito è autorizzato, ma l’elenco non si apre. Che cosa faccio?»',
    education: 'Se l’elenco non è disponibile, rimanda la decisione oppure chiedi aiuto a un farmacista.'
  }
};

function compareRegistry({ host, entry, available }) {
  if (!available) return 'offline';
  if (!entry) return 'missing';
  return host === entry ? 'match' : 'different';
}

const outcomes = {
  match: {
    title: 'Indirizzo presente nel registro simulato',
    detail: 'La voce di prova riporta lo stesso indirizzo. Hai verificato il canale nell’esercizio. Per un acquisto reale, controlla l’elenco aggiornato.',
    action: '«Gli indirizzi coincidono nell’esempio. Per il sito reale apriamo l’elenco del Ministero e controlliamo la voce aggiornata.»'
  },
  different: {
    title: 'La voce riporta un altro indirizzo',
    detail: 'La voce di prova riguarda un indirizzo diverso. Il sito del messaggio rimane da verificare.',
    action: '«Aspetta prima di pagare. La voce riporta un indirizzo diverso. Verifichiamolo con il farmacista.»'
  },
  missing: {
    title: 'Indirizzo non trovato nel registro simulato',
    detail: 'Il registro di prova non contiene una voce per l’indirizzo. L’esercizio non stabilisce lo stato del venditore.',
    action: '«Aspetta prima di pagare. Non ho trovato la voce. Controlliamo l’elenco aggiornato o chiediamo al farmacista.»'
  },
  offline: {
    title: 'Registro simulato non disponibile',
    detail: 'Senza accesso alla voce di prova, lo stato dell’indirizzo rimane da verificare.',
    action: '«L’elenco non si apre. Aspettiamo di poter controllare o chiediamo al farmacista.»'
  }
};

const byId = id => document.getElementById(id);
const caseButtons = [...document.querySelectorAll('[data-case]')];
const examplesByHost = new Map(Object.values(cases).map(example => [example.host, example]));
let revision = 0;
let noteText = '';
let currentAudio = null;

function addressFromMessage(text) {
  const candidates = text.match(/(?:https?:\/\/|www\.)[^\s<>"«»]+|[\p{L}\d][\p{L}\d.-]*\.[\p{L}]{2,}(?:[/?#:@][^\s<>"«»]*)?/giu) || [];
  const hosts = new Set();
  for (const candidate of candidates) {
    const token = candidate.replace(/[.,;:!?…)\]}]+$/u, '');
    let url;
    try { url = new URL(/^https?:/i.test(token) ? token : 'https://' + token); }
    catch { return { error: 'Controlla che il messaggio contenga un indirizzo completo.' }; }
    if (url.username || url.password || url.port ||
        !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+example$/.test(url.hostname)) {
      return { error: 'Questa esercitazione usa solo indirizzi .example. Per un sito reale, consulta l’elenco del Ministero.', real: true };
    }
    hosts.add(url.hostname);
  }
  if (hosts.size !== 1) {
    return { error: hosts.size ? 'C’è più di un indirizzo. Lascia solo quello che vuoi confrontare.' : 'Incolla un indirizzo inventato che termina in .example.' };
  }
  return { host: [...hosts][0] };
}

function stopAudio() {
  if (currentAudio) currentAudio.pause();
  currentAudio = null;
  byId('listen-result').setAttribute('aria-pressed', 'false');
  byId('listen-result').textContent = 'Ascolta l’esito';
}

function setInputError(error, real = false) {
  const feedback = byId('input-error');
  feedback.textContent = error || '';
  if (real) {
    const link = document.createElement('a');
    link.href = OFFICIAL_DIRECTORY;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = ' Apri l’elenco ufficiale ↗';
    feedback.append(link);
  }
  feedback.hidden = !error;
}

function updateInput(key = '') {
  revision++;
  stopAudio();
  for (const button of caseButtons) button.setAttribute('aria-pressed', String(button.dataset.case === key));
  const { host } = addressFromMessage(byId('message-text').value);
  byId('message-host').textContent = host || '';
  byId('message-host').hidden = !host;
  byId('message-host-label').hidden = !host;
  byId('seller-text').textContent = host ? `«Il nostro sito ${host} è autorizzato.»` : '';
  byId('seller').hidden = !host;
  setInputError('');
  for (const id of ['seller', 'note', 'education', 'research']) byId(id).open = false;
  byId('finding').hidden = true;
  byId('next').hidden = true;
  byId('show-register').hidden = false;
  byId('audio-feedback').hidden = true;
  byId('family-feedback').hidden = true;
  byId('note-text').value = '';
  byId('copy-feedback').textContent = '';
}

function loadCase(key) {
  const example = cases[key];
  byId('message-text').value = example.message + '\n' + example.host;
  updateInput(key);
}

function comparisonRow(label, value, other = '') {
  const row = document.createElement('div');
  const title = document.createElement('dt');
  const detail = document.createElement('dd');
  title.textContent = label;
  // Emphasize just the differing portions. Keep the full address readable as text.
  if (other && value !== other) {
    let start = 0;
    let end = 0;
    while (start < value.length && value[start] === other[start]) start++;
    while (end < Math.min(value.length, other.length) - start && value.at(-end - 1) === other.at(-end - 1)) end++;
    const mark = document.createElement('mark');
    mark.textContent = value.slice(start, value.length - end);
    detail.append(value.slice(0, start), mark, value.slice(value.length - end));
  } else {
    detail.textContent = value;
  }
  row.append(title, detail);
  return row;
}

function showFinding() {
  const { host, error, real } = addressFromMessage(byId('message-text').value);
  if (error) {
    setInputError(error, real);
    return;
  }
  const example = examplesByHost.get(host) || {
    host, entry: null, available: true,
    education: 'Cerca l’indirizzo esatto nella voce pubblicata dall’autorità.'
  };
  const { entry, available, education } = example;
  const status = compareRegistry(example);
  const outcome = outcomes[status];
  const record = entry || (available ? 'Voce non trovata' : 'Voce non consultabile');
  byId('comparison').replaceChildren(
    comparisonRow('Indirizzo nel messaggio', host, entry || ''),
    comparisonRow('Voce del registro simulato', record, entry ? host : '')
  );
  byId('result-title').textContent = outcome.title;
  byId('result-detail').textContent = outcome.detail;
  byId('family-action').textContent = outcome.action;
  byId('education-text').textContent = education;
  byId('finding').dataset.status = status;
  byId('finding').hidden = false;
  byId('next').hidden = false;
  byId('result-title').focus();
  byId('show-register').hidden = true;
  noteText = [
    'Secondo Clic · Nota di esercitazione (dati inventati)',
    `Indirizzo nel messaggio: ${host}`,
    `Registro simulato: ${record}`,
    `Esito: ${outcome.title}.`,
    'Vorrei capire come verificare il canale di vendita. Possiamo controllare l’indirizzo nell’elenco ufficiale?',
    'Per un dubbio su una nuova terapia, quali documenti pubblici possiamo leggere insieme?',
    `Elenco del Ministero della Salute: ${OFFICIAL_DIRECTORY}`
  ].join('\n\n');
  byId('note-text').value = noteText;
}

for (const button of caseButtons) button.addEventListener('click', () => loadCase(button.dataset.case));
byId('message-text').addEventListener('input', () => updateInput());
byId('show-register').addEventListener('click', showFinding);

byId('listen-result').addEventListener('click', async () => {
  if (currentAudio) {
    stopAudio();
    return;
  }
  const status = byId('finding').dataset.status;
  if (!Object.hasOwn(outcomes, status)) return;
  const audio = new Audio('./audio/' + status + '.m4a');
  const button = byId('listen-result');
  const feedback = byId('audio-feedback');
  currentAudio = audio;
  feedback.hidden = true;
  audio.addEventListener('ended', () => { if (currentAudio === audio) stopAudio(); }, { once: true });
  button.textContent = 'Ferma la lettura';
  button.setAttribute('aria-pressed', 'true');
  try {
    await audio.play();
  } catch {
    if (currentAudio !== audio) return;
    stopAudio();
    feedback.textContent = 'La lettura audio non è disponibile. L’esito rimane visibile.';
    feedback.hidden = false;
  }
});

byId('copy-family').addEventListener('click', async () => {
  const writtenAt = revision;
  const reply = byId('family-action');
  const feedback = byId('family-feedback');
  try {
    await navigator.clipboard.writeText(reply.textContent.replace(/^«|»$/g, ''));
    if (writtenAt !== revision) return;
    feedback.textContent = 'Risposta copiata.';
  } catch {
    if (writtenAt !== revision) return;
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(reply);
    selection?.removeAllRanges();
    selection?.addRange(range);
    feedback.textContent = 'Risposta selezionata. Usa il comando Copia del dispositivo.';
  }
  feedback.hidden = false;
});

byId('reset-note').addEventListener('click', () => {
  byId('note-text').value = noteText;
  byId('copy-feedback').textContent = 'Esempio ripristinato.';
  byId('note-text').focus();
});
byId('copy-note').addEventListener('click', async () => {
  const writtenAt = revision;
  const textarea = byId('note-text');
  const feedback = byId('copy-feedback');
  textarea.focus();
  textarea.select();
  feedback.textContent = 'Testo selezionato. Usa il comando Copia del dispositivo.';
  try {
    await navigator.clipboard.writeText(textarea.value);
    if (writtenAt === revision) feedback.textContent = 'Nota copiata.';
  } catch {
    // The selected text remains available when clipboard permission is denied.
  }
});
loadCase('copy');
