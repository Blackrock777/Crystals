import { launch } from './browser.mjs';
import { writeFile } from 'node:fs/promises';
import { drawTrainingImage } from './ocr-fixtures.mjs';

const app = new URL('../../dist/scanner.html?lang=en',import.meta.url);
const counts = {train:108, validation:54,test:72};
const root = process.argv[2];
if(!root) throw new Error('Pass a path for the collected JSON.');
const browser = await launch();
try {
  const rows = [];
  for (const [split,count] of Object.entries(counts)) {
    const page = await browser.newPage({offline:true});
    await page.goto(app.href);
    const collection = await page.evaluate(async ({split,count,fixture}) => {
      const draw = (0,eval)('('+fixture+')');
      await resources();
      const blob = URL.createObjectURL(new Blob([offlineOcr.worker],{type:'text/javascript'}));
      const model = Uint8Array.from(atob(offlineOcr.model),c=>c.charCodeAt(0));
      const worker = await Tesseract.createWorker([{code:'eng',data:model}],1,{
        workerPath:blob, workerBlobURL:false, cacheMethod:'none', errorHandler:()=>{}
      });
      try {
        await worker.setParameters({tessedit_pageseg_mode:'11'});
        const rows = [];
        for(let index=0;index<count;index++) {
          const names = {train:['cedro','salice','verde'],validation:['zircone','giglio','rovere'],test:['quercia','perla','fonte']};
          const name = names[split][Math.floor(index/3)%3] + index.toString(36);
          const target = index%9===0 ? null : 'farmacia-'+name+'.example';
          const expected = index%9===1 ? null : target;
          const canvas = draw(split,index,target);
          const description = describeOcrImage(canvas);
          const observations = {};
          for (const method of ['original',...recoveryMethods]) {
            const input = method==='original'?canvas:prepareOcrImage(canvas,method,description);
            const result = findAddress((await worker.recognize(input,{}, {text:true,blocks:true})).data);
            observations[method] = result?.value || result?.reason || null;
          }
          rows.push({split,index,expected,features:description.features,observations});
        }
        return rows;
      } finally { await worker.terminate(); URL.revokeObjectURL(blob); }
    },{split,count,fixture:drawTrainingImage.toString()});
    rows.push(...collection);
    await page.close();
    await writeFile(root,JSON.stringify(rows,null,2));
    console.log(split,collection.length);
  }
} finally { await browser.close(); }
