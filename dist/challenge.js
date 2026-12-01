// The blind cases use reserved addresses and never navigate to a seller.
const challengeCopy = {
  en: {
    start: 'Try a blind case', mode: 'Blind case', exit: 'Back to practice',
    title: 'Can I trust this link?', intro: 'Dad found this pharmacy. Check what you need, then give him one answer.',
    shop: 'Forwarded storefront', site: 'Website dad sent', follow: 'Follow the verification label', reply: 'Reply to Dad',
    entry: 'Verification page', publisher: 'Website publishing this page', listed: 'Website named in the entry',
    official: 'National authority · simulation', seller: 'Storefront · simulation', missing: 'Entry temporarily unavailable',
    evidenceTitle: 'What does the page show?', evidenceIntro: 'Read who published the page and which website the entry names.',
    decide: 'What will you tell him?', decideIntro: 'Choose your first reply. You can still go back and inspect the page.',
    inspectAgain: 'Inspect the storefront', match: 'This website has a matching official entry.',
    mismatch: 'The official entry covers a different website.', unknown: 'I can’t verify this seller from what I have.',
    reasons: {match: 'The authority lists the exact website Dad sent.', mismatch: 'The address in the authority’s entry differs.',
      unavailable: 'The authority’s entry could not be opened.', self: 'The seller published its own confirmation.', unopened: 'I haven’t checked the verification page.'},
    why: 'What supports your reply?', whyIntro: 'Your first reply is saved. Pick the observation you used to reach it.',
    good: 'You can show Dad the evidence.', pause: 'Pausing was reasonable.', partial: 'Let’s look at the evidence.',
    explain: {match: 'The national authority’s entry names the exact storefront Dad sent.',
      mismatch: 'The authority lists a different web address. The entry cannot verify the forwarded storefront.',
      unavailable: 'The authority’s entry did not load. Try the official register later or ask a pharmacist.',
      self: 'Both addresses match, but the shop published this page itself. Check the national authority’s register before relying on the claim.'},
    first: 'Your first reply', reason: 'Your reason', another: 'Try another case', receipt: 'Evidence review',
    openOfficial: 'Check the simulated register', officialTitle: 'Now you have an independent source.',
    officialIntro: 'The address stayed the same. The national authority’s entry now confirms which website is listed in this exercise.',
    skipped: 'You replied before opening the label.', complete: 'Reply and reason supported', revisit: 'Evidence to revisit', note: 'Fictional case'
  },
  it: {
    start: 'Prova un caso a sorpresa', mode: 'Caso a sorpresa', exit: 'Torna agli esercizi',
    title: 'Posso fidarmi di questo link?', intro: 'Papà ha trovato questa farmacia. Controlla ciò che ti serve, poi rispondigli.',
    shop: 'Vetrina inoltrata', site: 'Sito inviato da papà', follow: 'Segui il contrassegno di verifica', reply: 'Rispondi a papà',
    entry: 'Pagina di verifica', publisher: 'Sito che pubblica questa pagina', listed: 'Sito indicato nella scheda',
    official: 'Autorità nazionale · simulazione', seller: 'Venditore · simulazione', missing: 'Scheda temporaneamente non disponibile',
    evidenceTitle: 'Cosa mostra la pagina?', evidenceIntro: 'Osserva chi pubblica la pagina e quale sito compare nella scheda.',
    decide: 'Cosa gli rispondi?', decideIntro: 'Scegli la tua prima risposta. Puoi ancora tornare a controllare la pagina.',
    inspectAgain: 'Rivedi la vetrina', match: 'Per questo sito esiste una scheda ufficiale corrispondente.',
    mismatch: 'La scheda ufficiale riguarda un altro sito.', unknown: 'Con queste informazioni non posso verificare il venditore.',
    reasons: {match: 'L’autorità indica proprio il sito inviato da papà.', mismatch: 'La scheda dell’autorità riporta un indirizzo diverso.',
      unavailable: 'Non è stato possibile aprire la scheda dell’autorità.', self: 'È il venditore a pubblicare la propria conferma.', unopened: 'Non ho consultato la pagina di verifica.'},
    why: 'Su cosa basi la risposta?', whyIntro: 'La tua prima risposta è salvata. Scegli l’elemento su cui ti sei basato.',
    good: 'Puoi mostrare le prove a papà.', pause: 'Fermarsi era ragionevole.', partial: 'Rivediamo gli indizi.',
    explain: {match: 'La scheda dell’autorità nazionale indica esattamente il sito inviato da papà.',
      mismatch: 'L’autorità indica un altro indirizzo web. La scheda non verifica il sito inoltrato.',
      unavailable: 'La scheda dell’autorità non si è caricata. Riprova sul registro ufficiale o chiedi al farmacista.',
      self: 'I due indirizzi coincidono, ma la pagina è pubblicata dal negozio stesso. Verifica la conferma sul registro dell’autorità nazionale.'},
    first: 'La tua prima risposta', reason: 'La tua motivazione', another: 'Prova un altro caso', receipt: 'Verifica degli indizi',
    openOfficial: 'Controlla nel registro simulato', officialTitle: 'Ora hai una fonte indipendente.',
    officialIntro: 'L’indirizzo è lo stesso. Ora puoi confermarlo nell’esercizio perché compare nella scheda dell’autorità nazionale.',
    skipped: 'Hai risposto prima di aprire il contrassegno.', complete: 'Risposta e motivazione confermate', revisit: 'Indizi da rivedere', note: 'Caso fittizio'
  }
};

