'use strict';
// Secondo Clic checker: read (text, Claude or on-device OCR) -> engine.js decides -> receipt.

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
let lang = params.get('lang') === 'en' ? 'en' : 'it';
const t = () => checkerCopy[lang];
const state = { image: null, imageType: null, imageUrl: null, last: null, server: null, data: {}, busy: false, speaking: false };

// ---- Data ------------------------------------------------------------------
const loadJson = url => fetch(url).then(r => r.ok ? r.json() : null).catch(() => null);
function data(name) {
  if (!state.data[name]) state.data[name] = loadJson(`./data/${name}.json`);
  return state.data[name];
}
// A fetch that gives up: a free instance asleep takes up to a minute to answer, and a check
// must not wait for it. Without the server a check still runs on the device.
function fetchWithTimeout(url, init = {}, ms = 8000) {
  const c = new AbortController();
  const timer = setTimeout(() => c.abort(), ms);
  return fetch(url, { ...init, signal: c.signal }).finally(() => clearTimeout(timer));
}
function serverStatus() {
  if (!state.server) {
    state.server = fetchWithTimeout('./api/status', { headers: { accept: 'application/json' } }, 6000)
      .then(r => r.ok ? r.json() : { ai: false, inspect: false })
      .then(s => (s && typeof s === 'object' ? s : { ai: false, inspect: false }))
      .catch(() => ({ ai: false, inspect: false }));
  }
  return state.server;
}
async function postJson(url, body, ms = 20000) {
  const res = await fetchWithTimeout(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, ms);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.message || 'error'), { code: json.error });
  return json;
}

// ---- Static copy -------------------------------------------------------------
// Barcodes on the box: the Italian "bollino" is a Code 39 with "A" + the AIC code.
async function readBarcodes(canvas) {
  if (!canvas || !('BarcodeDetector' in window)) return [];
  try {
    const formats = await BarcodeDetector.getSupportedFormats();
    const want = ['code_39', 'code_128', 'data_matrix', 'ean_13'].filter(f => formats.includes(f));
    if (!want.length) return [];
    return (await new BarcodeDetector({ formats: want }).detect(canvas)).map(b => b.rawValue);
  } catch { return []; }
}

function paintStatic() {
  document.documentElement.lang = lang;
  for (const node of document.querySelectorAll('[data-t]')) {
    const value = t()[node.dataset.t];
    if (typeof value === 'string') node.textContent = value;
  }
  $('message').placeholder = t().messagePlaceholder;
  paintDictate();
  paintRecent();
  $('lookupQuery').placeholder = t().lookupPh; $('lookupQuery').setAttribute('aria-label', t().lookupTitle);
  paintLookupNote();
  for (const a of document.querySelectorAll('[data-nav-lang]')) { const u = new URL(a.getAttribute('href'), location.href); u.searchParams.set('lang', lang); a.href = u.pathname.split('/').pop() + u.search; }
  $('previewImg').alt = t().shotLabel;
  for (const code of ['it', 'en']) $(code).setAttribute('aria-pressed', String(code === lang));
  paintDataNote();
  if (state.last) renderResult(state.last, false);
}
async function paintDataNote() {
  const [m, s] = await Promise.all([data('medicines'), data('sellers')]);
  if (m && s) $('dataNote').textContent = t().dataNote(m.names.length, { m: m.built, s: s.built, count: s.count });
}

// ---- Screenshot input ----------------------------------------------------------
async function setImage(file) {
  clearImage();
  if (!file) return;
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 15_000_000) { showError(t().errors.image); return; }
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    state.canvas = canvas;
    state.imageType = 'image/jpeg';
    state.image = canvas.toDataURL('image/jpeg', 0.88).split(',')[1];
    state.imageUrl = URL.createObjectURL(file);
    $('previewImg').src = state.imageUrl;
    $('preview').hidden = false;
    $('drop').classList.add('has-image');
  } catch {
    showError(t().errors.image);
  }
}
function clearImage() {
  if (state.imageUrl) URL.revokeObjectURL(state.imageUrl);
  Object.assign(state, { image: null, imageType: null, imageUrl: null, canvas: null });
  $('preview').hidden = true; $('previewImg').removeAttribute('src'); $('drop').classList.remove('has-image');
  $('shot').value = '';
}

// On-device fallback: the bundled Tesseract engine already shipped for Palestra.
function loadScript(src) {
  return new Promise((ok, fail) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = fail; document.head.append(s); });
}
let ocrLoad;
async function readOnDevice(canvas) {
  ocrLoad ??= Promise.all([loadScript('./ocr/reader.js'), loadScript('./ocr/offline.js')]).catch(e => { ocrLoad = null; throw e; });
  await ocrLoad;
  const blobUrl = URL.createObjectURL(new Blob([offlineOcr.worker], { type: 'text/javascript' }));
  const model = Uint8Array.from(atob(offlineOcr.model), c => c.charCodeAt(0));
  let worker;
  try {
    worker = await Tesseract.createWorker([{ code: 'eng', data: model }], 1, { workerPath: blobUrl, workerBlobURL: false, cacheMethod: 'none', errorHandler: () => {} });
    await worker.setParameters({ tessedit_pageseg_mode: '11' });
    const up = document.createElement('canvas');
    const k = canvas.width < 1200 ? 2 : 1;
    up.width = canvas.width * k; up.height = canvas.height * k;
    up.getContext('2d').drawImage(canvas, 0, 0, up.width, up.height);
    const result = await worker.recognize(up);
    return result.data.text || '';
  } finally {
    if (worker) await worker.terminate();
    URL.revokeObjectURL(blobUrl);
  }
}

