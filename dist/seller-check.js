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
// Medicine names the screenshot reader listed; they join the text check.
let shotProducts = [];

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
      const valid = name === 'medicines' ? Array.isArray(data?.names) && Array.isArray(data?.ingredients)
        : name === 'aic' ? Boolean(data?.products && typeof data.products === 'object')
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
  byId('danger').textContent = result.danger || '';
  byId('danger').hidden = !result.danger;
  byId('listen').hidden = !('speechSynthesis' in window) || result.verdict === 'info';
  stopSpeaking();
  siteFromText = Boolean(result.siteFromText);
  showSiteEvidence(result.site);

  const checks = result.checks.length ? result.checks
    : result.hasOffer ? [{ status: 'info', title: t(result.offerUnavailable ? 'check.aifaUnavailable' : 'check.noMedicine') }] : [];
  byId('offer-checks').replaceChildren(...checks.map(checkItem));
  byId('offer-checks').hidden = checks.length === 0;
  byId('signal-list').replaceChildren(...result.signals.map(listItem));
  const signals = byId('signals');
  signals.open = result.signals.length > 0;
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

async function check(focus = true) {
  resetResult();
  const current = revision;
  const input = { seller: seller.value, opened: opened.value, badge: badge.value, offerText: offerText.value, products: shotProducts, demo, capture, lang: i18n.lang };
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
  // The per-pack AIC index (2 MB) loads only when the text carries a 9-digit pack code.
  const hasAic = /(?<![\d.,])0\d{8}(?![\d.,])|A\.?\s?I\.?\s?C/i.test(input.seller + ' ' + input.offerText);
  const [register, medicines, aic] = await Promise.all([
    initial.site ? loadSnapshot('register') : null,
    initial.hasOffer ? loadSnapshot('medicines') : null,
    initial.hasOffer && hasAic ? loadSnapshot('aic') : null
  ]);
  if (current !== revision) return;
  showResult(api.checkOffer({ ...input, register, medicines, aic }), focus);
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
  shotProducts = [];
  byId('shot-status').hidden = true;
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

// ---- Read aloud ----------------------------------------------------------------
function stopSpeaking() {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  byId('listen').setAttribute('aria-pressed', 'false');
}
byId('listen').addEventListener('click', () => {
  if (speechSynthesis.speaking) { stopSpeaking(); return; }
  const text = [byId('verdict-label').textContent, byId('outcome-title').textContent, byId('outcome-detail').textContent, byId('danger').textContent]
    .filter(Boolean).join('. ');
  const u = new SpeechSynthesisUtterance(text);
  u.lang = i18n.lang === 'it' ? 'it-IT' : 'en-GB';
  const voices = speechSynthesis.getVoices();
  u.voice = voices.find(v => v.lang === u.lang) || voices.find(v => v.lang.startsWith(u.lang.slice(0, 2))) || null;
  u.rate = 0.95;
  u.onend = () => byId('listen').setAttribute('aria-pressed', 'false');
  byId('listen').setAttribute('aria-pressed', 'true');
  speechSynthesis.speak(u);
});

// ---- Screenshot of an ad ---------------------------------------------------------
// The image is read into facts (text, addresses, medicine names, phrases). Reading never
// decides: the facts go through the same official checks as a pasted message.
// 1. /api/extract: a vision model (Claude) instructed to transcribe, never to judge;
// 2. /api/ocr: text recognition on the server; 3. text recognition on this device.
const shotStatus = message => {
  const box = byId('shot-status');
  box.textContent = message;
  box.hidden = !message;
};

async function imageToJpeg(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { canvas, data: canvas.toDataURL('image/jpeg', 0.88).split(',')[1] };
}

async function postJson(path, body, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const response = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal });
    if (!response.ok) throw new Error('status ' + response.status);
    return await response.json();
  } finally { clearTimeout(timer); }
}

