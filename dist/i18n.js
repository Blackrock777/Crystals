/* SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0 */
// Interface text in Italian and English. The language comes from ?lang=, then the saved
// choice, then the browser. Elements carry data-i18n (text), data-i18n-placeholder,
// data-i18n-aria (aria-label) and data-i18n-title.
(function (root) {
  'use strict';
  const STRINGS = {
    it: {
      'page.title': 'Il Clic Giusto · Verifica prima di comprare',
      'brand.home': 'Il Clic Giusto, inizio',
      'nav.practice': 'Allenati',
      'nav.language': 'English',
      'nav.textSize': 'Testo più grande',
      'hero.eyebrow': 'Prima di comprare un farmaco online',
      'hero.title': 'Fai il clic giusto.',
      'hero.lead': 'Incolla il link o il messaggio che hai ricevuto. Lo controlliamo con l’elenco del Ministero della Salute e la banca dati AIFA, qui sul tuo dispositivo.',
      'actions.group': 'Cosa fare adesso',
      'actions.family': 'Manda alla famiglia',
      'actions.report': 'Segnala ad AIFA',
      'actions.pharmacist': 'Chiedi al farmacista',
      'pharmacist.intro': 'Mostra o invia questo messaggio al tuo farmacista. Puoi modificarlo.',
      'pharmacist.label': 'Messaggio per il farmacista',
      'pharmacist.copy': 'Copia il messaggio',
      'copy.label': 'Messaggio da copiare',
      'copy.done': 'Messaggio copiato. Incollalo nella chat.',
      'copy.selected': 'Il messaggio è selezionato: copialo dal campo qui sotto.',
      'why.title': 'Perché',
      'signals.title': 'Segnali da notare',
      'signals.note': 'Sono indizi tipici delle offerte irregolari. Da soli non decidono l’esito.',
      'form.seller': 'Link o messaggio ricevuto',
      'form.sellerPlaceholder': 'Incolla un link o un messaggio',
      'how.title': 'Come funziona',
      'how.1': 'Incolla il link o il messaggio, oppure fai clic destro su un sito.',
      'how.2': 'Lo confrontiamo con l’elenco ufficiale del Ministero della Salute e con la banca dati AIFA.',
      'how.3': 'Ti diciamo con parole semplici se puoi fidarti e cosa fare adesso.',
      'tiles.label': 'Scorciatoie',
      'tiles.examples': 'Esempi',
      'tiles.practice': 'Allenati',
      'tiles.register': 'Elenco',
      'tiles.emergency': '112',
      'form.offerToggle': 'Aggiungi il testo dell’offerta',
      'form.offer': 'Testo dell’offerta',
      'form.moreToggle': 'Hai aperto il sito? Aggiungi più dettagli',
      'form.opened': 'Indirizzo nella barra del browser',
      'form.openedHint': 'Se il link ti ha portato su un altro sito, incolla qui l’indirizzo che vedi in alto.',
      'form.badge': 'Link del logo europeo',
      'form.badgeHint': 'Sul sito, tieni premuto sul logo con la croce verde e la bandiera italiana e copia il collegamento.',
      'form.submit': 'Verifica',
      'form.resetDemo': 'Torna alla verifica di un sito vero',
      'form.checking': 'Controllo i dati disponibili…',
      'examples.title': 'Prova con un esempio inventato',
      'examples.group': 'Esempi',
      'examples.match': 'Farmacia nell’elenco',
      'examples.different': 'Logo copiato',
      'examples.missing': 'Sito fuori elenco',
      'examples.redirected': 'Il link apre un altro sito',
      'examples.note': 'Esempio con siti inventati e un registro simulato.',
      'foot.sos': 'Stai male dopo aver preso un medicinale? Chiama il {112}.',
      'foot.ask': 'Per ogni dubbio, chiedi al farmacista o al medico.',
      'foot.fine': 'Il Clic Giusto non dà consigli medici e non sostituisce il farmacista. Fonti: Ministero della Salute, AIFA (IODL 2.0).',
      'error.empty': 'Incolla il link o il testo di un’offerta.',
      'error.invalid': 'Incolla un indirizzo web completo.',
      'error.missingSite': 'Aggiungi il link del sito a cui appartiene il logo.',
      'error.multiple': 'Ci sono più siti. Incolla un solo indirizzo nel campo.',
      'error.realDemo': 'L’esempio usa indirizzi inventati. Per verificare un sito reale, torna alla verifica.',
      'verdict.red': 'Non acquistare',
      'verdict.amber': 'Attenzione',
      'verdict.green': 'Verificato',
      'row.checkedSite': 'Sito controllato',
      'row.received': 'Sito controllato',
      'row.fromText': 'Sito trovato nel testo',
      'row.opened': 'Indirizzo che si è aperto',
      'row.badgeEntry': 'Indirizzo nella scheda del logo',
      'row.badgeHost': 'Sito a cui punta il link del logo',
      'row.similar': 'Farmacia autorizzata con un nome simile',
      'row.register': 'Elenco del Ministero',
      'row.demoRegister': 'Registro simulato',
      'row.logo': 'Controllo del logo',
      'row.via': 'Link aperto tramite',
      'row.platform': 'Tipo di sito',
      'platform.ad': 'Annuncio di Google: il sito del venditore non è nel link',
      'platform.search': 'Motore di ricerca: non vende farmaci',
      'platform.social': 'Social network: non è una farmacia',
      'platform.messaging': 'Chat: non è una farmacia',
      'platform.shortener': 'Link abbreviato: nasconde il sito vero',
      'listing.listed': 'Indirizzo presente',
      'listing.missing': 'Indirizzo non trovato',
      'listing.unavailable': 'Elenco non disponibile',
      'listing.openedListed': 'Indirizzo aperto presente',
      'listing.openedMissing': 'Indirizzo aperto non trovato',
      'badge.matching': 'Il link del logo identifica la scheda dell’indirizzo controllato.',
      'badge.different': 'Il link del logo identifica una scheda con un altro indirizzo.',
      'badge.notProvided': 'Link del logo non fornito.',
      'badge.invalid': 'Il link del logo non è leggibile.',
      'badge.otherSource': 'Il logo non porta al sito del Ministero.',
      'badge.noEntry': 'Il link non identifica una scheda precisa.',
      'badge.unknownEntry': 'La scheda indicata non è stata trovata nei dati disponibili.',
      'check.aifaUnavailable': 'Banca dati AIFA non disponibile ora.',
      'check.noMedicine': 'Nel testo non c’è un medicinale riconoscibile.',
      'link.aifa': 'Apri la banca dati AIFA',
      'link.directory': 'Apri l’elenco ufficiale del Ministero',
      'link.entry': 'Apri la scheda ufficiale del Ministero',
      'capture.unavailable': 'Il testo selezionato non è disponibile. Puoi incollarlo qui.',
      'capture.expired': 'Il collegamento di verifica è scaduto. Avvia un nuovo controllo dalla pagina.',
      'capture.badge': 'Chrome ha letto la pagina e un possibile link del logo. Se hai ricevuto un link diverso, incollalo nel primo campo.',
      'capture.link': 'Indirizzo del link selezionato. Il suo logo potrà essere controllato dalla pagina aperta.',
      'capture.adCard': 'Annuncio: abbiamo letto l’indirizzo e il testo mostrati nell’annuncio.',
      'capture.image': 'Indirizzo associato all’immagine. Puoi aggiungere il testo dell’offerta.',
      'capture.selection': 'Testo selezionato. Se conosci il sito del venditore, aggiungi il link nel primo campo.',
      'capture.ambiguous': 'Chrome ha trovato più collegamenti possibili. Incolla quello del logo che vuoi verificare.',
      'capture.page': 'Chrome ha letto la pagina aperta. Puoi aggiungere il link del logo.',
      'capture.hiddenAddress': 'Attenzione: questo link mostra un indirizzo ma ne apre un altro (c’è una “@” nel link). È un trucco usato per ingannare.',
      'capture.pageHost': 'Pagina: {host}.',
      'welcome.title': 'Il Clic Giusto · Benvenuto',
      'welcome.eyebrow': 'Benvenuto',
      'welcome.heading': 'Un clic destro, prima di comprare.',
      'welcome.lead': 'Su un sito che vende farmaci, su un link o su un annuncio: clic destro e scegli «Verifica con il clic giusto».',
      'welcome.what': 'Cosa legge, e quando',
      'welcome.when': 'Solo quando lo chiedi tu, con il clic destro o il pulsante dell’estensione.',
      'welcome.reads': 'L’indirizzo della pagina, il testo visibile e il link del logo europeo.',
      'welcome.local': 'Il controllo avviene sul tuo computer, con una copia dell’elenco del Ministero della Salute e della banca dati AIFA.',
      'welcome.nothing': 'Non invia nulla a nessuno, non salva la tua navigazione e non usa statistiche.',
      'welcome.note': 'Il risultato è un aiuto, non un consiglio medico. Per ogni dubbio chiedi al farmacista. In emergenza chiama il 112.',
      'welcome.agree': 'Ho capito, attiva il controllo',
      'welcome.done': 'Fatto. Ora torna sulla pagina e fai clic destro.'
    },
    en: {
      'page.title': 'Il Clic Giusto · Check before you buy',
      'brand.home': 'Il Clic Giusto, home',
      'nav.practice': 'Practice',
      'nav.language': 'Italiano',
      'nav.textSize': 'Larger text',
      'hero.eyebrow': 'Before you buy medicine online',
      'hero.title': 'Make the right click.',
      'hero.lead': 'Paste the link or message you received. We check it against the Italian Ministry of Health register and the AIFA medicines database, right here on your device.',
      'actions.group': 'What to do now',
      'actions.family': 'Send to family',
      'actions.report': 'Report to AIFA',
      'actions.pharmacist': 'Ask a pharmacist',
      'pharmacist.intro': 'Show or send this message to your pharmacist. It is in Italian, for an Italian pharmacy, and you can edit it.',
      'pharmacist.label': 'Message for the pharmacist',
      'pharmacist.copy': 'Copy the message',
      'copy.label': 'Message to copy',
      'copy.done': 'Message copied. Paste it into the chat.',
      'copy.selected': 'The message is selected: copy it from the box below.',
      'why.title': 'Why',
      'signals.title': 'Signs to notice',
      'signals.note': 'These are typical of irregular offers. On their own they do not decide the result.',
      'form.seller': 'Link or message you received',
      'form.sellerPlaceholder': 'Paste a link or a message',
      'how.title': 'How it works',
      'how.1': 'Paste the link or message, or right-click on a site.',
      'how.2': 'We compare it with the Italian Ministry of Health’s official list and the AIFA medicines database.',
      'how.3': 'We tell you in plain words whether you can trust it and what to do now.',
      'tiles.label': 'Shortcuts',
      'tiles.examples': 'Examples',
      'tiles.practice': 'Practice',
      'tiles.register': 'Register',
      'tiles.emergency': '112',
      'form.offerToggle': 'Add the text of the offer',
      'form.offer': 'Text of the offer',
      'form.moreToggle': 'Opened the site? Add more details',
      'form.opened': 'Address in the browser bar',
      'form.openedHint': 'If the link took you to another site, paste the address you see at the top.',
      'form.badge': 'Link behind the EU logo',
      'form.badgeHint': 'On the site, long-press the logo with the green cross and the Italian flag and copy the link.',
      'form.submit': 'Check',
      'form.resetDemo': 'Back to checking a real site',
      'form.checking': 'Checking the available data…',
      'examples.title': 'Try a made-up example',
      'examples.group': 'Examples',
      'examples.match': 'Pharmacy on the list',
      'examples.different': 'Copied logo',
      'examples.missing': 'Site not on the list',
      'examples.redirected': 'The link opens another site',
      'examples.note': 'Example with made-up sites and a simulated register.',
      'foot.sos': 'Feeling unwell after taking a medicine? Call {112}.',
      'foot.ask': 'For any doubt, ask a pharmacist or a doctor.',
      'foot.fine': 'Il Clic Giusto gives no medical advice and does not replace a pharmacist. Sources: Italian Ministry of Health, AIFA (IODL 2.0).',
      'error.empty': 'Paste a link or the text of an offer.',
      'error.invalid': 'Paste a complete web address.',
      'error.missingSite': 'Add the link of the site the logo belongs to.',
      'error.multiple': 'There is more than one site. Paste a single address.',
      'error.realDemo': 'The example uses made-up addresses. To check a real site, go back to the check.',
      'verdict.red': 'Don’t buy',
      'verdict.amber': 'Be careful',
      'verdict.green': 'Verified',
      'row.checkedSite': 'Site checked',
      'row.received': 'Site checked',
      'row.fromText': 'Site found in the text',
      'row.opened': 'Address that opened',
      'row.badgeEntry': 'Address in the logo’s entry',
      'row.badgeHost': 'Site the logo links to',
      'row.similar': 'Authorised pharmacy with a similar name',
      'row.register': 'Ministry register',
      'row.demoRegister': 'Simulated register',
      'row.logo': 'Logo check',
      'row.via': 'Link opened through',
      'row.platform': 'Type of site',
      'platform.ad': 'Google ad: the seller’s site is not in the link',
      'platform.search': 'Search engine: it does not sell medicines',
      'platform.social': 'Social network: not a pharmacy',
      'platform.messaging': 'Chat: not a pharmacy',
      'platform.shortener': 'Shortened link: it hides the real site',
      'listing.listed': 'Address listed',
      'listing.missing': 'Address not found',
      'listing.unavailable': 'Register unavailable',
      'listing.openedListed': 'Opened address listed',
      'listing.openedMissing': 'Opened address not found',
      'badge.matching': 'The logo opens the entry of the address checked.',
      'badge.different': 'The logo opens an entry with a different address.',
      'badge.notProvided': 'Logo link not provided.',
      'badge.invalid': 'The logo link cannot be read.',
      'badge.otherSource': 'The logo does not lead to the Ministry site.',
      'badge.noEntry': 'The link does not identify a specific entry.',
      'badge.unknownEntry': 'The entry was not found in the available data.',
      'check.aifaUnavailable': 'AIFA database unavailable right now.',
      'check.noMedicine': 'No recognisable medicine in the text.',
      'link.aifa': 'Open the AIFA database',
      'link.directory': 'Open the official Ministry register',
      'link.entry': 'Open the official Ministry entry',
      'capture.unavailable': 'The selected text is not available. You can paste it here.',
      'capture.expired': 'This check link has expired. Start a new check from the page.',
      'capture.badge': 'Chrome read the page and a possible logo link. If you received a different link, paste it in the first field.',
      'capture.link': 'Address of the selected link. Its logo can be checked from the page once opened.',
      'capture.adCard': 'Ad: we read the address and text shown in the ad.',
      'capture.image': 'Address linked to the image. You can add the text of the offer.',
      'capture.selection': 'Selected text. If you know the seller’s site, add its link in the first field.',
      'capture.ambiguous': 'Chrome found more than one possible link. Paste the logo link you want to check.',
      'capture.page': 'Chrome read the open page. You can add the logo link.',
      'capture.hiddenAddress': 'Careful: this link shows one address but opens another (there is an “@” in it). It is a trick used to deceive.',
      'capture.pageHost': 'Page: {host}.',
      'welcome.title': 'Il Clic Giusto · Welcome',
      'welcome.eyebrow': 'Welcome',
      'welcome.heading': 'One right-click, before you buy.',
      'welcome.lead': 'On a site selling medicines, a link or an ad: right-click and choose “Verifica con il clic giusto”.',
      'welcome.what': 'What it reads, and when',
      'welcome.when': 'Only when you ask, with the right-click or the extension button.',
      'welcome.reads': 'The page address, the visible text and the link behind the EU logo.',
      'welcome.local': 'The check runs on your computer, with a copy of the Ministry of Health register and the AIFA database.',
      'welcome.nothing': 'It sends nothing to anyone, does not store your browsing and uses no analytics.',
      'welcome.note': 'The result is a help, not medical advice. For any doubt ask a pharmacist. In an emergency call 112.',
      'welcome.agree': 'Got it, turn on the check',
      'welcome.done': 'Done. Go back to the page and right-click.'
    }
  };

  const KEY = 'clic-lang';
  const supported = value => (value === 'it' || value === 'en' ? value : null);
  function initial() {
    const fromUrl = supported(new URLSearchParams(root.location?.search || '').get('lang'));
    if (fromUrl) return fromUrl;
    try { const saved = supported(root.localStorage?.getItem(KEY)); if (saved) return saved; } catch { /* storage blocked */ }
    return /^it\b/i.test(root.navigator?.language || 'it') ? 'it' : 'en';
  }
  let lang = root.document ? initial() : 'it';

  const raw = key => STRINGS[lang][key] ?? STRINGS.it[key] ?? key;
  function t(key, vars = {}) {
    return raw(key).replace(/\{(\w+)\}/g, (match, name) => vars[name] ?? match);
  }

  function apply(scope = root.document) {
    scope.documentElement && (scope.documentElement.lang = lang);
    for (const el of scope.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const el of scope.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
    for (const el of scope.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
    for (const el of scope.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
    // "{112}" becomes a tel: link, built as nodes rather than markup.
    for (const el of scope.querySelectorAll('[data-i18n-tel]')) {
      const [before, after] = raw(el.dataset.i18nTel).split('{112}');
      const link = scope.createElement('a');
      link.href = 'tel:112';
      link.textContent = '112';
      el.replaceChildren(before, link, after ?? '');
    }
    const title = scope.querySelector('title[data-i18n-doc]');
    if (title) title.textContent = t(title.dataset.i18nDoc);
  }

  function setLang(next) {
    if (!supported(next)) return;
    lang = next;
    try { root.localStorage?.setItem(KEY, next); } catch { /* storage blocked */ }
    // A ?lang= in the address would override the choice on reload: keep it in step.
    const url = new URL(root.location.href);
    if (url.searchParams.has('lang')) { url.searchParams.set('lang', next); root.history.replaceState(root.history.state, '', url); }
    apply();
    root.dispatchEvent?.(new CustomEvent('clic-lang', { detail: next }));
  }

  const api = { t, apply, setLang, get lang() { return lang; }, STRINGS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ClicI18n = api;
})(globalThis);