// ---- Progress --------------------------------------------------------------------
let stepsShown = [];
function step(key) {
  stepsShown = stepsShown.filter(s => s !== key).concat(key);
  const box = $('progress');
  box.hidden = false;
  box.replaceChildren(...stepsShown.map((k, i) => {
    const li = document.createElement('div');
    li.className = 'step' + (i === stepsShown.length - 1 && k !== 'done' ? ' active' : ' done');
    li.textContent = t().steps[k];
    return li;
  }));
}
function showError(message) {
  const box = $('progress');
  box.hidden = false;
  const p = document.createElement('div'); p.className = 'step error'; p.textContent = message;
  box.append(p);
}

// ---- Run a check -------------------------------------------------------------------
async function runCheck() {
  if (state.busy) return;
  const text = $('message').value.trim();
  if (!text && !state.image) { stepsShown = []; $('progress').hidden = false; $('progress').replaceChildren(); showError(t().empty); $('message').focus(); return; }
  state.busy = true; $('go').disabled = true; stepsShown = [];
  $('result').hidden = true; stopSpeaking();
  try {
    step('read');
    const [medicines, server] = await Promise.all([data('medicines'), serverStatus()]);
    if (!medicines) throw Object.assign(new Error('data'), { code: 'data' });
    const facts = { text };
    let readBy = 'text';

    if (state.image) {
      let read = false;
      if (server.ai) {
        step('ai');
        try {
          const { facts: ai } = await postJson('./api/extract', { image: state.image, mediaType: state.imageType, note: text }, 60000);
          Object.assign(facts, { transcript: ai.transcript, domains: ai.domains, products: ai.products, phrases: ai.phrases, vat: ai.vat, channel: ai.channel, sellerName: ai.sellerName, price: ai.price });
          readBy = server.provider && server.provider !== 'claude' ? 'aiOther' : 'ai'; read = true;
        } catch (e) {
          showError(t().errors.ai);
        }
      }
      if (!read && server.serverOcr) {
        step('ocrServer');
        try {
          const { facts: ocr } = await postJson('./api/ocr', { image: state.image, mediaType: state.imageType }, 60000);
          facts.transcript = ocr.transcript; readBy = 'ocrServer'; read = true;
        } catch {}
      }
      if (!read) {
        step('ocr');
        try { facts.transcript = await readOnDevice(state.canvas); readBy = 'ocr'; }
        catch { showError(t().errors.ocr); }
      }
    }

    // One box: an offer is checked before buying; a pack (AIC code, foreign label, "mi è
    // arrivato", a bollino barcode) is checked as something already bought.
    const codes = await readBarcodes(state.canvas);
    const all = [facts.text, facts.transcript].filter(Boolean).join('\n');
    const preview = SecondoClic.analyse({ facts, medicines });
    if (codes.some(x => /^A?0\d{8}$/.test(x)) || SecondoClic.wantsPack(all, preview)) {
      step('pack');
      const packs = await data('packs');
      if (!packs) throw Object.assign(new Error('data'), { code: 'data' });
      const result = SecondoClic.checkPack({ ...facts, codes }, packs, medicines);
      Object.assign(result, { readBy, codes, at: new Date(), sourceText: all });
      state.last = result;
      step('done');
      renderResult(result, true);
      rememberCheck(result, text);
      return;
    }

    step('aifa');
    const first = preview;
    const site = first.facts.shopDomains.find(d => !d.endsWith('.example'));
    if (site && server.inspect) {
      step('site');
      try {
        const live = await postJson('./api/inspect', { url: site }, 15000);
        facts.page = live.page; facts.domainAge = live.domainAge;
      } catch {}
    }
    const vatsSeen = first.facts.vats.length || facts.page?.vat?.length;
    const [sellers, register] = await Promise.all([vatsSeen ? (step('vat'), data('sellers')) : Promise.resolve(null), data('register')]);
    const result = SecondoClic.analyse({ facts, medicines, sellers, register });
    result.readBy = readBy;
    result.sourceText = [facts.text, facts.transcript].filter(Boolean).join('\n');
    // A photo naming a medicine with nothing for sale is often the box that already
    // arrived, with a code too small to read: ask instead of guessing.
    result.maybePack = Boolean(state.image) && !result.facts.offer && ['advice', 'empty'].includes(result.verdict);
    state.lastFacts = { ...facts, codes };
    result.page = facts.page || null;
    result.at = new Date();
    state.last = result;
    step('done');
    renderResult(result, true);
    rememberCheck(result, text);
  } catch (e) {
    showError(e.code === 'data' ? t().errors.data : t().errors.ocr);
  } finally {
    state.busy = false; $('go').disabled = false;
  }
}

// ---- Receipt -------------------------------------------------------------------------
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const ICON = { fail: '✕', warn: '!', unknown: '?', pass: '✓', info: 'i' };

function renderResult(result, focus) {
  if (result.mode === 'pack') return renderPack(result, focus);
  const c = t();
  const [title, sub] = result.adviceMixed ? c.adviceMixed : result.adviceOtc ? c.adviceOtc : c.verdict[result.verdict];
  const card = el('article', 'verdict-card verdict-' + result.verdict);
  const h = head(card, title, reasonLine(result) || sub, result.at, result.verdict);
  if (result.maybePack) card.append(askPack(result));

  // 1. The one thing to do next.
  const todo = todoBox(result);
  if (todo) card.append(todo);
  // 2. Why: the strongest evidence first, everything else one tap away.
  if (result.checks.length && result.verdict !== 'empty') card.append(xray(result, result.verdict) || evidence(result.checks));
  // 3. Tell the person who sent it, and bring a note to the pharmacist.
  if (result.verdict !== 'empty') card.append(replyBox(result), noteBox(result));
  // 4. Help stop it.
  const stop = reportBox(result.report, c.reportHint);
  if (stop) card.append(stop);
  card.append(readBox(result), footerLinks(result.verdict === 'green'));
  show(card, h, focus);
}

