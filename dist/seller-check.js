/* SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0 */
'use strict';

const api = window.SecondoClicSeller;
const i18n = window.ClicI18n;
const t = (key, vars) => i18n.t(key, vars);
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
let capture = false;
let reply = '';
let captureNote = null;
let siteFromText = false;

// The note above the form after a right-click, in the current language.
function showCaptureNote() {
  if (!captureNote) return;
  const source = ['badge', 'link', 'adCard', 'image', 'selection', 'ambiguous', 'page', 'hiddenAddress'].includes(captureNote.source) ? captureNote.source : 'page';
  modeNote(t('capture.' + source) + (captureNote.pageHost ? ' ' + t('capture.pageHost', { host: captureNote.pageHost }) : ''));
}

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
  byId('pharmacist').hidden = true;
  byId('ask-pharmacist').setAttribute('aria-expanded', 'false');
  reply = '';
  feedback('');
}

function evidenceRow(label, value, { address = false, compareWith } = {}) {
  const row = document.createElement('div');
  const term = document.createElement('dt');
  const detail = document.createElement('dd');
  term.textContent = label;
  detail.classList.toggle('address', address);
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

const badgeNote = state => t('badge.' + state);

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
  const rows = [evidenceRow(t(siteFromText ? 'row.fromText' : capture ? 'row.checkedSite' : 'row.received'), result.host, {
    address: true, compareWith: result.destinationChanged ? result.openedHost : badgeDiffers ? firstEntry : null
  })];
  if (result.openedHost && result.destinationChanged) {
    rows.push(evidenceRow(t('row.opened'), result.openedHost, {
      address: true, compareWith: result.destinationChanged ? result.host : badgeDiffers ? firstEntry : null
    }));
  }
  if (result.entryHosts.length) {
    rows.push(evidenceRow(t('row.badgeEntry'), result.entryHosts.join(', '), {
      address: true, compareWith: badgeDiffers ? checkedHost : null
    }));
  } else if (result.badgeHost) {
    rows.push(evidenceRow(t('row.badgeHost'), result.badgeHost, { address: true }));
  }
  if (result.similar && !result.entryHosts.includes(result.similar.domain)) rows.push(evidenceRow(t('row.similar'), result.similar.domain, {
    address: true, compareWith: checkedHost
  }));
  if (result.via) rows.splice(1, 0, evidenceRow(t('row.via'), result.via, { address: true }));
  if (result.platform) {
    // A search engine, social network, chat or shortener is not a seller: no register rows.
    rows.push(evidenceRow(t('row.platform'), t('platform.' + result.platform)));
    evidence.replaceChildren(...rows);
    return;
  }
  const authority = t(demo ? 'row.demoRegister' : 'row.register');
  const opened = result.destinationChanged && result.listing !== 'unavailable';
  const listing = t(opened ? (result.listing === 'listed' ? 'listing.openedListed' : 'listing.openedMissing') : 'listing.' + result.listing);
  rows.push(evidenceRow(authority, listing));
  // The logo row only when there was a logo to look at.
  if (result.badgeState !== 'notProvided') rows.push(evidenceRow(t('row.logo'), badgeNote(result.badgeState)));
  evidence.replaceChildren(...rows);
}

function listItem(text) {
  const item = document.createElement('li');
  item.textContent = text;
  return item;
}


function checkItem(check) {
  const item = listItem(check.title);
  item.dataset.status = check.status;
  return item;
}

