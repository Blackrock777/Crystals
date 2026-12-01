'use strict';
const txt = {
  en: {
    qr:'Message with QR',qrHost:'Website encoded in the QR code',qrMismatch:'The QR code points elsewhere.',
    qrWarning:'The printed address and QR destination disagree. Pause and check the seller through the national register before acting.',
    qrMatches:'Both website names match the training entry.', qrAgrees:'The confirmed text and decoded QR host both match this fictional record. For a real seller, check the official national register.',
    noQr:'No readable QR code detected. This comparison covers the printed address.',
    qrOnly:'The QR code was readable, but the printed website could not be confirmed. Ask for the original message.',
    qrMultiple:'More than one QR code was detected. Provide an image with a single code to compare.',
    qrUnsupported:'The QR content is outside this exercise. Use a plain HTTPS address ending in .example. The destination was never opened.',
    faint:'Faint address',
    unavailable:'Register offline',
    askSource:'The address is readable. Who confirms it?', askSourceText:'Choose where to check the address. In this exercise only the separate practice register can confirm which website its entry covers.',
    sellerClaim:'The seller confirms its own address.', sellerClaimText:'The address matches what you read. Look at who published this page. An independent check uses the national authority’s directory.',
    registryUnavailable:'The register is unavailable.', registryUnavailableText:'The address is readable, but the independent entry could not be checked. Pause and try the authority’s directory later.',
    sellerButton:'Read the seller’s claim',registryButton:'Open the practice register',
    officialButton:'Open Italy’s official directory',publisher:'Published on',sellerPage:'Seller’s claim · Simulation',claimed:'Address claimed by the seller',
    replySource:'Dad, the seller says it is approved, but I need the independent entry. Let’s check the official directory before acting.',
    replyUnavailable:'Dad, I could read the address, but the register was unavailable. Let’s wait until we can check the official entry.',
    extraViews:'Inspect image',inspectViews:'View a clearer copy',inspectText:'A model trained on fictional screenshots suggested these views. Compare them with the original before drawing a conclusion.',
    originalView:'Original',scaleView:'Enlarged',contrastView:'Higher contrast',thresholdView:'Black and white',
    familyReply:'Reply to Dad',copyReply:'Copy reply',copiedReply:'Reply copied.',
    manualCopy:'The reply is selected. Use your device’s Copy command.',
    trainingReply:'Training example.',
    replyQr:(print,qr)=>`Dad, the image says ${print}, but the QR code points to ${qr}. Let’s pause and check the seller in Italy’s official directory.`,
    replyDiff:(record)=>`Dad, the address shown differs from ${record}, the one in the training register. Let’s pause and check the official directory.`,
    replyMatch:(record)=>`Dad, the address matches ${record} in this exercise. For a real purchase, check the seller’s entry in Italy’s official directory.`,
    replyStop:'Dad, I couldn’t verify the website from this image. Please send the original message. Let’s check the official directory before acting.',
    decoding:'Opening the new image…',empty:'Choose another image.',emptyPreview:'No image selected.',
    multiplePrinted:'Several website addresses are visible. Ask which link was forwarded, then check one address at a time.',
    title:'Check a pharmacy screenshot',intro:'Read the website in a forwarded image, check where its QR code points and compare both with a fictional pharmacy record.',
    imageLabel:'Forwarded image',local:'ON DEVICE',samples:'Try an example',moreLabel:'More examples',match:'Original',changed:'One letter changed',crop:'Cropped',
    editLabel:'Make your own sample',domainLabel:'Fictional website ending in .example',draw:'Draw the image',
    fileLabel:'Choose image',fileHint:'Use a fictional PNG, JPEG or WebP image. Keep the address on its own line.',
    stageLabel:'Evidence check',ready:'Here’s what you’ll check',readyText:'First confirm the address in the image. Then compare it with the QR destination and the training record.',
    scan:'Read the image',busy:'Reading the image…',loading:'Starting the local text reader…',working:'Reading pixels',confirm:'Is this what the image says?',
    confirmText:'Look at the highlighted line. Every letter matters. Continue only if the transcription matches the image.',
    yes:'It matches the image',no:'That reading is wrong',read:'Address read from the image',entry:'Address in the simulated national register',
    ref:'Training entry · Farmacia Porto',matchTitle:'The addresses match.',diffTitle:'One address differs.',
    matchText:'This image shows the address listed for Farmacia Porto in the exercise. A real seller requires a check on the national authority’s website.',
    diffText:'The training entry covers a different website. Tell Dad to pause and check the seller on the official national register.',
    stop:'There isn’t enough evidence.',unclear:'The reader needs one clear address on its own line ending in .example. Try a sharper training image with the full address visible.',
    rejected:'You spotted a transcription problem. Compare again using a clearer image.',
    error:'The local reader could not finish. Try again or use a smaller image.',badFile:'Choose a valid PNG, JPEG or WebP image up to 8 MB.',
    badDomain:'Use a complete fictional hostname ending in .example, for example farmacia-porto.example.',
    retry:'Read again',guide:'Official EU verification guidance',privacy:'Fictional records. Images stay in this browser tab.',
    chat:'Family chat',dad:'Dad',msg:'Can you check this pharmacy?',forward:'FORWARDED WEBSITE',cropLine:'Address outside the screenshot',imageAlt:'Training message showing',externalAlt:'Selected training screenshot',custom:'Custom image'
  },
  it: {
    qr:'Messaggio con QR',qrHost:'Sito codificato nel QR',qrMismatch:'Il QR porta a un altro sito.',
    qrWarning:'L’indirizzo stampato e il sito nel QR non coincidono. Fermati e verifica il venditore nel registro nazionale ufficiale.',
    qrMatches:'Entrambi i siti coincidono con la scheda di prova.',qrAgrees:'Il testo confermato e il sito codificato nel QR coincidono con la scheda fittizia. Per un venditore reale consulta il registro nazionale ufficiale.',
    noQr:'Nessun QR leggibile rilevato. Il confronto riguarda l’indirizzo stampato.',
    qrOnly:'Il QR è leggibile, ma manca la conferma del sito stampato. Chiedi il messaggio originale.',
    qrMultiple:'Sono stati rilevati più codici QR. Usa un’immagine con un solo codice da confrontare.',
    qrUnsupported:'Questo contenuto QR esula dall’esercizio. Usa un semplice indirizzo HTTPS che termina in .example. La destinazione non è stata aperta.',
    faint:'Indirizzo sbiadito',
    unavailable:'Registro offline',
    askSource:'L’indirizzo è leggibile. Chi lo conferma?', askSourceText:'Scegli dove controllare l’indirizzo. Nell’esercizio solo il registro di prova può confermare a quale sito si riferisce la scheda.',
    sellerClaim:'Il venditore conferma il proprio indirizzo.', sellerClaimText:'L’indirizzo coincide con quello letto. Guarda chi ha pubblicato la pagina. Per un controllo indipendente serve l’elenco dell’autorità nazionale.',
    registryUnavailable:'Il registro non è disponibile.', registryUnavailableText:'L’indirizzo è leggibile, ma non abbiamo potuto controllare la scheda indipendente. Fermiamoci e riproviamo più tardi.',
    sellerButton:'Leggi la dichiarazione del venditore',registryButton:'Apri il registro di prova',
    officialButton:'Apri l’elenco ufficiale italiano',publisher:'Pubblicato su',sellerPage:'Dichiarazione del venditore · Simulazione',claimed:'Indirizzo dichiarato dal venditore',
    replySource:'Papà, il venditore dice di essere autorizzato. Prima di agire controlliamo la scheda nell’elenco ufficiale.',
    replyUnavailable:'Papà, ho letto l’indirizzo, ma il registro non era disponibile. Aspettiamo di poter controllare la scheda ufficiale.',
    extraViews:'Esamina l’immagine',inspectViews:'Guarda una copia più leggibile',inspectText:'Un modello allenato su schermate fittizie ha suggerito queste viste. Confrontale con l’originale prima di decidere.',
    originalView:'Originale',scaleView:'Ingrandita',contrastView:'Più contrasto',thresholdView:'Bianco e nero',
    familyReply:'Risposta per papà',copyReply:'Copia la risposta',copiedReply:'Risposta copiata.',
    manualCopy:'Il testo è selezionato. Usa il comando Copia del dispositivo.',
    trainingReply:'Esempio di esercitazione.',
    replyQr:(print,qr)=>`Papà, nell’immagine leggo ${print}, ma il QR porta a ${qr}. Fermiamoci e controlliamo il venditore nell’elenco ufficiale italiano.`,
    replyDiff:(record)=>`Papà, l’indirizzo mostrato è diverso da ${record}, quello del registro di prova. Fermiamoci e consultiamo l’elenco ufficiale.`,
    replyMatch:(record)=>`Papà, in questo esercizio l’indirizzo coincide con ${record}. Per un acquisto reale, controlla la scheda del venditore nell’elenco ufficiale italiano.`,
    replyStop:'Papà, da questa immagine non riesco a verificare il sito. Mandami il messaggio originale. Controlliamo prima l’elenco ufficiale.',
    decoding:'Apertura della nuova immagine…',empty:'Scegli un’altra immagine.',emptyPreview:'Nessuna immagine selezionata.',
    multiplePrinted:'Sono visibili più indirizzi web. Chiedi quale link è stato inoltrato e verifica un indirizzo alla volta.',
    title:'Controlla la schermata di una farmacia',intro:'Leggi il sito nell’immagine inoltrata, controlla dove porta il QR e confronta entrambi con una scheda fittizia.',
    imageLabel:'Immagine inoltrata',local:'SUL DISPOSITIVO',samples:'Prova un esempio',moreLabel:'Altri esempi',match:'Originale',changed:'Una lettera diversa',crop:'Ritagliata',
    editLabel:'Crea un esempio',domainLabel:'Sito fittizio che termina in .example',draw:'Crea immagine',
    fileLabel:'Scegli immagine',fileHint:'Usa un’immagine fittizia PNG, JPEG o WebP con l’indirizzo su una riga a sé.',
    stageLabel:'Verifica',ready:'Cosa controllerai',readyText:'Prima conferma l’indirizzo nell’immagine. Poi confrontalo con il sito nel QR e con la scheda di prova.',
    scan:'Leggi l’immagine',busy:'Lettura in corso…',loading:'Avvio del lettore sul dispositivo…',working:'Lettura dei pixel',confirm:'È quello che vedi nell’immagine?',
    confirmText:'Controlla la riga evidenziata, lettera per lettera. Prosegui solo se la trascrizione corrisponde all’immagine.',
    yes:'La trascrizione corrisponde',no:'La lettura è sbagliata',read:'Indirizzo letto nell’immagine',entry:'Indirizzo nel registro nazionale simulato',
    ref:'Scheda di prova · Farmacia Porto',matchTitle:'Gli indirizzi coincidono.',diffTitle:'Gli indirizzi sono diversi.',
    matchText:'L’immagine mostra il sito indicato nella scheda di prova di Farmacia Porto. Per un venditore reale, consulta il sito dell’autorità nazionale.',
    diffText:'La scheda di prova riguarda un altro sito. Suggerisci a papà di fermarsi e controllare il venditore nel registro nazionale ufficiale.',
    stop:'Gli elementi non bastano.',unclear:'Serve un solo indirizzo completo e leggibile su una riga a sé, con finale .example. Prova con un’immagine più nitida.',
    rejected:'Hai rilevato un errore di trascrizione. Riprova con un’immagine più chiara.',
    error:'Il lettore non ha concluso la verifica. Riprova o scegli un’immagine più piccola.',badFile:'Scegli un file PNG, JPEG o WebP valido, fino a 8 MB.',
    badDomain:'Usa un nome di sito fittizio che termini in .example, per esempio farmacia-porto.example.',
    retry:'Leggi di nuovo',guide:'Guida ufficiale UE alla verifica',privacy:'Schede fittizie. Le immagini restano in questa scheda del browser.',
    chat:'Chat di famiglia',dad:'Papà',msg:'Puoi controllare questa farmacia?',forward:'SITO INOLTRATO',cropLine:'Indirizzo fuori dal ritaglio',imageAlt:'Messaggio simulato con',externalAlt:'Screenshot di prova selezionato',custom:'Immagine personalizzata'
  }
};
const el = id => document.getElementById(id);
const picture = el('picture');
const ctx = picture.getContext('2d');
const original = document.createElement('canvas');
const record = practicePharmacy.address;
const hostname = trainingHostname;
let lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'it';
let sample = 'match', stage = 'ready', note = '', reason = '', address = '', box = null, progress = 0;
let qrEvidence = null;
let evidenceSource = null;
let inspection = null;
let custom = record, sequence = 0, resourcePromise;
const T = () => txt[lang];