function shuffled(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

let outcomeDeck = [];
let nameDeck = [];
let round;
function startChallenge(demoCase) {
  if (!outcomeDeck.length) outcomeDeck = shuffled(['match','mismatch','self','unavailable']);
  if (!nameDeck.length) nameDeck = shuffled(['Salice','Cedro','Olmo','Tiglio','Acero','Gelso','Faggio','Pino']);
  const kind = demoCase ?? outcomeDeck.pop();
  const name = nameDeck.pop();
  const shop = 'farmacia-' + name.toLowerCase() + '.example';
  const other = 'farmacia-' + name.toLowerCase() + '-centro.example';
  round = {
    kind, name, shop, listed: kind === 'mismatch' ? other : shop,
    verdict: ['self','unavailable'].includes(kind) ? 'unknown' : kind,
    replies: shuffled(['match','mismatch','unknown']),
    reasons: shuffled(['match','mismatch','self','unavailable','unopened']),
    step: 'shop', opened: false, reply: null, reason: null
  };
}

function takeChallengeAction(action) {
  switch (round.step) {
    case 'shop':
      if (action === 'inspect') { round.opened = true; round.step = 'entry'; }
      if (action === 'decide') round.step = 'decision';
      break;
    case 'entry':
      if (action === 'decide') round.step = 'decision';
      break;
    case 'decision':
      if (action === 'backShop') round.step = 'shop';
      if (round.replies.includes(action)) { round.reply = action; round.step = 'reason'; }
      break;
    case 'reason':
      if (round.reasons.includes(action)) { round.reason = action; round.step = 'result'; }
      break;
    case 'result':
      if (round.kind === 'self' && action === 'openOfficial') round.step = 'official';
      break;
  }
}

function challengeView(lang) {
  const t = challengeCopy[lang];
  const r = round;
  const buttonList = (keys, labels) => keys.map(k => button(k,labels[k],'choice')).join('');
  const self = r.kind === 'self';
  const record = (sellerPage = self) => addr(t.publisher, sellerPage ? r.shop : 'registro-nazionale.example') +
    '<span class="small">'+ (sellerPage ? t.seller : t.official) +'</span>' +
    addr(t.site, r.shop) +
    (r.kind === 'unavailable' ? '<p class="missing-entry">'+t.missing+'</p>' : addr(t.listed, r.listed));
  let title, lead, content;
  let extra = '';
  switch (r.step) {
    case 'shop':
      title = t.title; lead = t.intro;
      content = '<div class="label">'+t.shop+'</div><h2>Farmacia '+r.name+'</h2>'+ addr(t.site,r.shop) +
        button('inspect', t.follow,'primary check') + button('decide',t.reply,'secondary check');
      break;
    case 'entry':
      title = t.evidenceTitle; lead = t.evidenceIntro;
      content = '<h2>'+t.entry+'</h2>'+record()+button('decide',t.reply,'primary check');
      break;
    case 'decision':
      title = t.decide; lead = t.decideIntro;
      content = buttonList(r.replies,t)+button('backShop',t.inspectAgain,'secondary check');
      break;
    case 'reason':
      title = t.why; lead = t.whyIntro;
      content = buttonList(r.reasons,t.reasons);
      break;
    case 'result': {
      const supported = r.opened && r.reply === r.verdict && r.reason === r.kind;
      const paused = !r.opened && r.reply === 'unknown' && r.reason === 'unopened';
      title = supported ? t.good : paused ? t.pause : t.partial;
      lead = (r.opened ? '' : t.skipped+' ') + t.explain[r.kind];
      content = '<div class="label">'+t.receipt+'</div>'+record()+
        '<div class="address"><span class="small">'+t.first+'</span>'+t[r.reply]+'</div>'+
        '<div class="address"><span class="small">'+t.reason+'</span>'+t.reasons[r.reason]+'</div>';
      if (self) content += button('openOfficial', t.openOfficial, 'primary check');
      extra = button('challenge',t.another);
      break;
    }
    case 'official':
      title = t.officialTitle; lead = t.officialIntro;
      content = '<h2>'+t.entry+'</h2>'+record(false);
      extra = button('challenge', t.another);
      break;
  }
  return '<div class="tracker">'+t.note+' · '+t.mode+'</div><div class="panel"><section class="copy">'+
    '<h1 tabindex="-1">'+title+'</h1><p class="lead">'+lead+'</p><div class="actions">'+extra+button('returnPractice',t.exit,'secondary')+
    '</div></section><div class="scene"><section class="receipt">'+content+'</section></div></div>';
}
