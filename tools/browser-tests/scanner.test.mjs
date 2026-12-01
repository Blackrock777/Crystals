// Run npm ci, then npm test in this directory. The browser is Playwright's Chromium when
// downloaded, else CHROME_PATH, else the Chrome, Edge or Brave installed on this machine.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './browser.mjs';

const app = new URL('../../dist/scanner.html?lang=en', import.meta.url);
let browser;
before(async () => { browser = await launch(); });
after(async () => { await browser?.close(); });

async function withScanner(run) {
  const page = await browser.newPage({viewport:{width:390,height:844},offline:true});
  try {
    await page.goto(app.href);
    await run(page);
  } finally { await page.close(); }
}

async function screenshotFile(page, lines) {
  const data = await page.evaluate(text => {
    const canvas = document.createElement('canvas');
    canvas.width = 1250;
    canvas.height = 400;
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0,0,canvas.width,canvas.height);
    g.fillStyle = '#111'; g.font = 'bold 40px Arial';
    text.forEach((line,i) => g.fillText(line,32,80+i*95));
    return canvas.toDataURL('image/png').split(',')[1];
  },lines);
  return {name:'example.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')};
}

async function selectExample(page, key) {
  if(['match','changed','crop','unavailable'].includes(key)) {
    const disclosure=page.locator('#moreExamples');
    if(!await disclosure.evaluate(el=>el.open))await disclosure.locator('summary').click();
  }
  await page.locator('[data-case="'+key+'"]').click();
}

async function openPracticeRegister(page) {
  await page.getByRole('button',{name:'Open the practice register',exact:true}).click();
}

async function confirmMatch(page) {
  await page.getByRole('button',{name:'Read the image',exact:true}).click();
  await page.getByRole('button',{name:'It matches the image',exact:true}).click();
  await openPracticeRegister(page);
  await page.getByRole('heading',{name:'The addresses match.',exact:true}).waitFor();
}

test('two different printed websites require clarification, even when only one is a training site', () =>
  withScanner(async page => {
    const file = await screenshotFile(page,['farmacia-porto.example','example.org']);
    await page.locator('#file').setInputFiles(file);
    await page.getByRole('button',{name:'Read the image',exact:true}).click();
    await page.getByText(/Several website addresses are visible/).waitFor();
    assert.equal(await page.locator('#details code').count(),0);
    await page.locator('#it').click();
    await page.getByText(/Sono visibili più indirizzi web/).waitFor();
  }));

test('a broken or unsupported replacement immediately retires the last match and permits recovery', () =>
  withScanner(async page => {
    for (const [name,mimeType] of [['broken.png','image/png'],['notes.txt','text/plain']]) {
      await confirmMatch(page);
      await page.locator('#file').setInputFiles({name,mimeType,buffer:Buffer.from('invalid')});
      await page.getByRole('heading',{name:'Choose another image.'}).waitFor();
      assert.equal(await page.locator('#details code, #ops button').count(),0);
      assert.equal(await page.locator('#picture').isVisible(),false);
      await selectExample(page,'match');
    }
    await confirmMatch(page);
  }));

test('a slow replacement cannot restore evidence after the learner picks another sample', () =>
  withScanner(async page => {
    await confirmMatch(page);
    await page.evaluate(() => {
      const decode=HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode=async function() {
        await decode.call(this);
        await new Promise(resolve=>{window.releaseImage=resolve;});
      };
    });
    await page.locator('#file').setInputFiles(await screenshotFile(page,['farmacia-porto.example']));
    await page.waitForFunction(()=>typeof window.releaseImage==='function');
    assert.equal(await page.locator('#details code, #ops button').count(),0);
    assert.equal(await page.locator('#picture').isVisible(),false);
    await selectExample(page,'changed');
    await page.evaluate(()=>window.releaseImage());
    await page.getByRole('button',{name:'Read the image',exact:true}).click();
    await page.getByRole('button',{name:'It matches the image',exact:true}).click();
    await openPracticeRegister(page);
    await page.getByRole('heading',{name:'One address differs.'}).waitFor();
    assert.equal(await page.locator('#details code').first().textContent(),'farmacia-porta.example');
  }));

test('the family reply follows the current evidence and can be copied', () =>
  withScanner(async page => {
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {value:{
        writeText:async text=>{window.testClipboard=text;}
      }});
    });
    await selectExample(page,'qr');
    await page.getByRole('button',{name:'Read the image',exact:true}).click();
    await page.getByRole('button',{name:'It matches the image',exact:true}).click();
    await page.getByRole('heading',{name:'The QR code points elsewhere.'}).waitFor();
    await openPracticeRegister(page);
    await page.getByRole('heading',{name:'The QR code points elsewhere.'}).waitFor();
    assert.ok((await page.locator('#details code').allTextContents()).includes('registro-farmacie.example'));
    await page.locator('.family-reply summary').click();
    const reply = page.getByRole('textbox',{name:'Reply to Dad'});
    const drafted = await reply.inputValue();
    assert.ok(drafted.startsWith('Training example.\nDad,'));
    assert.match(drafted,/farmacia-porto\.example.*farmacia-porta\.example/);
    assert.match(drafted,/https:\/\/www\.salute\.gov\.it\//);
    await reply.fill(drafted+'\nPlease call me.');
    await page.getByRole('button',{name:'Copy reply'}).click();
    await page.getByText('Reply copied.',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.testClipboard),drafted+'\nPlease call me.');
    await page.evaluate(() => {
      navigator.clipboard.writeText=async()=>{throw new Error('Clipboard unavailable');};
    });
    await page.getByRole('button',{name:'Copy reply'}).click();
    await page.getByText(/The reply is selected/).waitFor();
    assert.equal(await reply.evaluate(el=>el.selectionEnd-el.selectionStart),await reply.inputValue().then(text=>text.length));
    await selectExample(page,'crop');
    assert.equal(await page.locator('.family-reply').count(),0);
    await page.locator('#it').click();
    await page.getByRole('button',{name:'Leggi l’immagine',exact:true}).click();
    await page.getByRole('heading',{name:'Gli elementi non bastano.'}).waitFor();
    await page.locator('.family-reply summary').click();
    const uncertainty = await page.getByRole('textbox',{name:'Risposta per papà'}).inputValue();
    assert.match(uncertainty,/Mandami il messaggio originale/);
    assert.doesNotMatch(uncertainty,/farmacia-port[a-o]/);
  }));

