// Secondo Clic on Telegram: forward a suspicious message, link or screenshot and get the
// verdict, the reply for Papà and the safe route back in the chat. Share your location
// for the nearest pharmacies.
//
// TELEGRAM_BOT_TOKEN  token from @BotFather (secret: set it on the server, never commit it)
// On Render (RENDER_EXTERNAL_URL is set) the bot uses a webhook, so an incoming message
// also wakes a sleeping free instance. Locally it uses long polling.
import { createHash } from 'node:crypto';

const VERDICT = {
  it: { red: ['🔴', 'Non comprare'], amber: ['🟡', 'Fermati e verifica'], green: ['🟢', 'I controlli ufficiali tornano'], advice: ['🔵', 'Serve la ricetta: ecco la strada sicura'], empty: ['⚪', 'Non c’è abbastanza da controllare'] },
  en: { red: ['🔴', 'Don’t buy'], amber: ['🟡', 'Stop and check'], green: ['🟢', 'Official checks add up'], advice: ['🔵', 'Prescription needed: here is the safe way'], empty: ['⚪', 'Not enough to check'] }
};
const ICON = { fail: '✕', warn: '!', unknown: '?', pass: '✓', info: 'i' };
const COPY = {
  it: {
    welcome: 'Ciao! Sono Secondo Clic.\n\nInoltrami il messaggio, il link o lo screenshot di un farmaco in vendita online: lo controllo con i dati ufficiali di AIFA e del Ministero della Salute e ti mostro le fonti e il prossimo passo.\n\nL’hai già comprato? Mandami la foto della scatola o il codice AIC (le 9 cifre sul bollino) e cerco il codice nella banca dati AIFA.\n\nTocca 📍 per le farmacie più vicine.',
    nearButton: '📍 Farmacie vicine', source: 'Fonte', reply: 'Rispondi a papà', safe: 'La strada sicura',
    rx: n => `${n}: serve la ricetta del medico. Con la ricetta elettronica puoi prenotarlo online e ritirarlo in farmacia.`,
    mixed: n => `${n}: chiedi al farmacista se la confezione esatta richiede la ricetta.`,
    unauth: n => `${n}: chiedi al medico o al farmacista di verificare lo stato di autorizzazione.`,
    otc: n => `${n}: in qualsiasi farmacia, oppure online solo dai siti nell’elenco del Ministero.`,
    shortage: (n, s) => `AIFA segnala una carenza di ${n}${s.start ? ' dal ' + s.start : ''}. ${s.advice || ''}`,
    near: 'Le farmacie più vicine (open data del Ministero della Salute):', map: 'mappa',
    noImageReader: 'Per leggere gli screenshot qui serve la lettura AI, non attiva su questo server. Copia e incolla il testo o il link del messaggio, oppure usa il sito: legge lo screenshot direttamente sul telefono.',
    imageFailed: 'Non sono riuscito a leggere lo screenshot. Incolla il testo o il link del messaggio.',
    busy: 'Troppe verifiche in poco tempo: riprova tra qualche minuto.',
    official: 'Elenco ufficiale', web: 'Apri sul sito', more: n => n === 1 ? '…e un altro controllo sul sito.' : `…e altri ${n} controlli sul sito.`,
    askPack: 'È la scatola di un medicinale che ti è già arrivato? Scrivimi «mi è arrivato» e il codice AIC (le 9 cifre sul bollino).',
    because: x => `Perché: ${x.replace(/\.$/, '')}.`, todo: 'Cosa fare adesso', why: 'Le prove',
    green: 'L’indirizzo esatto compare nella copia del registro del Ministero. Per domande sul medicinale, chiedi al farmacista.',
    checkList: 'Prima di pagare, cerca il sito nell’elenco ufficiale (bottone qui sotto). Se non c’è, non comprare.',
    pack: { red: ['🔴', 'Codice AIC sospeso'], amber: ['🟡', 'Non riesco a confermarlo'], registered: ['🔵', 'Codice registrato in Italia'] },
    packNow: 'Cosa fare adesso',
    packSteps: {
      stop: 'Conserva confezione, ricevuta e messaggi del venditore per il farmacista.',
      unwell: 'In caso di emergenza, chiama il 112. Per altri dubbi, chiedi al medico o al farmacista.',
      doctor: 'Avvisa il tuo medico, anche se stai bene.',
      report: 'Segnala ad AIFA: qualita.prodotti@pec.aifa.gov.it (allega le foto).',
      okPharmacy: 'Controlla l’indirizzo del venditore nella voce del Ministero.',
      okElsewhere: 'Se hai dubbi sulla provenienza, mostra la confezione al farmacista.'
    },
    leaflet: 'Foglio illustrativo ufficiale', adviceOtc: 'Si compra in farmacia, senza ricetta', adviceMixed: 'Controlla la confezione'
  },
  en: {
    welcome: 'Hi! I’m Secondo Clic.\n\nForward me the message, link or screenshot of a medicine for sale online: I check it against official data from AIFA and Italy’s Ministry of Health and show you the sources and next step.\n\nAlready bought it? Send me a photo of the box or the AIC code (the 9 digits on the label) and I’ll look up the code in the AIFA database.\n\nTap 📍 for the nearest pharmacies.',
    nearButton: '📍 Nearby pharmacies', source: 'Source', reply: 'Reply to Dad', safe: 'The safe way',
    rx: n => `${n}: needs a doctor’s prescription. With the e-prescription you can reserve it online and collect it at the pharmacy.`,
    mixed: n => `${n}: ask a pharmacist if the exact pack requires a prescription.`,
    unauth: n => `${n}: ask a doctor or pharmacist to confirm its authorisation status.`,
    otc: n => `${n}: at any pharmacy, or online only from sites on the Ministry list.`,
    shortage: (n, s) => `AIFA reports a shortage of ${n}${s.start ? ' since ' + s.start : ''}. ${s.advice || ''}`,
    near: 'Nearest pharmacies (Ministry of Health open data):', map: 'map',
    noImageReader: 'Reading screenshots here needs AI reading, which is not enabled on this server. Copy and paste the message text or link, or use the website: it reads the screenshot on your phone.',
    imageFailed: 'I could not read the screenshot. Paste the message text or link.',
    busy: 'Too many checks in a short time: try again in a few minutes.',
    official: 'Official list', web: 'Open on the website', more: n => `…and ${n} more check${n === 1 ? '' : 's'} on the website.`,
    askPack: 'Is this the box of a medicine that already arrived? Write “it arrived” and the AIC code (the 9 digits on the label).',
    because: x => `Because: ${x.replace(/\.$/, '')}.`, todo: 'What to do now', why: 'The evidence',
    green: 'The exact address appears in the Ministry snapshot. Ask a pharmacist about the medicine.',
    checkList: 'Before paying, look the site up on the official list (button below). If it isn’t there, don’t buy.',
    pack: { red: ['🔴', 'AIC code suspended'], amber: ['🟡', 'I can’t confirm it'], registered: ['🔵', 'Code registered in Italy'] },
    packNow: 'What to do now',
    packSteps: {
      stop: 'Keep the pack, receipt and seller’s messages for the pharmacist.',
      unwell: 'In an emergency, call 112. For other concerns, speak to a doctor or pharmacist.',
      doctor: 'Tell your doctor, even if you feel fine.',
      report: 'Report it to AIFA: qualita.prodotti@pec.aifa.gov.it (attach photos).',
      okPharmacy: 'Check the seller’s address in the Ministry entry.',
      okElsewhere: 'If you are unsure where it came from, show the pack to a pharmacist.'
    },
    leaflet: 'Official patient leaflet', adviceOtc: 'Sold at the pharmacy, no prescription', adviceMixed: 'Check the exact pack'
  }
};
const OFFICIAL_LIST = 'https://www.salute.gov.it/new/it/banche-dati/elenco-delle-farmacie-e-degli-esercizi-commerciali-autorizzati-al-commercio-line-di/';