function paintSample() {
  const t = T();
  original.width = 1000; original.height = 510;
  const g = original.getContext('2d');
  g.fillStyle='#edf3eb'; g.fillRect(0,0,1000,510);
  g.fillStyle='#0b5149'; g.fillRect(0,0,1000,94);
  g.fillStyle='#faffef'; g.font='bold 34px Arial'; g.fillText(t.chat,46,61);
  g.fillStyle='#fffefa'; g.fillRect(32,122,936,353);
  g.fillStyle='#34574d'; g.font='bold 27px Arial'; g.fillText(t.dad,65,176);
  g.fillStyle='#163a33'; g.font='40px Georgia'; g.fillText(t.msg,65,247);
  g.fillStyle='#527466'; g.font='bold 20px Arial'; g.fillText(t.forward,65,330);
  const value = sample === 'custom' ? custom : sample === 'changed' ? 'farmacia-porta.example' : record;
  g.font='bold 45px Arial'; g.fillStyle='#102e2b';
  if(sample==='crop') {g.fillStyle='#e0e6dd';g.fillRect(65,354,845,45);}
  else g.fillText(value,65,400,860);
  if(sample==='qr') paintTrainingQr(g,740,195,6);
  picture.setAttribute('aria-label',(sample==='qr'?t.qr+'. ':'')+t.imageAlt+' '+(sample==='crop'?t.cropLine:value));
}
function paintPreview() {
  picture.width=original.width;picture.height=original.height;ctx.drawImage(original,0,0);
  if(box) {
    ctx.strokeStyle='#146752';ctx.lineWidth=Math.max(3,original.width/220);
    ctx.strokeRect(box.x0-6,box.y0-6,box.x1-box.x0+12,box.y1-box.y0+12);
  }
}
function clearResult() {
  stage='ready';note='';reason='';address='';box=null;qrEvidence=null;evidenceSource=null;inspection=null;progress=0;
}
function chooseSample(key) {
  el('file').value='';
  if (key === 'faint') {
    void openImage(key, faintExample);
    return;
  }
  sequence++; sample=key;clearResult();paintSample();paintPreview();render();
}
function node(tag, text) {const n=document.createElement(tag);n.textContent=text;return n;}
function addButton(key, primary, fn) {
  const b=node('button',T()[key]);b.className=primary?'primary':'secondary';b.onclick=fn;el('ops').append(b);
}
function showAddress(key, value, comparison=null) {
  const slip=node('div','');slip.className='slip';slip.append(node('small',T()[key]));
  const code=node('code','');
  if(comparison && value!==comparison) {
    let first=0,end=0;
    while(first<Math.min(value.length,comparison.length)&&value[first]===comparison[first]) first++;
    while(end<Math.min(value.length,comparison.length)-first&&value[value.length-1-end]===comparison[comparison.length-1-end]) end++;
    const last=value.length-end;
    code.append(document.createTextNode(value.slice(0,first)),node('mark',value.slice(first,last)),document.createTextNode(value.slice(last)));
  } else code.textContent=value;
  slip.append(code);el('details').append(slip);
}
function showPixelCrop() {
  const crop=document.createElement('canvas');
  const left=Math.max(0,box.x0-8), top=Math.max(0,box.y0-8);
  crop.width=Math.min(original.width-left,box.x1-left+8);
  crop.height=Math.min(original.height-top,box.y1-top+8);
  crop.getContext('2d').drawImage(original,left,top,crop.width,crop.height,0,0,crop.width,crop.height);
  const caption=lang==='en'?'Original pixels':'Dettaglio originale';
  crop.setAttribute('role','img');crop.setAttribute('aria-label',caption);
  const frame=node('figure','');frame.className='pixel-crop';frame.append(node('figcaption',caption),crop);
  el('details').append(frame);
}
function showInspection() {
  const t = T();
  const panel = node('details', '');
  panel.className = 'image-inspection';
  panel.open = inspection.suggested;
  panel.append(node('summary', inspection.suggested ? t.inspectViews : t.extraViews), node('p', t.inspectText));
  const group = node('div', '');
  group.className = 'samples';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', t.inspectViews);
  const output = node('canvas', '');
  output.setAttribute('role', 'img');
  const viewport = node('div', '');
  viewport.className = 'inspection-viewport';
  viewport.tabIndex = 0;
  viewport.append(output);
  const methods = ['original', ...inspection.methods];
  const buttons = methods.map(method => {
    const button = node('button', t[method+'View']);
    button.type = 'button';
    button.addEventListener('click', () => pick(method));
    group.append(button);
    return button;
  });
  function pick(method) {
    const source = method === 'original' ? original : prepareOcrImage(original, method, inspection.description);
    output.width = source.width;
    output.height = source.height;
    output.getContext('2d').drawImage(source, 0, 0);
    output.setAttribute('aria-label', t[method+'View']);
    viewport.setAttribute('aria-label', t[method+'View']);
    viewport.classList.toggle('inspection-zoom', method === 'scale');
    viewport.scrollLeft = 0;
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(methods[index] === method)));
  }
  panel.addEventListener('toggle', () => {
    if (panel.open && !output.hasAttribute('aria-label')) pick('original');
  });
  panel.append(group, viewport);
  el('inspectionPanel').append(panel);
}