test('the learned view reveals source pixels while the verdict stays inconclusive', () =>
  withScanner(async page => {
    await selectExample(page,'faint');
    await page.getByRole('button',{name:'Read the image',exact:true}).click();
    await page.getByRole('heading',{name:'There isn’t enough evidence.'}).waitFor();
    const inspection=page.locator('.image-inspection');
    await inspection.getByRole('img',{name:'Original',exact:true}).waitFor();
    const width = await inspection.locator('canvas').evaluate(canvas=>canvas.width);
    await inspection.getByRole('button',{name:'Enlarged',exact:true}).click();
    assert.ok(await inspection.locator('canvas').evaluate(canvas=>canvas.width) > width);
    await inspection.getByRole('button',{name:'Higher contrast',exact:true}).click();
    await inspection.getByRole('img',{name:'Higher contrast',exact:true}).waitFor();
    assert.equal(await page.locator('#details code').count(),0);
    assert.equal(await page.getByRole('button',{name:'It matches the image',exact:true}).count(),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    await selectExample(page,'match');
    assert.equal(await inspection.count(),0);
    await confirmMatch(page);
  }));

test('scan and input are beside the preview with less common examples under one disclosure', () =>
  withScanner(async page => {
    const action=page.getByRole('button',{name:'Read the image',exact:true});
    await action.waitFor();
    assert.equal(await page.locator('#readyOps button').count(),1);
    const box=await action.boundingBox();
    assert.ok(box.height>=44 && box.y+box.height<=844);
    assert.equal(await page.locator('[data-case=qr]').isVisible(),true);
    assert.equal(await page.locator('[data-case=faint]').isVisible(),true);
    assert.equal(await page.locator('[data-case=crop]').isVisible(),false);
    const disclosure=page.locator('#moreExamples summary');
    await disclosure.focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('[data-case=crop]').isVisible(),true);
  }));

test('the expanded model offers optional views without exposing an inferred address', () =>
  withScanner(async page => {
    const image = new URL('./fixtures/held-out-73.png',import.meta.url);
    const {fileURLToPath}=await import('node:url');
    await page.locator('#file').setInputFiles(fileURLToPath(image));
    await page.getByRole('button',{name:'Read the image',exact:true}).click();
    await page.getByRole('heading',{name:'There isn’t enough evidence.'}).waitFor();
    const panel=page.locator('.image-inspection');
    const disclosure=panel.getByText('Inspect image',{exact:true});
    assert.equal(await panel.evaluate(el=>el.open),false);
    await disclosure.focus();
    await page.keyboard.press('Enter');
    await panel.getByRole('button',{name:'Higher contrast',exact:true}).click();
    await panel.getByRole('img',{name:'Higher contrast',exact:true}).waitFor();
    assert.equal(await page.locator('#details code').count(),0);
    await page.getByRole('heading',{name:'There isn’t enough evidence.'}).waitFor();
  }));

test('a seller’s matching claim changes the explanation but cannot confirm the address', () =>
  withScanner(async page => {
    await page.getByRole('button',{name:'Read the image',exact:true}).click();
    await page.getByRole('button',{name:'It matches the image',exact:true}).click();
    await page.getByRole('heading',{name:'The address is readable. Who confirms it?'}).waitFor();
    assert.equal(await page.locator('.family-reply').count(),0);
    await page.getByRole('button',{name:'Read the seller’s claim'}).click();
    await page.getByRole('heading',{name:'The seller confirms its own address.'}).waitFor();
    assert.equal(await page.getByRole('heading',{name:'The addresses match.'}).count(),0);
    const claims=await page.locator('#details code').allTextContents();
    assert.deepEqual(claims,Array(3).fill('farmacia-porto.example'));
    await page.locator('.family-reply summary').click();
    assert.match(await page.getByRole('textbox',{name:'Reply to Dad'}).inputValue(),/need the independent entry/);
    await openPracticeRegister(page);
    await page.getByRole('heading',{name:'The addresses match.'}).waitFor();
    assert.ok((await page.locator('#details code').allTextContents()).includes('registro-farmacie.example'));
  }));

test('an unavailable independent entry extracts an address and advises waiting in both languages', () =>
  withScanner(async page => {
    await selectExample(page,'unavailable');
    await page.getByRole('button',{name:'Read the image',exact:true}).click();
    await page.getByRole('button',{name:'It matches the image',exact:true}).click();
    await openPracticeRegister(page);
    await page.getByRole('heading',{name:'The register is unavailable.'}).waitFor();
    assert.deepEqual(await page.locator('#details code').allTextContents(),['farmacia-porto.example']);
    const link=page.getByRole('link',{name:'Open Italy’s official directory'});
    assert.match(await link.getAttribute('href'),/^https:\/\/www\.salute\.gov\.it\//);
    await page.locator('#it').click();
    await page.getByRole('heading',{name:'Il registro non è disponibile.'}).waitFor();
    await page.locator('.family-reply summary').click();
    assert.match(await page.getByRole('textbox',{name:'Risposta per papà'}).inputValue(),/Aspettiamo/);
  }));