export const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const titleCase = s => String(s || '').toLowerCase().replace(/(^|[\s'’(\/-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
export const langOf = message => /^en/i.test(message?.from?.language_code || '') ? 'en' : 'it';

// Text of a message plus the URLs hidden behind links (text_link entities).
export function messageText(message) {
  const text = message.text || message.caption || '';
  const entities = [...(message.entities || []), ...(message.caption_entities || [])];
  const links = entities.filter(e => e.type === 'text_link' && e.url).map(e => e.url);
  const forwardedFrom = message.forward_origin?.chat?.username ? `t.me/${message.forward_origin.chat.username}` : '';
  return [text, ...links, forwardedFrom].filter(Boolean).join('\n');
}

export function formatPack(result, lang) {
  const c = COPY[lang], [emoji, title] = c.pack[result.verdict];
  const lines = [`${emoji} <b>${esc(title)}</b>`, ''];
  for (const check of result.checks) {
    lines.push(`${ICON[check.status]} <b>${esc(check.title[lang])}</b>`, esc(check.detail[lang]));
    if (check.source) lines.push(`<a href="${esc(check.source.url)}">${esc(c.source)}: ${esc(check.source.label[lang])}</a>`);
    lines.push('');
  }
  const s = c.packSteps;
  const steps = result.verdict === 'registered' ? [s.okPharmacy, s.okElsewhere]
    : [s.stop, s.unwell, s.doctor, ...(result.verdict === 'red' ? [s.report] : [])];
  lines.push(`🧭 <b>${esc(c.packNow)}</b>`, ...steps.map((x, i) => `${i + 1}. ${esc(x)}`));
  if (result.pack?.found && result.pack.leaflet) lines.push('', `📄 <a href="${esc(result.pack.leaflet)}">${esc(c.leaflet)}</a>`);
  let text = lines.join('\n').trim();
  if (text.length > 4000) text = text.slice(0, 3990) + '…';
  return text;
}

export function formatResult(result, lang, { shortageFor, webUrl, maybePack = false } = {}) {
  const c = COPY[lang];
  const adviceTitle = result.adviceMixed ? c.adviceMixed : result.adviceOtc ? c.adviceOtc : null;
  const [emoji, title] = adviceTitle ? ['🔵', adviceTitle] : VERDICT[lang][result.verdict];
  const top = result.checks.find(x => x.status === 'fail') || (result.verdict === 'amber' && result.checks.find(x => x.status === 'warn'));
  const lines = [`${emoji} <b>${esc(title)}</b>`];
  if (top) lines.push(esc(c.because(top.title[lang])));
  lines.push('');

  const route = result.safeRoute || {};
  const todo = [];
  if (result.verdict === 'green') todo.push(esc(c.green));
  else if (route.unauthorised?.length) {
    todo.push(esc(c.unauth(route.unauthorised.join(', '))));
  } else if (route.prescription?.length || route.mixed?.length || route.otc?.length) {
    if (route.prescription?.length) todo.push(esc(c.rx(route.prescription.join(', '))));
    if (route.mixed?.length) todo.push(esc(c.mixed(route.mixed.join(', '))));
    if (route.otc?.length) todo.push(esc(c.otc(route.otc.join(', '))));
    for (const name of [...(route.prescription || []), ...(route.mixed || []), ...(route.otc || [])]) {
      const s = shortageFor?.(name);
      if (s) todo.push(esc(c.shortage(name, s)));
    }
  } else if (result.verdict === 'amber') todo.push(esc(c.checkList));
  if (todo.length) lines.push(`🧭 <b>${esc(c.todo)}</b>`, ...todo, '');

  if (result.verdict !== 'empty' && result.checks.length) {
    lines.push(`🔎 <b>${esc(c.why)}</b>`);
    for (const check of result.checks.slice(0, 3)) {
      const src = check.source ? ` · <a href="${esc(check.source.url)}">${esc(c.source)}: ${esc(check.source.label[lang])}</a>` : '';
      lines.push(`${ICON[check.status]} ${esc(check.title[lang])}${src}`);
    }
    if (result.checks.length > 3) lines.push(`<i>${esc(c.more(result.checks.length - 3))}</i>`);
    lines.push('');
  }
  if (result.verdict !== 'empty') lines.push(`💬 <b>${esc(c.reply)}</b>`, `<i>${esc(result.reply[lang])}</i>`);
  if (maybePack) lines.push('', `📦 ${esc(c.askPack)}`);
  let text = lines.join('\n').trim();
  if (text.length > 4000) text = text.slice(0, 3990) + '…';
  const buttons = [[{ text: c.official, url: OFFICIAL_LIST }]];
  if (webUrl) buttons[0].push({ text: c.web, url: webUrl });
  return { text, buttons };
}

export function formatNearby(rows, lang) {
  const c = COPY[lang];
  const km = d => d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`;
  return [`📍 <b>${esc(c.near)}</b>`, '', ...rows.map(r =>
    `• <b>${esc(titleCase(r.name))}</b>, ${esc(titleCase(r.address))}, ${esc(r.cap)} ${esc(titleCase(r.comune))} (${esc(r.prov)}) · ${km(r.km)} · <a href="https://www.openstreetmap.org/?mlat=${r.lat}&amp;mlon=${r.lon}#map=18/${r.lat}/${r.lon}">${esc(c.map)}</a>`)].join('\n');
}

export function createTelegramBot({ token, check, read, nearest, shortageFor, checkPack, wantsPack, webUrl, fetchImpl = fetch, log = console }) {
  const api = async (method, body) => {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    });
    const json = await res.json().catch(() => ({}));
    if (!json.ok) throw new Error(`Telegram ${method}: ${json.description || res.status}`);
    return json.result;
  };
  const secret = createHash('sha256').update('secondo-clic:' + token).digest('hex').slice(0, 48);
  const windows = new Map();
  const allowed = chat => {
    const now = Date.now(), w = windows.get(chat);
    if (!w || now - w.start > 600_000) { windows.set(chat, { start: now, n: 1 }); return true; }
    return ++w.n <= 30;
  };
  const keyboard = lang => ({ keyboard: [[{ text: COPY[lang].nearButton, request_location: true }]], resize_keyboard: true, is_persistent: true });
  const send = (chat_id, text, lang, extra = {}) => api('sendMessage', { chat_id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: keyboard(lang), ...extra });

  async function readPhoto(message) {
    const best = [...message.photo].sort((a, b) => (b.file_size || b.width * b.height) - (a.file_size || a.width * a.height))[0];
    const file = await api('getFile', { file_id: best.file_id });
    const res = await fetchImpl(`https://api.telegram.org/file/bot${token}/${file.file_path}`);
    if (!res.ok) throw new Error('download');
    const data = Buffer.from(await res.arrayBuffer()).toString('base64');
    return read({ data, mediaType: 'image/jpeg', note: message.caption || '' });
  }

  async function handleUpdate(update) {
    const message = update.message || update.edited_message;
    if (!message?.chat || message.chat.type !== 'private') return;
    const chat = message.chat.id, lang = langOf(message), c = COPY[lang];
    try {
      // /start, /help and any other command (e.g. a BotFather command sent here by mistake)
      // get the explanation instead of being checked as a message.
      if (message.text && /^\/[a-z_]+(@\w+)?\b/i.test(message.text.trim())) return await send(chat, esc(c.welcome), lang);
      if (message.location) {
        const { latitude: lat, longitude: lon } = message.location;
        return await send(chat, formatNearby(nearest(lat, lon), lang), lang);
      }
      if (!allowed(chat)) return await send(chat, esc(c.busy), lang);
      let facts = { text: messageText(message) };
      const image = message.photo?.length ? message.photo : null;
      if (image && !read && !facts.text) return await send(chat, esc(c.noImageReader), lang);
      await api('sendChatAction', { chat_id: chat, action: 'typing' }).catch(() => {});
      if (image && read) {
        try {
          const ai = await readPhoto(message);
          facts = { ...facts, transcript: ai.transcript, domains: ai.domains, products: ai.products, phrases: ai.phrases, vat: ai.vat, channel: ai.channel, sellerName: ai.sellerName };
        } catch (error) {
          log.warn?.('photo read failed: ' + error.message);
          if (!facts.text) return await send(chat, esc(c.imageFailed), lang);
        }
      } else if (image && !read) {
        await send(chat, esc(c.noImageReader), lang);
      }
      if (checkPack && wantsPack?.([facts.text, facts.transcript].filter(Boolean).join('\n'))) {
        return await send(chat, formatPack(checkPack(facts), lang), lang);
      }
      const result = await check(facts);
      const maybePack = Boolean(image) && !result.facts.offer && ['advice', 'empty'].includes(result.verdict);
      const { text, buttons } = formatResult(result, lang, { shortageFor, webUrl, maybePack });
      await send(chat, text, lang, { reply_markup: { inline_keyboard: buttons } });
    } catch (error) {
      log.error?.('telegram: ' + error.message);
    }
  }

  let polling = false;
  return {
    secret,
    webhookPath: '/api/telegram/hook',
    handleUpdate,
    verify: header => header === secret,
    async startWebhook(publicUrl) {
      await api('setWebhook', { url: publicUrl.replace(/\/$/, '') + '/api/telegram/hook', secret_token: secret, allowed_updates: ['message', 'edited_message'], drop_pending_updates: true });
      await api('setMyCommands', { commands: [{ command: 'start', description: 'Come funziona / How it works' }] }).catch(() => {});
      log.log?.('Telegram bot: webhook set on ' + publicUrl);
    },
    async startPolling() {
      await api('deleteWebhook', { drop_pending_updates: false }).catch(() => {});
      polling = true;
      log.log?.('Telegram bot: long polling');
      let offset = 0;
      while (polling) {
        try {
          const updates = await api('getUpdates', { offset, timeout: 30, allowed_updates: ['message', 'edited_message'] });
          for (const u of updates) { offset = u.update_id + 1; handleUpdate(u); }
        } catch (error) {
          log.error?.('telegram polling: ' + error.message);
          await new Promise(r => setTimeout(r, 5000));
        }
      }
    },
    stop() { polling = false; }
  };
}
