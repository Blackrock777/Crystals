// Free screenshot reading on our own server: Tesseract (tesseract.js 7.0.0) with the
// English model already bundled for the website (dist/ocr/offline.js). No account, no
// API key, no network, and the image never leaves the server.
//
// It reads text only; dist/engine.js extracts sites, medicines, VAT numbers and phrases
// from that text and decides, exactly as for a pasted message.
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createWorker } from 'tesseract.js';

const here = dirname(fileURLToPath(import.meta.url));
const IDLE_MS = 5 * 60_000;   // free the memory after 5 idle minutes (small free instances)
const TIMEOUT_MS = 60_000;

const MODEL_DIR = join(tmpdir(), 'secondo-clic-ocr');
let modelReady = null, worker = null, starting = null, idleTimer = null, queue = Promise.resolve();

// Writes the bundled model (gzipped eng.traineddata) to a local folder once.
function prepareModel() {
  modelReady ||= (async () => {
    const file = join(MODEL_DIR, 'eng.traineddata.gz');
    try { if ((await stat(file)).size > 1_000_000) return MODEL_DIR; } catch {}
    const src = await readFile(join(here, '..', 'dist', 'ocr', 'offline.js'), 'utf8');
    const json = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
    await mkdir(MODEL_DIR, { recursive: true });
    await writeFile(file, Buffer.from(json.model, 'base64'));
    return MODEL_DIR;
  })().catch(error => { modelReady = null; throw error; });
  return modelReady;
}

async function getWorker() {
  if (worker) return worker;
  starting ||= (async () => {
    const langPath = await prepareModel();
    const w = await createWorker('eng', 1, { langPath, gzip: true, cacheMethod: 'none', logger: () => {}, errorHandler: () => {} });
    await w.setParameters({ tessedit_pageseg_mode: '11', user_defined_dpi: '300' });   // sparse text: chats, ads, shop pages
    worker = w;
    return w;
  })().finally(() => { starting = null; });
  return starting;
}

function scheduleIdleStop() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { const w = worker; worker = null; w?.terminate().catch(() => {}); }, IDLE_MS);
  idleTimer.unref?.();
}

// image: Buffer (PNG or JPEG). Returns the text read. One image at a time.
export function readText(image) {
  const job = queue.then(async () => {
    const w = await getWorker();
    let timer;
    try {
      const result = await Promise.race([
        w.recognize(image),
        new Promise((_, fail) => { timer = setTimeout(() => fail(new Error('ocr-timeout')), TIMEOUT_MS); })
      ]);
      return (result.data.text || '').replace(/[ \t]+\n/g, '\n').trim();
    } finally {
      clearTimeout(timer);
      scheduleIdleStop();
    }
  });
  queue = job.catch(() => {});
  return job;
}

// Same shape as the AI readers: facts for dist/engine.js.
export async function readFactsOnServer({ data }) {
  const text = await readText(Buffer.from(data, 'base64'));
  return { transcript: text.slice(0, 4000), domains: [], products: [], phrases: {}, vat: [], channel: 'unknown', reader: 'ocr' };
}

export async function stopOcr() {
  clearTimeout(idleTimer);
  const w = worker; worker = null;
  await w?.terminate();
}
