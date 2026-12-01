// Run npm ci in this directory, then node bundle.mjs. The generated data script
// also loads from file://, so the exhibition can run without a server or CDN.
import { readFile, writeFile, copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const deps = process.env.OCR_DEPENDENCIES || path.join(here, 'node_modules');
const out = path.resolve(here, '../../dist/ocr');
const read = name => readFile(path.join(deps, name));
await mkdir(out, {recursive:true});
const core = await read('tesseract.js-core/tesseract-core-lstm.wasm.js');
const upstreamWorker = (await read('tesseract.js/dist/worker.min.js')).toString();
// v7 initialize() uses a supplied model's bytes as its language name.
// Only patch the exact pinned expression; recheck upstream on upgrades.
const original = 'a.map((function(t){return"string"==typeof t?t:t.data})).join("+")';
if (upstreamWorker.split(original).length !== 2) throw new Error('Review upstream model initialization before bundling.');
const worker = upstreamWorker.replace(original, original.replace('t.data', 't.code'));
const model = await read('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz');
await writeFile(path.join(out, 'offline.js'), 'const offlineOcr = ' + JSON.stringify({
  worker: core.toString() + '\n;' + worker.toString(),
  model: model.toString('base64')
}) + ';\n');
for (const [source, dest] of [
  ['tesseract.js/dist/tesseract.min.js','reader.js'],
  ['tesseract.js/LICENSE.md','TESSERACT-LICENSE.txt'],
  ['tesseract.js-core/LICENSE','CORE-LICENSE.txt'],
  ['tesseract.js/dist/tesseract.min.js.LICENSE.txt','tesseract.min.js.LICENSE.txt'],
  ['tesseract.js/dist/worker.min.js.LICENSE.txt','worker.min.js.LICENSE.txt']
]) await copyFile(path.join(deps,source),path.join(out,dest));