function askPack(result) {
  const c = t();
  const box = el('section', 'ask-pack');
  const yes = el('button', 'primary', c.askPackYes); yes.type = 'button';
  yes.onclick = async () => {
    const [packs, medicines] = await Promise.all([data('packs'), data('medicines')]);
    const r = SecondoClic.checkPack(state.lastFacts || result.facts, packs, medicines);
    Object.assign(r, { readBy: result.readBy, at: new Date(), sourceText: result.sourceText });
    state.last = r;
    renderResult(r, true);
  };
  box.append(el('p', null, c.askPack), yes);
  return box;
}

// The LED sign speaks the verdict: X for "don't buy", "!" for "stop and check",
// the pharmacy cross when the checks add up or the legal route is the pharmacy.
const LED_PATTERN = { red: 'x', amber: 'bang', green: 'cross', registered: 'cross', advice: 'cross', empty: 'dim' };
function head(card, title, line, at, verdict) {
  const c = t();
  const box = el('header', 'verdict-head');
  const text = el('div', 'verdict-text');
  const h = el('h2', 'sr-only', title); h.tabIndex = -1; h.id = 'verdictTitle';
  text.append(h, el('p', 'verdict-sub', line),
    el('p', 'stamp', `${c.checkedAt} ${at.toLocaleString(lang === 'it' ? 'it-IT' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`));
  box.append(verdictWall(verdict, title), text);
  card.append(box);
  return h;
}
function show(card, h, focus) {
  const box = $('result');
  box.replaceChildren(card);
  box.hidden = false;
  if (focus) { h.focus({ preventScroll: true }); box.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
}
// The headline reason, in one sentence: the most serious failed check.
function reasonLine(result) {
  const top = result.checks.find(x => x.status === 'fail') || (result.verdict === 'amber' && result.checks.find(x => x.status === 'warn'));
  return top ? t().because(top.title[lang]) : '';
}

function checkItem(check) {
  const c = t();
  const li = el('li', 'check-item status-' + check.status);
  const icon = el('span', 'check-icon', ICON[check.status]); icon.setAttribute('aria-hidden', 'true');
  const body = el('div', 'check-body');
  body.append(el('span', 'check-status', c.status[check.status]), el('strong', 'check-title', check.title[lang]), el('p', 'check-detail', check.detail[lang]));
  if (check.source) { const a = el('a', 'check-source', `${c.source}: ${check.source.label[lang]}`); a.href = check.source.url; a.target = '_blank'; a.rel = 'noopener'; body.append(a); }
  li.append(icon, body);
  return li;
}
// ---- The X-ray: the message itself, with every red flag circled in red pen -----------
// Each failed or warned check is matched to the words in the message that triggered it;
// the words are circled and numbered, and a handwritten note explains each number.
function flagTerms(check, result) {
  const f = result.facts || {}, ph = f.phrases || {}, terms = [];
  const products = (result.products || f.products || []);
  const productTerms = p => {
    const out = [p.written, p.name, p.key].filter(Boolean);
    if (p.unauthorised) {
      const u = SecondoClic.UNAUTHORISED.find(x => x.name === p.name || x.aliases.includes(String(p.key || '').toLowerCase()));
      if (u) out.push(...u.aliases, ...(u.weak || []));
    }
    return out;
  };
  switch (check.id) {
    case 'prescription': case 'unauthorised': case 'disguised': case 'packMatch':
      products.forEach(p => terms.push(...productTerms(p))); if (f.rxClass) terms.push(f.rxClass); break;
    case 'noRx': case 'onlineRx': case 'researchUse': case 'compounded': terms.push(ph[check.id]); break;
    case 'tactics': ['discreet', 'miracle', 'urgency', 'payment'].forEach(k => terms.push(ph[k])); break;
    case 'channel': terms.push(ph.messaging, ...(f.socialDomains || [])); break;
    case 'brandDomain': case 'register': case 'lookalike': case 'logo': case 'age': terms.push(...(f.shopDomains || [])); break;
    case 'spoofLink': (f.spoofs?.decoys || []).forEach(d => terms.push(d.decoy + '@', d.decoy)); break;
    case 'homoglyph': (f.spoofs?.lookalikes || []).forEach(l => terms.push(l.shown)); break;
    case 'shortLink': terms.push(...(f.domains || []).filter(d => !(f.shopDomains || []).includes(d))); break;
    case 'vat': terms.push(...(f.vats || [])); break;
    case 'packCode': if (result.pack) terms.push(result.pack.code); break;
    case 'packExpired': if (result.expiry) terms.push(result.expiry.text); break;
    case 'packForeign': (SecondoClic.FOREIGN_SIGNS || []).forEach(re => { const m = (result.sourceText || '').match(re); if (m) terms.push(m[0]); }); break;
  }
  return terms.filter(t => t && String(t).trim().length > 1);
}

function xray(result, verdictKey) {
  const text = String(result.sourceText || '').trim();
  if (!text || text.length > 1200) return null;
  const c = t();
  const flagged = result.checks.filter(x => x.status === 'fail' || x.status === 'warn');
  const ranges = [];
  const notes = [];
  for (const check of flagged) {
    let hit = false;
    for (const term of flagTerms(check, result)) {
      const re = new RegExp(String(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'i');
      const m = re.exec(text);
      if (!m) continue;
      const from = m.index, to = m.index + m[0].length;
      if (ranges.some(r => from < r.to && to > r.from)) { hit = hit || ranges.some(r => r.check === check); continue; }
      ranges.push({ from, to, check, n: notes.length + 1 });
      hit = true;
      // Several pieces of evidence for one reason (scam tactics, foreign-pack signs): circle them all.
      if (!['tactics', 'packForeign'].includes(check.id) || ranges.filter(r => r.check === check).length >= 4) break;
    }
    if (hit) notes.push(check);
  }
  if (!ranges.length) return null;
  ranges.sort((a, b) => a.from - b.from);

  const box = el('section', 'xray');
  box.append(el('h3', null, c.xrayTitle));
  const paper = el('div', 'xray-paper');
  const p = el('p', 'xray-text');
  let at = 0;
  for (const r of ranges) {
    p.append(document.createTextNode(text.slice(at, r.from)));
    const mark = el('mark', 'flag flag-' + r.check.status);
    mark.append(el('span', null, text.slice(r.from, r.to)));
    if (!ranges.some(x => x.check === r.check && x.to > r.to)) {
      const num = el('sup', 'flag-n', String(r.n)); num.setAttribute('aria-label', c.noteN(r.n));
      mark.append(num);
    }
    p.append(mark);
    at = r.to;
  }
  p.append(document.createTextNode(text.slice(at)));
  const stamp = el('div', 'rubber-stamp stamp-' + verdictKey, c.stampWord[result.mode === 'pack' && verdictKey !== 'registered' ? 'pack-' + verdictKey : verdictKey] || '');
  stamp.setAttribute('aria-hidden', 'true');
  paper.append(p, stamp);
  const list = el('ol', 'xray-notes');
  notes.forEach((check, i) => {
    const li = el('li', 'note note-' + check.status);
    li.append(el('span', 'note-n', String(i + 1)), el('span', 'hand', check.title[lang]));
    if (check.source) { const a = el('a', 'check-source', `${c.source}: ${check.source.label[lang]}`); a.href = check.source.url; a.target = '_blank'; a.rel = 'noopener'; li.append(a); }
    list.append(li);
  });
  box.append(paper, list);
  const more = el('details', 'more-checks');
  more.append(el('summary', null, c.allChecks(result.checks.length)));
  const all = el('ol', 'checks');
  result.checks.forEach(x => all.append(checkItem(x)));
  more.append(all);
  box.append(more);
  return box;
}

// The verdict on the LED wall: a symbol and the word, lit once, never scrolling.
const LED_SYMBOL = { red: '✖', amber: '!', green: '✚', registered: '✚', advice: '✚', empty: '?' };
const LED_COLOR = { red: '#ff4d55', amber: '#ffb627', green: '#2ee583', registered: '#2ee583', advice: '#6db3ff', empty: '#a9c4b9' };
function verdictWall(verdict, title) {
  const wrap = el('div', 'wall wall-verdict');
  const canvas = el('canvas'); canvas.setAttribute('aria-hidden', 'true');
  wrap.append(canvas);
  requestAnimationFrame(() => {
    const small = wrap.clientWidth < 520;
    window.LedWall?.(canvas, { mode: 'wrap', dot: small ? 5 : 8, gap: small ? 2 : 3, maxLines: 3,
      messages: [{ text: `${LED_SYMBOL[verdict] || ''} ${title}`.trim(), color: LED_COLOR[verdict] || LED_COLOR.empty }] });
  });
  return wrap;
}

function evidence(checks) {
  const c = t();
  const box = el('section', 'evidence');
  box.append(el('h3', null, c.why));
  // The three strongest reasons in one line each, with their source; the full
  // explanation of every check one tap away.
  const top = el('ol', 'checks compact');
  checks.slice(0, 3).forEach(x => {
    const li = el('li', 'check-item status-' + x.status);
    const icon = el('span', 'check-icon', ICON[x.status]); icon.setAttribute('aria-hidden', 'true');
    const body = el('div', 'check-body');
    body.append(el('strong', 'check-title', x.title[lang]));
    if (x.source) { const a = el('a', 'check-source', `${c.source}: ${x.source.label[lang]}`); a.href = x.source.url; a.target = '_blank'; a.rel = 'noopener'; body.append(a); }
    li.append(icon, body);
    top.append(li);
  });
  const more = el('details', 'more-checks');
  more.append(el('summary', null, c.allChecks(checks.length)));
  const list = el('ol', 'checks');
  checks.forEach(x => list.append(checkItem(x)));
  more.append(list);
  box.append(top, more);
  return box;
}

function replyBox(result) {
  const c = t();
  const reply = el('section', 'reply');
  reply.append(el('h3', null, c.replyTitle));
  const bubble = el('p', 'reply-bubble', result.reply[lang]);
  const actions = el('div', 'reply-actions');
  const wa = el('a', 'secondary button-link', c.whatsapp);
  wa.href = 'https://wa.me/?text=' + encodeURIComponent(result.reply[lang]); wa.target = '_blank'; wa.rel = 'noopener';
  actions.append(wa);
  if ('speechSynthesis' in window) {
    const listen = el('button', 'secondary', c.listen); listen.type = 'button'; listen.id = 'listen';
    listen.onclick = () => state.speaking ? stopSpeaking() : speak(result.reply[lang], listen);
    actions.append(listen);
  }
  reply.append(bubble, actions);
  return reply;
}

// The note for the pharmacist: editable, copyable, shareable. Composed by the engine.
function noteBox(result) {
  const c = t();
  const box = el('section', 'note-box');
  box.append(el('h3', null, c.noteTitle), el('p', 'hint', c.noteLead));
  const area = el('textarea', 'pharmacist-note'); area.value = SecondoClic.pharmacistNote(result, lang); area.rows = 9; area.setAttribute('aria-label', c.noteTitle);
  const actions = el('div', 'reply-actions');
  const copy = el('button', 'secondary', c.noteCopy); copy.type = 'button';
  copy.onclick = async () => {
    const copied = navigator.clipboard?.writeText ? navigator.clipboard.writeText(area.value) : Promise.reject(new Error('no-clipboard'));
    try { await Promise.race([copied, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 1500))]); copy.textContent = c.noteCopied; setTimeout(() => { copy.textContent = c.noteCopy; }, 2500); }
    catch { area.focus(); area.select(); }
  };
  actions.append(copy);
  if (navigator.share) {
    const share = el('button', 'secondary', c.noteShare); share.type = 'button';
    share.onclick = () => navigator.share({ title: c.noteTitle, text: area.value }).catch(() => {});
    actions.append(share);
  }
  box.append(area, actions);
  return box;
}

