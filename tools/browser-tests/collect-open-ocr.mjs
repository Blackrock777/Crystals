import { launch } from './browser.mjs';
import { writeFile } from 'node:fs/promises';
import { drawOpenFixture } from './ocr-fixtures-open.mjs';
import { loadOpenData } from './open-data.mjs';

const out=process.argv[2];
if(!out)throw new Error('Pass a path for the collected observations.');
const app=new URL('../../dist/scanner.html?lang=en',import.meta.url);
const data=await loadOpenData();
const browser=await launch();
try {
  const splits = Object.entries({train:200,validation:80,test:120});
  const collected=await Promise.all(splits.map(async ([split,count])=>{
    const page=await browser.newPage({offline:true});
    await page.goto(app.href);
    const rows=await page.evaluate(async ({split,count,fixture,data})=>{
      const draw=(0,eval)('('+fixture+')');
      await Promise.all(data.fonts.map(async ([name,encoded])=>{
        const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
        const face=new FontFace(name,bytes,{weight:'100 900'});
        document.fonts.add(await face.load());
      }));
      await resources();
      const blob=URL.createObjectURL(new Blob([offlineOcr.worker],{type:'text/javascript'}));
      const model=Uint8Array.from(atob(offlineOcr.model),c=>c.charCodeAt(0));
      const worker=await Tesseract.createWorker([{code:'eng',data:model}],1,{
        workerPath:blob,workerBlobURL:false,cacheMethod:'none',errorHandler:()=>{}
      });
      try {
        await worker.setParameters({tessedit_pageseg_mode:'11'});
        const rows=[];
        for(let index=0;index<count;index++) {
          const {canvas,category,expected}=await draw(split,index,data.fonts.map(([name])=>name),data.words);
          const description=describeOcrImage(canvas);
          const observations={};
          for (const method of ['original',...recoveryMethods]) {
            const image=method==='original'?canvas:prepareOcrImage(canvas,method,description);
            const result=findAddress((await worker.recognize(image,{}, {text:true,blocks:true})).data);
            observations[method]=result?.value||result?.reason||null;
          }
          rows.push({split,index,category,expected,features:description.features,observations});
        }
        return rows;
      } finally {await worker.terminate();URL.revokeObjectURL(blob);}
    },{split,count,fixture:drawOpenFixture.toString(),data:data[split]});
    await page.close();
    await writeFile(out+'.'+split,JSON.stringify(rows));
    console.log(split,rows.length);
    return rows;
  }));
  await writeFile(out,JSON.stringify(collected.flat(),null,2));
} finally {await browser.close();}