function showFamilyReply(resultTitle) {
  const t = T();
  const message = stage === 'stop' || resultTitle === 'insufficient' ? t.replyStop :
    resultTitle === 'qrMismatch' ? t.replyQr(address, qrEvidence.host) :
    resultTitle === 'sellerClaim' ? t.replySource :
    resultTitle === 'registryUnavailable' ? t.replyUnavailable :
    resultTitle === 'diffTitle' ? t.replyDiff(record) : t.replyMatch(record);
  const panel = node('details','');
  panel.className = 'family-reply';
  const input = node('textarea','');
  input.rows = 5;
  input.setAttribute('aria-label',t.familyReply);
  input.value = [t.trainingReply, message, el('directory').href].join('\n');
  const result = node('p','');
  result.setAttribute('role','status');
  const copy = node('button',t.copyReply);
  copy.type = 'button';
  copy.className = 'secondary';
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      result.textContent = t.copiedReply;
    } catch {
      input.focus();
      input.select();
      result.textContent = t.manualCopy;
    }
  };
  panel.append(node('summary',t.familyReply),input,copy,result);
  el('replyPanel').append(panel);
}
function render(focus=false) {
  const t=T(), busy=stage==='busy';
  document.documentElement.lang=lang;
  for(const id of ['title','intro','imageLabel','local','editLabel','domainLabel','draw','fileLabel','fileHint','moreLabel','stageLabel','guide','privacy'])el(id).textContent=t[id];
  el('samplegroup').textContent=t.samples;
  for(const b of document.querySelectorAll('[data-case]')){
    b.textContent=t[b.dataset.case];b.setAttribute('aria-pressed',String(sample===b.dataset.case));b.disabled=busy;
  }
  for(const id of ['it','en'])el(id).setAttribute('aria-pressed',String(id===lang));
  el('home').href='./palestra.html?lang='+lang;
  el('directory').textContent=lang==='en'?'Italy’s official seller directory':'Elenco ufficiale dei venditori in Italia';
  el('file').disabled=busy;el('draw').disabled=busy;el('domain').disabled=busy;
  document.querySelector('.viewer').classList.toggle('busy',busy);
  el(stage==='ready'?'readyOps':'readoutOps').append(el('ops'));
  el('details').replaceChildren();el('ops').replaceChildren();el('replyPanel').replaceChildren();el('inspectionPanel').replaceChildren();
  const hasQr=qrEvidence?.state==='read';
  const resultTitle=pharmacyEvidence({
    printed:address,qr:qrEvidence,source:evidenceSource,registryAvailable:sample!=='unavailable'
  });
  const resultText={
    insufficient:'unclear',askSource:'askSourceText',sellerClaim:'sellerClaimText',registryUnavailable:'registryUnavailableText',
    qrMismatch:'qrWarning',qrMatches:'qrAgrees',diffTitle:'diffText',matchTitle:'matchText'
  }[resultTitle];
  const emptyPreview = stage === 'decoding' || stage === 'empty';
  el('imageState').hidden = !emptyPreview;
  el('imageState').textContent = stage === 'decoding' ? t.decoding : t.emptyPreview;
  picture.parentElement.hidden = emptyPreview;
  const headings={decoding:'decoding',empty:'empty',ready:'ready',busy:'busy',confirm:'confirm',result:resultTitle==='insufficient'?'stop':resultTitle,stop:'stop'};
  const info={decoding:'',empty:'badFile',ready:'readyText',busy:'loading',confirm:'confirmText',result:resultText,stop:reason};
  el('stage').textContent=t[headings[stage]];el('info').textContent=t[info[stage]] || '';
  el('status').textContent=note?t[note]:busy&&progress?t.working+' '+progress+'%':'';
  if(stage==='confirm' && box)showPixelCrop();
  const hasEntry = evidenceSource==='registry' && sample!=='unavailable';
  if(stage==='confirm'||stage==='result')showAddress('read',address,hasEntry?record:null);
  if(hasQr && (stage==='result'||(stage==='stop'&&reason==='qrOnly')))showAddress('qrHost',qrEvidence.host,stage==='result'?address:null);

  if(stage==='ready'||stage==='stop')addButton(stage==='ready'?'scan':'retry',true,scan);
  if(stage==='confirm'){
    addButton('yes',true,()=>{stage='result';render(true)});
    addButton('no',false,()=>{stage='stop';reason='rejected';box=null;paintPreview();render(true)});
  }
  if(stage==='result') {
    if(!hasQr)el('details').append(node('small',t.noQr));
    if(resultTitle==='sellerClaim') {
      el('details').append(node('strong',t.sellerPage));
      showAddress('publisher',address);
      showAddress('claimed',address);
    }
    if(hasEntry) {
      el('details').append(node('strong',t.ref));
      showAddress('publisher',practicePharmacy.registry);
      showAddress('entry',record);
    }
    if(evidenceSource!=='registry' && resultTitle!=='insufficient') {
      addButton('registryButton',resultTitle==='askSource'||resultTitle==='sellerClaim',()=>{evidenceSource='registry';render(true);});
    }
    if(resultTitle==='askSource') {
      addButton('sellerButton',false,()=>{evidenceSource='seller';render(true);});
    }
    if(resultTitle!=='askSource') {
      const directory=node('a',t.officialButton);
      directory.className='official-action';
      directory.href=el('directory').href;
      directory.target='_blank';
      directory.rel='noopener';
      el('ops').append(directory);
    }
    addButton('retry',false,scan);
  }
  if(stage==='stop' && inspection)showInspection();
  if(stage==='stop'||(stage==='result'&&resultTitle!=='askSource'))showFamilyReply(resultTitle);

  if(focus)el('stage').focus();
}
function loadScript(src) {
  return new Promise((ok,fail)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=fail;document.head.append(s);});
}
function resources() {
  if(!resourcePromise) resourcePromise=Promise.all([loadScript('./ocr/reader.js'),loadScript('./ocr/offline.js')])
    .catch(err=>{resourcePromise=null;throw err});
  return resourcePromise;
}
function findAddress(data) {
  const lines=(data.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines));
  // Count all domain-like tokens, including other TLDs and low-confidence
  // lines, before narrowing the comparison to a single training hostname.
  const domainToken = /(?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,63}/gu;
  let candidate;
  for (const line of lines) {
    const domains = line.text.match(domainToken);
    if (!domains) continue;
    if (candidate || domains.length > 1) return {reason:'multiplePrinted'};
    candidate = line;
  }
  if (!candidate || candidate.confidence < 75) return null;
  const value = candidate.text.trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/$/,'');
  if (hostname.test(value)) return {value, box:candidate.bbox};
  // A legible address outside the exercise should never trigger recovery.
  if (/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(value)) return {reason:'unclear'};
  return null;
}
async function scan() {
  if(!['ready','stop','result'].includes(stage))return;
  const token=++sequence;
  clearResult();stage='busy';paintPreview();render(true);
  let worker,blobUrl,timer,expired=false;
  const run=async()=>{
    await resources();
    if(expired)return;
    const evidence=readQrEvidence(original);
    const {textImage,...summary}=evidence;
    qrEvidence=summary;
    if(evidence.state==='multiple'||evidence.state==='unsupported')return null;
    blobUrl=URL.createObjectURL(new Blob([offlineOcr.worker],{type:'text/javascript'}));
    const model=Uint8Array.from(atob(offlineOcr.model),c=>c.charCodeAt(0));
    worker=await Tesseract.createWorker([{code:'eng',data:model}],1,{
      workerPath:blobUrl,workerBlobURL:false,cacheMethod:'none',errorHandler:()=>{},
      logger:e=>{if(!expired&&token===sequence&&e.status==='recognizing text'){
        progress=Math.round(e.progress*100);el('status').textContent=T().working+' '+progress+'%';}}
    });
    if(expired){await worker.terminate();return;}
    await worker.setParameters({tessedit_pageseg_mode:'11'});
    const result=await worker.recognize(textImage,{}, {text:true,blocks:true});
    return findAddress(result.data);
  };
  try{
    const result=await Promise.race([run(),new Promise((_,fail)=>{timer=setTimeout(()=>fail(new Error('timeout')),60000)})]);
    if(token!==sequence)return;
    if(result?.value){address=result.value;box=result.box;stage='confirm';}
    else{
      stage='stop';
      const reasons={read:'qrOnly',multiple:'qrMultiple',unsupported:'qrUnsupported'};
      reason=result?.reason||reasons[qrEvidence?.state]||'unclear';
      if (!result && ['unclear','qrOnly'].includes(reason)) {
        const description = describeOcrImage(original);
        const earlierViews = chooseOcrViews(description, ocrRecoveryModel);
        const methods = earlierViews || chooseOcrViews(description, openOcrRecoveryModel);
        if (methods) inspection = {description, methods, suggested:!!earlierViews};
      }
    }
  }catch{if(token===sequence){stage='stop';reason='error';}}
  finally{
    expired=true;clearTimeout(timer);
    if(worker)await worker.terminate();
    if(blobUrl)URL.revokeObjectURL(blobUrl);
    if(token===sequence){paintPreview();render(true);}
  }
}
async function openImage(key, url, file) {
  const token = ++sequence;
  clearResult();
  sample = key;
  stage = 'decoding';
  original.width = picture.width = 1;
  original.height = picture.height = 1;
  picture.removeAttribute('aria-label');
  render();
  let objectUrl;
  try {
    if (file) {
      if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 8*1024*1024) {
        throw new Error('Unsupported training image');
      }
      url = objectUrl = URL.createObjectURL(file);
    }
    const image = new Image();
    image.src = url;
    await image.decode();
    if (token !== sequence) return;
    const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
    original.width = Math.max(1, Math.round(image.width * scale));
    original.height = Math.max(1, Math.round(image.height * scale));
    const ctx = original.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, original.width, original.height);
    ctx.drawImage(image, 0, 0, original.width, original.height);
    clearResult();
    picture.setAttribute('aria-label', key === 'faint' ? T().faint : T().externalAlt);
    paintPreview();
    render();
  } catch {
    if (token === sequence) {
      el('file').value = '';
      stage = 'empty';
      render(true);
    }
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}
for(const b of document.querySelectorAll('[data-case]'))b.onclick=()=>chooseSample(b.dataset.case);
for(const id of ['it','en'])el(id).onclick=()=>{lang=id;render();};
el('domain').value=record;
el('draw').onclick=()=>{const value=el('domain').value.trim().toLowerCase();if(!hostname.test(value)){note='badDomain';render();return;} custom=value;chooseSample('custom')};
el('file').onchange = () => {
  const file = el('file').files[0];
  if (file) void openImage('file', null, file);
};
picture.setAttribute('role','img');
const requestedSample = new URLSearchParams(location.search).get('case');
chooseSample(['qr','faint','unavailable'].includes(requestedSample) ? requestedSample : 'match');