function reportBox(report, hint) {
  if (!report) return null;
  const c = t();
  const box = el('section', 'help-stop');
  box.append(el('h3', null, c.helpStop));
  const row = el('div', 'reply-actions');
  const mail = el('a', 'primary button-link report', c.report);
  mail.href = `mailto:${report.to}?subject=${encodeURIComponent(report.subject)}&body=${encodeURIComponent(report.body)}`;
  row.append(mail);
  box.append(row, el('p', 'hint', hint));
  return box;
}

function readBox(result) {
  const c = t(), f = result.facts;
  const details = el('details', 'read-box');
  details.append(el('summary', null, `${c.read} (${c.readBy[result.readBy]})`));
  const dl = el('dl');
  const row = (k, v) => { if (v) dl.append(el('dt', null, k), el('dd', null, v)); };
  if (result.mode === 'pack') {
    const b = c.bought;
    row(b.code, result.pack ? `${result.pack.code}${result.pack.how === 'barcode' ? ' (' + b.fromBarcode + ')' : ''}` : b.none);
    row(c.fields.products, result.products.map(p => p.name).join(', '));
  } else {
    row(c.fields.domains, f.domains.join(', '));
    row(c.fields.products, f.products.map(p => `${p.name} (${[p.classes.map(x => c.classes[x]).join(' / '), p.holder].filter(Boolean).join(', ')})`).join('; '));
    row(c.fields.vats, f.vats.join(', '));
    row(c.fields.phrases, Object.values(f.phrases).map(q => `“${q}”`).join(', '));
    row(c.fields.channel, c.channels[f.channel]);
    if (result.page) row(c.fields.page, result.page.fetched ? `${result.page.host}${result.page.title ? ', ' + result.page.title : ''}` : c.pageUnreachable);
  }
  details.append(dl);
  return details;
}