function showResult(result, focus) {
  resultPanel.dataset.verdict = result.verdict;
  byId('verdict-label').textContent = t('verdict.' + result.verdict);
  byId('outcome-title').textContent = result.reason;
  byId('outcome-detail').textContent = result.action;
  siteFromText = Boolean(result.siteFromText);
  showSiteEvidence(result.site);

  const checks = result.checks.length ? result.checks
    : result.hasOffer ? [{ status: 'info', title: t(result.offerUnavailable ? 'check.aifaUnavailable' : 'check.noMedicine') }] : [];
  byId('offer-checks').replaceChildren(...checks.map(checkItem));
  byId('offer-checks').hidden = checks.length === 0;
  byId('signal-list').replaceChildren(...result.signals.map(listItem));
  const signals = byId('signals');
  signals.open = false;
  signals.hidden = result.signals.length === 0;
  byId('source-note').textContent = result.sourceNote;
  byId('source-note').hidden = !result.sourceNote;

  const official = byId('official-entry');
  official.href = result.officialUrl;
  official.textContent = t(result.officialUrl === api.aifa ? 'link.aifa' : result.officialUrl === api.directory ? 'link.directory' : 'link.entry');
  const report = byId('report-email');
  report.hidden = !result.reportEmail;
  report.removeAttribute('href');
  if (result.reportEmail) {
    const { to, subject, body } = result.reportEmail;
    report.href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }
  byId('pharmacist-note').value = result.pharmacistNote || '';
  reply = result.familyMessage;
  resultPanel.hidden = false;
  document.body.classList.add('has-result');
  feedback('');
  if (focus) {
    byId('outcome-title').focus();
    resultPanel.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}

async function check(focus = true) {
  resetResult();
  const current = revision;
  const input = { seller: seller.value, opened: opened.value, badge: badge.value, offerText: offerText.value, demo, capture, lang: i18n.lang };
  const initial = api.checkOffer({ ...input, register: demo ? api.demoRegister : null });
  if (initial.error) {
    feedback(t('error.' + initial.error));
    if (initial.field) byId(initial.field).focus();
    return;
  }
  if (demo) {
    showResult(initial, focus);
    return;
  }
  feedback(t('form.checking'));
  const [register, medicines] = await Promise.all([
    initial.site ? loadSnapshot('register') : null,
    initial.hasOffer ? loadSnapshot('medicines') : null
  ]);
  if (current !== revision) return;
  showResult(api.checkOffer({ ...input, register, medicines }), focus);
}

form.addEventListener('submit', event => { event.preventDefault(); void check(); });
form.addEventListener('input', () => { capture = false; resetResult(); });

for (const button of document.querySelectorAll('[data-example]')) {
  button.addEventListener('click', () => {
    demo = true;
    capture = false;
    document.body.classList.remove('captured');
    const example = api.samples[button.dataset.example];
    seller.value = example.seller;
    opened.value = example.opened || '';
    badge.value = example.badge;
    offerText.value = '';
    byId('offer-field').open = false;
    byId('extra-addresses').open = Boolean(badge.value || opened.value);
    byId('reset-demo').hidden = false;
    modeNote(t('examples.note'));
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

async function copyText(text, current) {
  const box = byId('copy-feedback');
  try {
    await navigator.clipboard.writeText(text);
    if (current !== revision) return false;
    box.textContent = t('copy.done');
  } catch {
    if (current !== revision) return false;
    const fallback = byId('copy-fallback');
    fallback.hidden = false;
    fallback.value = text;
    fallback.focus();
    fallback.select();
    box.textContent = t('copy.selected');
  }
  box.hidden = false;
  return true;
}

byId('ask-pharmacist').addEventListener('click', event => {
  const panel = byId('pharmacist');
  panel.hidden = !panel.hidden;
  event.currentTarget.setAttribute('aria-expanded', String(!panel.hidden));
  if (!panel.hidden) byId('pharmacist-note').focus();
});
byId('copy-pharmacist').addEventListener('click', () => void copyText(byId('pharmacist-note').value, revision));

const textSize = byId('text-size');
const setLarge = on => {
  document.documentElement.classList.toggle('large', on);
  textSize.setAttribute('aria-pressed', String(on));
};
try { setLarge(localStorage.getItem('clic-large-text') === '1'); } catch { /* storage blocked */ }
textSize.addEventListener('click', () => {
  const on = !document.documentElement.classList.contains('large');
  setLarge(on);
  try { localStorage.setItem('clic-large-text', on ? '1' : '0'); } catch { /* storage blocked */ }
});

const replyButton = byId('copy-reply');
replyButton.addEventListener('click', async () => {
  if (!reply) return;
  const current = revision;
  // Phones get the share sheet (WhatsApp, Messaggi); a computer gets the clipboard,
  // which is what pasting into WhatsApp Web or an email needs.
  const touch = window.matchMedia?.('(pointer: coarse)').matches;
  if (touch && typeof navigator.share === 'function') {
    try { await navigator.share({ text: reply }); return; }
    catch (error) { if (error.name === 'AbortError' || revision !== current) return; }
  }
  await copyText(reply, current);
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
    if (revision === current) modeNote(t('capture.unavailable'));
    return;
  }
  if (revision !== current) return;
  if (!input || Date.now() - input.time > 120000) {
    modeNote(t('capture.expired'));
    return;
  }
  seller.value = input.site || '';
  opened.value = input.opened || '';
  badge.value = input.badge || '';
  offerText.value = input.text || '';
  capture = Boolean(input.capture);
  document.body.classList.add('captured');
  byId('extra-addresses').open = false;
  captureNote = input;
  showCaptureNote();
  if (input.source === 'selection') byId('offer-field').open = true;
  void check(false);
}

// Shared from another app (Android share sheet) or opened with ?text= / ?url=.
function restoreShared() {
  const params = new URLSearchParams(location.search);
  const shared = [params.get('url'), params.get('text'), params.get('title')].filter(Boolean).join('\n').trim();
  if (!shared) return;
  history.replaceState(null, '', location.pathname);
  seller.value = shared.slice(0, 2400);
  void check(false);
}

if (location.protocol === 'chrome-extension:') void restoreCapture();
else restoreShared();
if (/^https?:$/.test(location.protocol) && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Language switch: translate the page, then redo the shown result in the new language.
i18n.apply();
const langSwitch = byId('lang-switch');
const showLangSwitch = () => { langSwitch.lang = i18n.lang === 'it' ? 'en' : 'it'; };
showLangSwitch();
langSwitch.addEventListener('click', () => i18n.setLang(i18n.lang === 'it' ? 'en' : 'it'));
window.addEventListener('clic-lang', () => {
  showLangSwitch();
  if (demo) modeNote(t('examples.note'));
  else showCaptureNote();
  if (!resultPanel.hidden) void check(false);
});

// The Examples tile opens the examples card.
byId('tile-examples').addEventListener('click', event => {
  event.preventDefault();
  const examples = byId('examples');
  examples.open = true;
  examples.scrollIntoView({ block: 'center', behavior: 'smooth' });
  examples.querySelector('summary').focus();
});