function loadScript(src) {
  return new Promise((ok, fail) => { const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = fail; document.head.append(el); });
}
let ocrLoad = null;
async function readOnDevice(canvas) {
  ocrLoad ??= Promise.all([loadScript('./ocr/reader.js'), loadScript('./ocr/offline.js')]).catch(error => { ocrLoad = null; throw error; });
  await ocrLoad;
  const blobUrl = URL.createObjectURL(new Blob([globalThis.offlineOcr.worker], { type: 'text/javascript' }));
  const model = Uint8Array.from(atob(globalThis.offlineOcr.model), c => c.charCodeAt(0));
  let worker;
  try {
    worker = await globalThis.Tesseract.createWorker([{ code: 'eng', data: model }], 1, { workerPath: blobUrl, workerBlobURL: false, cacheMethod: 'none', errorHandler: () => {} });
    await worker.setParameters({ tessedit_pageseg_mode: '11' });
    const result = await worker.recognize(canvas);
    return result.data.text || '';
  } finally {
    if (worker) await worker.terminate();
    URL.revokeObjectURL(blobUrl);
  }
}

async function readScreenshot(file) {
  const { canvas, data } = await imageToJpeg(file);
  const body = { image: data, mediaType: 'image/jpeg' };
  if (/^https?:$/.test(location.protocol)) {
    try {
      const { facts, provider, model } = await postJson('./api/extract', body, 130000);
      if (facts) return { facts, by: 'ai', provider, model };
    } catch { /* no AI reader on this server: try text recognition */ }
    try {
      const { facts } = await postJson('./api/ocr', body, 60000);
      if (facts?.transcript) return { facts, by: 'ocr' };
    } catch { /* no server: read on this device */ }
  }
  return { facts: { transcript: await readOnDevice(canvas) }, by: 'ocr' };
}

// Puts what was read into the form, so the person sees it and can correct it.
function applyFacts(facts) {
  const sites = (facts.domains || []).filter(d => typeof d === 'string' && d.includes('.'));
  const transcript = String(facts.transcript || '').trim();
  shotProducts = Array.isArray(facts.products) ? facts.products.filter(p => typeof p === 'string').slice(0, 10) : [];
  seller.value = sites.length === 1 ? sites[0] : '';
  opened.value = '';
  badge.value = '';
  offerText.value = transcript.slice(0, 12000);
  byId('offer-field').open = Boolean(transcript);
  return Boolean(transcript || sites.length || shotProducts.length);
}

byId('shot-input').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  demo = false;
  capture = false;
  document.body.classList.remove('captured');
  modeNote('');
  resetResult();
  shotStatus(t('shot.reading'));
  try {
    const { facts, by, provider, model } = await readScreenshot(file);
    if (facts.relevant === false || !applyFacts(facts)) { shotStatus(t('shot.nothing')); return; }
    const name = provider === 'claude' ? 'Claude' : String(model || 'AI').split(/[:/]/).slice(-2).join(' ');
    shotStatus(by === 'ai' ? t('shot.readAi', { model: name }) + ' ' + t(provider === 'local' ? 'shot.privacyLocal' : 'shot.privacy') : t('shot.readOcr'));
    await check(true);
  } catch {
    shotStatus(t('shot.error'));
  }
});
// Inside the extension there is no server to read images with.
if (location.protocol === 'chrome-extension:') byId('shot-row').hidden = true;

// ---- The LED pharmacy sign -------------------------------------------------------
function drawSign() {
  const wall = byId('sign-wall');
  if (!wall || typeof window.LedWall !== 'function') return;
  const canvas = document.createElement('canvas');
  wall.replaceChildren(canvas);
  const small = wall.clientWidth < 640;
  const messages = t('sign.messages').split('|').map(text => ({ text, color: '#2ee583' }));
  window.LedWall(canvas, { mode: 'marquee', dot: small ? 6 : 9, gap: small ? 2 : 3, messages });
}
drawSign();
window.addEventListener('clic-lang', drawSign);

// Made-up examples for presentations only: seller-check.html?demo
if (new URLSearchParams(location.search).has('demo')) byId('examples').hidden = false;