// A link that reruns this very check (text checks only: screenshots never leave the device).
function checkLink() {
  const text = $('message').value.trim();
  if (!text || state.image) return null;
  const url = new URL('checker.html', location.href);
  url.searchParams.set('lang', lang); url.searchParams.set('q', text);
  return url.href;
}
function footerLinks(withOfficial) {
  const c = t();
  const row = el('div', 'footer-links');
  if (withOfficial) { const a = el('a', 'link-button', c.official); a.href = SecondoClic.SOURCES.directory.url; a.target = '_blank'; a.rel = 'noopener'; row.append(a); }
  const link = checkLink();
  if (link) {
    const share = el('button', 'link-button', c.shareCheck); share.type = 'button';
    share.onclick = async () => {
      if (navigator.share) { try { await navigator.share({ title: 'Secondo Clic', url: link }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      const copied = navigator.clipboard?.writeText ? navigator.clipboard.writeText(link) : Promise.reject(new Error('no-clipboard'));
      try { await Promise.race([copied, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 1500))]); share.textContent = c.shareCheckDone; }
      catch { const out = el('input', 'share-url'); out.value = link; out.readOnly = true; out.setAttribute('aria-label', c.shareCheck); share.replaceWith(out); out.select(); }
    };
    row.append(share);
  }
  const again = el('button', 'link-button', c.again); again.type = 'button';
  again.onclick = () => { $('message').value = ''; clearImage(); state.last = null; $('result').hidden = true; $('progress').hidden = true; stopSpeaking(); $('message').focus(); };
  row.append(again);
  return row;
}

// ---- "Cosa fare adesso": one primary next step per situation -------------------------
function todoBox(result) {
  const c = t(), s = c.safe;
  const { prescription = [], mixed = [], unauthorised = [], otc = [] } = result.safeRoute || {};
  const v = result.verdict;
  if (v === 'empty') return null;
  const box = el('section', 'safe-route todo');
  box.append(el('h3', null, c.todo));
  if (v === 'green') {
    box.append(el('p', 'todo-lead', s.green));
    return box;
  }
  if (unauthorised.length) {
    box.append(el('p', 'todo-lead', s.unauth(unauthorised.join(', '))));
    return box;
  }
  if (prescription.length || mixed.length || otc.length) {
    const steps = el('ol', 'safe-steps');
    if (prescription.length) { steps.append(el('li', null, s.rx(prescription.join(', ')))); steps.append(el('li', null, s.rx2)); }
    if (mixed.length) steps.append(el('li', null, s.mixed(mixed.join(', '))));
    if (otc.length) steps.append(el('li', null, s.otc(otc.join(', '))));
    box.append(steps, shortages([...prescription, ...mixed, ...otc]), nearby());
    return box;
  }
  // A seller we cannot confirm, with no medicine named.
  box.append(el('p', 'todo-lead', s.checkList));
  const a = el('a', 'primary button-link', c.official); a.href = SecondoClic.SOURCES.directory.url; a.target = '_blank'; a.rel = 'noopener';
  box.append(a);
  return box;
}

function shortages(names) {
  const c = t().safe;
  const box = el('div', 'shortages');
  data('shortages').then(sh => {
    if (!sh) return;
    for (const name of names) {
      const key = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
      const hit = sh.byName[key];
      if (!hit) continue;
      const [, start, , , , advice] = hit[0];
      const a = el('a', 'check-source', `${t().source}: ${c.shortageSource} (${sh.updated})`); a.href = sh.sourceUrl; a.target = '_blank'; a.rel = 'noopener';
      box.append(el('p', 'shortage', c.shortage(name, start, advice)), a);
    }
  });
  return box;
}

// ---- Pack receipt ("L'ho già comprato") ------------------------------------------------
function renderPack(result, focus) {
  const c = t(), b = c.bought;
  const [title, sub] = b.verdict[result.verdict];
  const card = el('article', 'verdict-card pack-card verdict-' + (result.verdict === 'registered' ? 'green' : result.verdict));
  const top = result.checks.find(x => x.status === 'fail');
  const h = head(card, title, top ? c.because(top.title[lang]) : sub, result.at, result.verdict);

  const now = el('section', 'safe-route todo pack-now');
  now.append(el('h3', null, c.todo));
  const steps = el('ol', 'now-steps');
  const add = (text, cls) => steps.append(el('li', cls, text));
  if (result.verdict === 'registered') { add(b.now.okPharmacy); add(b.now.okElsewhere, 'safe-no'); }
  else {
    add(b.now.unwell, 'urgent');
    add(b.now.stop, 'safe-no');
    add(b.now.doctor);
    if (result.verdict === 'red') add(b.now.report);
  }
  now.append(steps);
  const links = el('div', 'pack-links');
  const link = (text, href) => { const a = el('a', 'check-source', text); a.href = href; a.target = '_blank'; a.rel = 'noopener'; links.append(a); };
  if (result.pack?.leaflet && result.pack.found) link(b.leaflet, result.pack.leaflet);
  if (result.verdict !== 'registered') link(b.vigi, 'https://www.vigifarmaco.it/');
  now.append(links);
  card.append(now, xray(result, result.verdict) || evidence(result.checks), noteBox(result));
  const stop = reportBox(result.report, b.reportHint);
  if (stop) card.append(stop);
  card.append(readBox(result), footerLinks(false));
  show(card, h, focus);
}

async function placeCentre(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return null;
  const rows = await geoRows();
  const hits = /^\d{5}$/.test(q) ? rows.filter(r => r.cap === q) : rows.filter(r => r.comune.toLowerCase() === q);
  const loose = hits.length ? hits : rows.filter(r => r.comune.toLowerCase().startsWith(q));
  if (!loose.length) return null;
  return { lat: loose.reduce((s, r) => s + r.lat, 0) / loose.length, lon: loose.reduce((s, r) => s + r.lon, 0) / loose.length };
}

// One big button for "near me"; typing a town is one tap away, for when location is off.
function placePicker(meLabel, placeholder, searchLabel, typeLabel) {
  const row = el('form', 'nearby-row');
  const me = el('button', 'secondary', meLabel); me.type = 'button';
  const type = el('button', 'link-button place-toggle', typeLabel); type.type = 'button';
  const input = el('input'); input.type = 'text'; input.placeholder = placeholder; input.setAttribute('aria-label', placeholder); input.enterKeyHint = 'search'; input.hidden = true;
  const go = el('button', 'secondary', searchLabel); go.type = 'submit'; go.hidden = true;
  type.onclick = () => { type.hidden = true; input.hidden = false; go.hidden = false; input.focus(); };
  row.append(me, type, input, go);
  return { row, me, input, reveal: () => type.onclick() };
}

function nearby() {
  const c = t().safe;
  const wrap = el('div', 'nearby');
  wrap.append(el('h4', null, c.near));
  const { row, me, input, reveal } = placePicker(c.nearMe, c.placePh, c.search, c.typePlace);
  const out = el('ol', 'pharmacy-list'); out.setAttribute('aria-live', 'polite');
  const note = el('p', 'hint', c.geoSource);
  wrap.append(row, out, note);
  const show = rows => {
    out.replaceChildren();
    if (!rows.length) { out.append(el('li', 'hint', c.none)); return; }
    for (const r of rows) {
      const li = el('li');
      const name = el('strong', null, titleCase(r.name));
      const addr = el('span', null, `${titleCase(r.address)}, ${r.cap} ${titleCase(r.comune)} (${r.prov})`);
      const meta = el('span', 'pharmacy-meta');
      if (r.km != null) meta.append(el('span', null, c.km(r.km)), document.createTextNode(', '));
      const map = el('a', null, c.map); map.href = `https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lon}#map=18/${r.lat}/${r.lon}`; map.target = '_blank'; map.rel = 'noopener';
      meta.append(map);
      li.append(name, addr, meta);
      out.append(li);
    }
  };
  me.onclick = () => {
    if (!navigator.geolocation) { out.replaceChildren(el('li', 'hint', c.noGeo)); reveal(); return; }
    out.replaceChildren(el('li', 'hint', c.locating));
    navigator.geolocation.getCurrentPosition(async pos => {
      show(await nearest(pos.coords.latitude, pos.coords.longitude));
    }, () => { out.replaceChildren(el('li', 'hint', c.noGeo)); reveal(); }, { timeout: 10000, maximumAge: 600000 });
  };
  row.onsubmit = async e => { e.preventDefault(); if (input.value.trim()) show(await byPlace(input.value)); };
  return wrap;
}

const titleCase = s => String(s || '').toLowerCase().replace(/(^|[\s'’(\/-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
  .replace(/\b(X{0,3}(?:IX|IV|V?I{1,3}|V|X)|Xx|Xxi{0,3}|Xxv)\b/gi, m => /^(x{1,3}|x{0,3}(ix|iv|v?i{1,3}|v))$/i.test(m) && m.length > 1 ? m.toUpperCase() : m);
async function geoRows() {
  const g = await data('pharmacies-geo');
  if (!g) return [];
  return g.rows.map(([lat, lon, name, address, comune, prov, cap]) => ({ lat, lon, name, address, comune, prov, cap }));
}
const distance = (a, b, c, d) => {
  const R = 6371, rad = x => x * Math.PI / 180;
  const h = Math.sin(rad(c - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(rad(d - b) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
async function nearest(lat, lon, n = 5) {
  const rows = await geoRows();
  return rows.map(r => ({ ...r, km: distance(lat, lon, r.lat, r.lon) })).sort((a, b) => a.km - b.km).slice(0, n);
}
async function byPlace(query) {
  const q = query.trim().toLowerCase();
  const rows = await geoRows();
  const hits = /^\d{5}$/.test(q) ? rows.filter(r => r.cap === q) : rows.filter(r => r.comune.toLowerCase() === q);
  const loose = hits.length ? hits : rows.filter(r => r.comune.toLowerCase().startsWith(q));
  if (!loose.length) return [];
  const lat = loose.reduce((s, r) => s + r.lat, 0) / loose.length, lon = loose.reduce((s, r) => s + r.lon, 0) / loose.length;
  return loose.map(r => ({ ...r, km: null, d: distance(lat, lon, r.lat, r.lon) })).sort((a, b) => a.d - b.d).slice(0, 5);
}

function speak(text, button) {
  stopSpeaking();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = t().speechLang; u.rate = 0.95;
  const voice = speechSynthesis.getVoices().find(v => v.lang === u.lang) || speechSynthesis.getVoices().find(v => v.lang.startsWith(u.lang.slice(0, 2)));
  if (voice) u.voice = voice;
  u.onend = u.onerror = () => { state.speaking = false; if (button) button.textContent = t().listen; };
  state.speaking = true; if (button) button.textContent = t().stop;
  speechSynthesis.speak(u);
}
function stopSpeaking() {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  state.speaking = false;
  const b = $('listen'); if (b) b.textContent = t().listen;
}

// ---- Recent checks, on this device only (localStorage): the last eight text checks, so a
// receipt can be shown again later. Screenshots are never kept. One tap reruns the check.
const RECENT = 'sc-recent';
function readRecent() { try { return JSON.parse(localStorage.getItem(RECENT) || '[]'); } catch { return []; } }
function rememberCheck(result, text) {
  if (!text || state.image || !result || result.verdict === 'empty') return;
  const items = readRecent().filter(i => i.q !== text);
  items.unshift({ q: text, v: result.verdict, m: result.mode === 'pack' ? 'pack' : 'offer', at: Date.now() });
  try { localStorage.setItem(RECENT, JSON.stringify(items.slice(0, 8))); } catch {}
  paintRecent();
}
function paintRecent() {
  const box = $('recent'), chips = $('recentChips');
  if (!box) return;
  const items = readRecent();
  box.hidden = !items.length;
  chips.replaceChildren(...items.map(i => {
    const b = el('button', 'chip'); b.type = 'button';
    const when = new Date(i.at).toLocaleDateString(lang === 'en' ? 'en-GB' : 'it-IT', { day: 'numeric', month: 'short' });
    const dot = el('i', 'dot dot-' + i.v); dot.setAttribute('aria-hidden', 'true');
    b.append(dot, el('span', null, i.q.replace(/\s+/g, ' ')));
    b.title = `${when} · ${i.q}`;
    b.setAttribute('aria-label', `${when}: ${i.q.slice(0, 80)}`);
    b.onclick = () => { clearImage(); $('message').value = i.q; runCheck(); };
    return b;
  }));
}
$('recentClear')?.addEventListener('click', () => { try { localStorage.removeItem(RECENT); } catch {} paintRecent(); $('message').focus(); });

// ---- Dictation: for people who would rather speak than type. Nothing leaves the device
// beyond what the browser's own speech service does; the button exists only where the
// browser offers the Web Speech API (Chrome, Edge, Safari).
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;
let recognizer = null;
function paintDictate() {
  const b = $('dictate');
  if (!b) return;
  if (!Recognition) { b.hidden = true; return; }
  b.hidden = false;
  b.textContent = recognizer ? t().dictating : t().dictate;
  b.setAttribute('aria-pressed', String(Boolean(recognizer)));
}
function stopDictation() { const r = recognizer; recognizer = null; try { r?.stop(); } catch {} paintDictate(); }
function startDictation() {
  const r = new Recognition();
  r.lang = lang === 'en' ? 'en-GB' : 'it-IT'; r.interimResults = true; r.continuous = true;
  const base = $('message').value.trim();
  r.onresult = e => {
    let heard = '';
    for (const res of e.results) heard += res[0].transcript;
    $('message').value = (base ? base + ' ' : '') + heard.trim();
  };
  r.onerror = () => { stopDictation(); showError(t().dictateFail); };
  r.onend = () => { if (recognizer === r) stopDictation(); };
  recognizer = r; paintDictate();
  try { r.start(); } catch { stopDictation(); showError(t().dictateFail); }
}
$('dictate')?.addEventListener('click', () => recognizer ? stopDictation() : startDictation());

// ---- Is my pharmacy on the list? Search the Ministry register by name, town or site. ----
const normLookup = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
async function paintLookupNote() {
  const reg = await data('register');
  if (reg) $('lookupNote').textContent = t().lookupNote(reg.entries.length, reg.built);
}
async function lookupRegister(query) {
  const c = t(), out = $('lookupResults');
  const input = query.trim();
  const q = normLookup(input);
  out.replaceChildren();
  if (q.length < 3) return;
  const reg = await data('register');
  if (!reg) { out.append(el('li', 'none', c.errors.data)); return; }
  const domainQuery = /^(?:https?:\/\/|[^\s/]+\.[^\s/]+)/i.test(input) && !/\s/.test(input);
  let site = null;
  if (domainQuery) {
    try {
      const url = new URL(/^https?:\/\//i.test(input) ? input : 'https://' + input);
      if (!url.username && !url.password && !url.port) site = SecondoClic.registerEntry(url.hostname, reg);
    } catch {
      // A malformed address cannot match a register entry.
    }
  }
  const words = q.replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length >= 3);
  const hay = e => normLookup([e.name, e.legalName, e.comune, e.region, e.domain].join(' '));
  const scored = domainQuery ? (site ? [{ e: site }] : []) : reg.entries.map(e => {
    const h = hay(e);
    let score = 0;
    if (words.length && words.every(w => h.includes(w))) score = 10 + words.reduce((s, w) => s + (normLookup(e.domain).includes(w) ? 3 : 0) + (normLookup(e.name).includes(w) ? 2 : 0), 0);
    return { e, score };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score || a.e.domain.localeCompare(b.e.domain));
  if (!scored.length) {
    const li = el('li', 'none', c.lookupNone(query.trim()) + ' ');
    const a = el('a', null, c.official); a.href = SecondoClic.SOURCES.directory.url; a.target = '_blank'; a.rel = 'noopener';
    li.append(a); out.append(li); return;
  }
  out.append(el('li', 'none', c.lookupCount(scored.length, reg.entries.length)));
  for (const { e } of scored.slice(0, 8)) {
    const li = el('li');
    li.append(el('span', 'lk-name', `${c.lookupKind[e.kind] || ''} · ${titleCase(e.name)}`));
    const site = el('a', 'lk-site', e.domain); site.href = 'https://' + e.domain + '/'; site.target = '_blank'; site.rel = 'noopener';
    li.append(site);
    const meta = el('span', 'lk-meta');
    meta.append(document.createTextNode([e.comune ? titleCase(e.comune) : '', e.region].filter(Boolean).join(', ')));
    const code = (e.codes && e.codes[0]) || e.code;
    if (code) { const a = el('a', null, c.lookupEntry + ' ' + code); a.href = `https://www.salute.gov.it/LogoCommercioElettronico/CercaSitoEComm?useMode=getDettaglio&VOLID=${encodeURIComponent(code)}`; a.target = '_blank'; a.rel = 'noopener'; meta.append(a); }
    li.append(meta);
    out.append(li);
  }
}
$('lookupForm').addEventListener('submit', e => { e.preventDefault(); lookupRegister($('lookupQuery').value); });
let lookupTimer;
$('lookupQuery').addEventListener('input', () => { clearTimeout(lookupTimer); lookupTimer = setTimeout(() => lookupRegister($('lookupQuery').value), 250); });

// ---- Wiring ----------------------------------------------------------------------------
$('intake').addEventListener('submit', e => { e.preventDefault(); runCheck(); });
$('message').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runCheck(); } });
$('shot').addEventListener('change', e => setImage(e.target.files[0]));
$('clearShot').addEventListener('click', clearImage);
const drop = $('drop');
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('dragging'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('dragging'); }));
drop.addEventListener('drop', e => setImage(e.dataTransfer.files[0]));
document.addEventListener('paste', e => {
  const file = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'));
  if (file) { e.preventDefault(); setImage(file); }
});
for (const chip of document.querySelectorAll('[data-sample]')) {
  chip.addEventListener('click', () => { clearImage(); $('message').value = t().samples[chip.dataset.sample]; runCheck(); });
}
for (const code of ['it', 'en']) $(code).addEventListener('click', () => {
  lang = code;
  const url = new URL(location.href); url.searchParams.set('lang', code); history.replaceState(null, '', url);
  stopSpeaking();
  if (!$('progress').hidden && stepsShown.length) step(stepsShown[stepsShown.length - 1]);
  paintStatic();
});

paintStatic();
serverStatus();
// Web Share Target (manifest) and demo links: ?text=…&url=… or ?q=…
const shared = [params.get('title'), params.get('text'), params.get('url'), params.get('q')].filter(Boolean).join('\n').trim();
if (shared) { $('message').value = shared; runCheck(); }
