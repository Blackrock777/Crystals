// All storefronts and registry records in this exercise are fictional.
const cases = [
  { shop: 'farmacia-ponte.example', listed: 'farmacia-ponte.example', answer: 'match' },
  { shop: 'farmacia-ponte-shop.example', listed: 'farmacia-ponte.example', answer: 'mismatch' },
  { shop: 'farmacia-luna.example', listed: null, answer: 'unknown' }
];

const words = {
  en: {
    progress: 'Case', of: 'of', family: 'Family chat', forwarded: 'Forwarded website', dad: 'Dad', sim: 'Simulation · Fictional sellers',
    sources: 'How verification works', source: 'European Commission · The common pharmacy logo',
    start: 'Open the forwarded site', first: 'Guided practice', alone: 'Your turn',
    opening: ['Would you trust this site?', 'Same shop, same address?', 'What would you tell Dad?'],
    intro: ['Dad sent you a pharmacy link. Practise checking which website the national register lists.',
      'A second link has arrived. Decide what you need to check before you reply.',
      'Dad found another pharmacy. Take a look and tell him what the evidence supports.'],
    messages: ['“I saw this pharmacy online. Could you check it for me?”',
      '“This looks just like the first shop. Is it the same website?”',
      '“A friend sent me this one. What do you think?”'],
    store: 'Training storefront', visit: 'Inspect the storefront', site: 'Website you opened',
    guide: 'Tap the pharmacy verification label. In real life it should take you to the seller’s own entry on the official national register.',
    unguided: 'You can inspect the seller’s registration or reply with what you know.',
    label: 'Pharmacy verification label', inspect: 'View register entry', familyReply: 'Reply to Dad',
    reg: 'Simulated national register', inspectTitle: 'Check the addresses', regText: 'Look at the website you opened and the address recorded by the authority.',
    listed: 'Website in the register', unavailable: 'Entry unavailable', unavailableText: 'The simulated register could not load the entry. There is no address to compare.',
    backShop: 'Return to storefront', choose: 'What will you tell Dad?', reply: 'Choose your reply',
    consider: 'Choose the message you could support with the evidence you have seen.',
    match: 'The register lists the exact website you sent.', mismatch: 'The entry lists a different website. Let’s pause.',
    unknown: 'I can’t verify this seller yet. Let’s check again later.',
    feedback: 'Your first reply', success: 'You checked the evidence.', guessed: 'You chose the right reply.', retry: 'Let’s check the evidence.',
    reviewed: 'Register check attempted before replying', skipped: 'Register unopened before replying',
    explain: {match: 'Both addresses match. This confirms which website the fictional entry covers.',
      mismatch: 'The extra “-shop” matters. The listed entry belongs to a different website.',
      unknown: 'An unavailable entry leaves the seller unverified. Try the official register again later or ask a pharmacist.'},
    guessHelp: 'Open the register next time so you can show where your answer came from.',
    next: 'Next case', finish: 'See my results', results: 'Practice results', done: 'You’ve finished all three.',
    endText: 'When a pharmacy link arrives, follow the common logo to the seller’s own entry on the official national register and compare the website addresses.',
    score: 'Accurate first replies', checked: 'Register checks attempted in independent cases', again: 'Practise again', review: 'Review your three cases',
    types: ['Matching entry', 'Mismatched address', 'Insufficient evidence'], correct: 'Accurate reply', incorrect: 'Review the explanation',
    view: 'Case review', attempted: 'Attempt to open register recorded', rx:'For questions about a medicine, ask a pharmacist or doctor.'
  },
  it: {
    progress: 'Caso', of: 'di', family: 'Chat di famiglia', forwarded: 'Sito inoltrato', dad: 'Papà', sim: 'Simulazione · Venditori fittizi',
    sources: 'Come funziona la verifica', source: 'Commissione europea · Il logo comune delle farmacie',
    start: 'Apri il sito inoltrato', first: 'Esercizio guidato', alone: 'Tocca a te',
    opening: ['Ti fideresti di questo sito?', 'Stesso negozio, stesso indirizzo?', 'Cosa diresti a papà?'],
    intro: ['Papà ti ha mandato il link di una farmacia. Scopri come controllare quale sito compare nel registro nazionale.',
      'È arrivato un secondo link. Decidi cosa controllare prima di rispondere.',
      'Papà ha trovato un’altra farmacia. Controlla il sito e spiegagli cosa puoi verificare.'],
    messages: ['«Ho visto questa farmacia online. Puoi controllarla per me?»',
      '«Sembra proprio la farmacia di prima. È lo stesso sito?»',
      '«Me l’ha mandata un amico. Che ne pensi?»'],
    store: 'Vetrina simulata', visit: 'Esamina il sito', site: 'Sito che hai aperto',
    guide: 'Tocca il contrassegno di verifica. Nella realtà dovrebbe portarti alla scheda del venditore nel registro nazionale ufficiale.',
    unguided: 'Puoi controllare la registrazione del venditore o rispondere con le informazioni che hai.',
    label: 'Contrassegno di verifica', inspect: 'Apri la scheda nel registro', familyReply: 'Rispondi a papà',
    reg: 'Registro nazionale simulato', inspectTitle: 'Confronta gli indirizzi', regText: 'Osserva il sito che hai aperto e l’indirizzo riportato nella scheda ufficiale.',
    listed: 'Sito indicato nel registro', unavailable: 'Scheda non disponibile', unavailableText: 'Il registro simulato non riesce a caricare la scheda. Manca l’indirizzo per il confronto.',
    backShop: 'Torna alla vetrina', choose: 'Cosa rispondi a papà?', reply: 'Scegli la risposta',
    consider: 'Scegli il messaggio che puoi motivare in base a ciò che hai visto.',
    match: 'Nel registro compare proprio il sito che mi hai mandato.', mismatch: 'La scheda si riferisce a un sito diverso. Fermiamoci qui.',
    unknown: 'Per ora non riesco a verificarlo. Riproviamo più tardi.',
    feedback: 'La tua prima risposta', success: 'Hai controllato le prove.', guessed: 'Hai scelto la risposta corretta.', retry: 'Rivediamo gli indizi.',
    reviewed: 'Verifica avviata prima della risposta', skipped: 'Registro non consultato prima della risposta',
    explain: {match: 'Gli indirizzi coincidono. La scheda simulata si riferisce a questo sito.',
      mismatch: 'Quel «-shop» in più conta. La scheda si riferisce a un altro sito.',
      unknown: 'Senza la scheda il venditore resta da verificare. Riprova più tardi sul registro ufficiale o chiedi al farmacista.'},
    guessHelp: 'La prossima volta apri il registro per mostrare su cosa si basa la risposta.',
    next: 'Caso successivo', finish: 'Vedi i risultati', results: 'Risultati', done: 'Hai completato i tre casi.',
    endText: 'Quando ricevi un link, segui il logo comune fino alla scheda del venditore nel registro nazionale ufficiale e confronta gli indirizzi web.',
    score: 'Prime risposte corrette', checked: 'Tentativi di verifica nei casi autonomi', again: 'Ripeti gli esercizi', review: 'Rivedi i tre casi',
    types: ['Indirizzi uguali', 'Indirizzi diversi', 'Informazioni insufficienti'], correct: 'Risposta corretta', incorrect: 'Rivedi la spiegazione',
    view: 'Riepilogo', attempted: 'Tentativo di consultazione registrato', rx:'Per domande su un medicinale rivolgiti al farmacista o al medico.'
  }
};

let lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'it';
let current = 0;
let page = 'message';
let opened = false;
let attempts = [];
const main = document.querySelector('main');
const button = (action, title, style = 'primary') =>
  `<button type="button" class="${style}" data-action="${action}">${title}</button>`;
const addr = (label, domain) => `<div class="address"><span class="small">${label}</span><span class="domain">${domain}</span></div>`;

function render(focus = true) {
  const t = words[lang];
  const c = cases[current];
  document.documentElement.lang = lang;
  document.querySelector('#source-label').textContent = t.sources;
  document.querySelector('#source').textContent = t.source;
  document.querySelector('#note').textContent = t.sim;
  for (const code of ['it', 'en']) document.getElementById(code).setAttribute('aria-pressed', String(code === lang));

  if (page === 'challenge') {
    main.innerHTML = challengeView(lang);
    if (focus) focusScreen();
    return;
  }

  let label, title, lead, scene, actions = '';
  const receipt = (content) => `<section class="receipt">${content}</section>`;
  const chip = (s) => `<div class="label">${s}</div>`;
  const addresses = (reveal = false) => {
    const shop = reveal && c.answer === 'mismatch' ? c.shop.replace('-shop', '<mark>-shop</mark>') : c.shop;
    return addr(t.site, shop) + (c.listed ? addr(t.listed, c.listed) :
      `<div class="address"><strong>${t.unavailable}</strong><p>${t.unavailableText}</p></div>`);
  };

  switch (page) {
    case 'message':
      label = current ? t.alone : t.first;
      if (current === 0) {
        const scanTitle = lang === 'it' ? 'Leggi uno screenshot' : 'Read a screenshot';
        actions = `<a class="scanner-link" href="./scanner.html?lang=${lang}">${scanTitle}</a>` +
          button('challenge', challengeCopy[lang].start, 'secondary');
      }
      title = t.opening[current];
      lead = t.intro[current];
      scene = `<section class="message"><div class="sender"><span class="avatar" aria-hidden="true">${t.dad[0]}</span><div><span class="small">${t.family}</span>${t.dad}</div></div><p class="bubble">${t.messages[current]}</p>${addr(t.forwarded,c.shop)}${button('store',t.start,'primary check')}</section>`;
      break;
    case 'store':
      label = t.store; title = t.visit; lead = current === 0 ? t.guide : t.unguided;
      scene = receipt(chip(t.store) + `<h2>Farmacia ${current === 2 ? 'Luna' : 'Ponte'}</h2>` + addr(t.site,c.shop) +
        `<div class="address"><span class="small">${t.label}</span>${button('register',t.inspect,'primary check')}</div>` +
        (current > 0 || opened ? button('reply',t.familyReply,'secondary check') : ''));
      break;
    case 'register':
      label = t.reg; title = c.listed ? t.inspectTitle : t.unavailable; lead = c.listed ? t.regText : t.unavailableText;
      scene = receipt(chip(t.reg) + addresses() + button('reply',t.familyReply,'primary check'));
      break;
    case 'reply': {
      label = t.reply; title = t.choose; lead = t.consider;
      const orders = [['unknown','match','mismatch'],['mismatch','unknown','match'],['match','mismatch','unknown']];
      scene = `<div class="choices">${orders[current].map(key => button(key,t[key],'choice')).join('')}${button('store',t.backShop,'secondary check')}</div>`;
      break;
    }
    case 'feedback': {
      const answer = attempts[current];
      const correct = answer.reply === c.answer;
      label = t.feedback; title = correct ? (opened ? t.success : t.guessed) : t.retry;
      lead = t.explain[c.answer] + (correct && !opened ? ' ' + t.guessHelp : '');
      scene = receipt(chip(t.view) + addresses(true) + `<div class="address"><span class="small">${t.feedback}</span>${t[answer.reply]}</div><span class="small">${opened ? t.reviewed : t.skipped}</span>` +
        button('next',current === 2 ? t.finish : t.next,'primary check'));
      break;
    }
    case 'summary':
      label = t.results; title = t.done; lead = t.endText;
      scene = `<div class="stats"><div class="stat"><strong>${attempts.filter((a,i) => a.reply === cases[i].answer).length}/3</strong><span>${t.score}</span></div><div class="stat"><strong>${attempts.slice(1).filter(a => a.opened).length}/2</strong><span>${t.checked}</span></div></div><div class="state">${t.rx}</div>`;
      actions = button('challenge', challengeCopy[lang].start) + button('restart',t.again,'secondary');
      break;
  }

  const progress = page === 'summary' ? t.results : `${t.progress} ${current+1} ${t.of} 3`;
  const review = page === 'summary' ? `<details class="trail"><summary>${t.review}</summary><ol>${attempts.map((a,i) => `<li><strong>${t.types[i]}</strong> · ${a.reply === cases[i].answer ? t.correct : t.incorrect}<br>${t.explain[cases[i].answer]}</li>`).join('')}</ol></details>` : '';
  main.innerHTML = `<div class="tracker"><span class="tracks" aria-hidden="true">${cases.map((_,i) => `<i class="${i <= current ? 'on' : ''}"></i>`).join('')}</span>${progress}</div><div class="panel"><section class="copy">${chip(label)}<h1 tabindex="-1">${title}</h1><p class="lead">${lead}</p>${actions ? '<div class="actions">'+actions+'</div>' : ''}</section><div class="scene">${scene}</div></div>${review}`;
  if (focus) focusScreen();
}

function focusScreen() {
  main.querySelector('h1').focus({preventScroll:true});
  window.scrollTo(0,0);
}

main.addEventListener('click', e => {
  const action = e.target.closest('button')?.dataset.action;
  if (!action) return;
  if (action === 'challenge') {
    startChallenge();
    page = 'challenge';
  } else if (action === 'returnPractice') {
    page = attempts.length === cases.length ? 'summary' : 'message';
  } else if (page === 'challenge') {
    takeChallengeAction(action);
  } else if (action === 'restart') {
    current = 0; attempts = []; opened = false; page = 'message';
  } else if (action === 'next') {
    if (current === cases.length-1) page = 'summary';
    else { current++; opened = false; page = 'message'; }
  } else if (['match','mismatch','unknown'].includes(action)) {
    attempts[current] = {reply:action, opened}; page = 'feedback';
  } else {
    if (action === 'register') opened = true;
    page = action;
  }
  render();
});
for (const code of ['it','en']) document.getElementById(code).addEventListener('click', () => {
  lang = code; render(false);
});
const entry = window.location.hash;
if (entry === '#challenge' || entry === '#source-check') {
  startChallenge(entry === '#source-check' ? 'self' : undefined);
  page = 'challenge';
}
render(false);
