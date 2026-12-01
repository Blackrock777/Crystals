// Secondo Clic server: serves dist/ and adds the checks a static page cannot do.
//
//   node server/server.mjs                                  # http://localhost:8080
//
//   GET  /api/status         which live features are on
//   POST /api/extract        {image: base64, mediaType, note?} -> facts read by the AI reader
//   POST /api/ocr            {image: base64, mediaType} -> text read by our own server OCR
//   POST /api/inspect        {url} -> EU logo link, VAT and text on the page, domain age
//   POST /api/telegram/hook  Telegram webhook (when TELEGRAM_BOT_TOKEN is set)
//
// Environment: ANTHROPIC_API_KEY (Claude) or OPENROUTER_API_KEY + OPENROUTER_MODEL
// (free models) for screenshot reading; TELEGRAM_BOT_TOKEN for the bot. Without an AI
// key the web page reads screenshots on the device; without this server at all, link
// and text checks still work.
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, extname, dirname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { ExtractionError } from './extract.mjs';
import { createReader } from './reader.mjs';
import { inspect } from './inspect.mjs';
import { checkFacts, nearestPharmacies, shortageFor, checkPackFacts, wantsPackCheck } from './check.mjs';
import { createTelegramBot } from './telegram.mjs';
import { readFactsOnServer } from './ocr.mjs';
import { createLimiter } from './limits.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', 'dist');
const engine = createRequire(import.meta.url)('../dist/engine.js');
const PORT = Number(process.env.PORT || 8080);
const reader = createReader();
const publicUrl = process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL || '';

// Screenshots in the bot: the AI reader when configured (falling back on error), otherwise
// our own server-side OCR, which needs no account or key.
const readScreenshot = async input => {
  if (reader.read) {
    try { return await reader.read(input); } catch (error) { console.warn('AI reading failed, using server OCR: ' + error.message); }
  }
  return readFactsOnServer(input);
};

const bot = process.env.TELEGRAM_BOT_TOKEN ? createTelegramBot({
  token: process.env.TELEGRAM_BOT_TOKEN,
  check: checkFacts,
  read: readScreenshot,
  nearest: nearestPharmacies,
  shortageFor,
  checkPack: checkPackFacts,
  wantsPack: wantsPackCheck,
  webUrl: publicUrl ? new URL('/checker.html', publicUrl).href : undefined
}) : null;

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.m4a': 'audio/mp4',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon'
};
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

// Enable forwarded addressing only behind an ingress that appends the trusted client address.
const { allowed, clientIp } = createLimiter({ trustProxy: process.env.RENDER === 'true' || process.env.VERCEL === '1' || process.env.TRUST_PROXY === '1' });

function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, {
    'content-type': typeof body === 'object' && !Buffer.isBuffer(body) ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
    'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...headers
  });
  res.end(data);
}

function readJson(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('too-large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new Error('bad-json')); } });
    req.on('error', reject);
  });
}

const gzipCache = new Map();
async function serveStatic(req, res) {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(root, path.endsWith('/') ? path + 'index.html' : path));
  if (!file.startsWith(root + sep)) return send(res, 403, 'Forbidden');
  try {
    const info = await stat(file);
    if (!info.isFile()) return send(res, 404, 'Not found');
    const type = TYPES[extname(file)] || 'application/octet-stream';
    const headers = { 'content-type': type, 'x-content-type-options': 'nosniff', vary: 'accept-encoding',
      'cache-control': /\/data\//.test(file) ? 'public, max-age=3600' : 'no-cache' };
    // Text files are gzipped once and kept in memory (the data files shrink ~6x).
    if (/^(text|application\/(json|manifest))/.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      let hit = gzipCache.get(file);
      if (!hit || hit.mtime !== info.mtimeMs) gzipCache.set(file, hit = { mtime: info.mtimeMs, body: gzipSync(await readFile(file)) });
      res.writeHead(200, { ...headers, 'content-encoding': 'gzip' });
      return res.end(req.method === 'HEAD' ? undefined : hit.body);
    }
    res.writeHead(200, headers);
    res.end(await readFile(file));
  } catch {
    send(res, 404, 'Not found');
  }
}

export async function handleRequest(req, res) {
  const ip = clientIp(req);
  const path = new URL(req.url, 'http://x').pathname;
  try {
    if (path === '/api/status' && req.method === 'GET') {
      // Include the deployed commit so /api/status can confirm a rollout.
      return send(res, 200, { ai: Boolean(reader.read), provider: reader.provider, model: reader.model, serverOcr: true, inspect: true, observatory: false, telegram: Boolean(bot),
        version: (process.env.RENDER_GIT_COMMIT || process.env.VERCEL_GIT_COMMIT_SHA || process.env.SOURCE_VERSION || '').slice(0, 7) || null });
    }
    if (path === '/api/extract' && req.method === 'POST') {
      if (!reader.read) return send(res, 503, { error: 'config', message: 'Screenshot reading by AI is not configured on this server.' });
      if (!allowed(ip, 'x', 30)) return send(res, 429, { error: 'busy', message: 'Too many screenshots. Wait a few minutes.' });
      const body = await readJson(req, 7_000_000);
      if (!IMAGE_TYPES.has(body.mediaType) || typeof body.image !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(body.image.slice(0, 200))) {
        return send(res, 400, { error: 'image', message: 'Send a PNG, JPEG, WebP or GIF screenshot.' });
      }
      const facts = await reader.read({ data: body.image, mediaType: body.mediaType, note: typeof body.note === 'string' ? body.note : '' });
      return send(res, 200, { facts, provider: reader.provider, model: reader.model });
    }
    if (path === '/api/ocr' && req.method === 'POST') {
      if (!allowed(ip, 'r', 40)) return send(res, 429, { error: 'busy', message: 'Too many screenshots. Wait a few minutes.' });
      const body = await readJson(req, 7_000_000);
      if (!IMAGE_TYPES.has(body.mediaType) || typeof body.image !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(body.image.slice(0, 200))) {
        return send(res, 400, { error: 'image', message: 'Send a PNG, JPEG, WebP or GIF screenshot.' });
      }
      const facts = await readFactsOnServer({ data: body.image, mediaType: body.mediaType });
      return send(res, 200, { facts, provider: 'ocr' });
    }
    if (path === '/api/inspect' && req.method === 'POST') {
      if (!allowed(ip, 'i', 60)) return send(res, 429, { error: 'busy', message: 'Too many checks. Wait a few minutes.' });
      const body = await readJson(req, 4000);
      const result = await inspect(String(body.url || ''));
      if (result.page.fetched) result.page.vat = engine.findVat(result.page.text);
      return send(res, 200, result);
    }
    if (bot && path === bot.webhookPath && req.method === 'POST') {
      if (!bot.verify(req.headers['x-telegram-bot-api-secret-token'])) return send(res, 403, { error: 'forbidden' });
      const update = await readJson(req, 1_000_000);
      if (process.env.VERCEL === '1') {
        // A function can be suspended after replying, so finish the webhook in this request.
        await bot.handleUpdate(update);
        return send(res, 200, { ok: true });
      }
      send(res, 200, { ok: true });           // answer Telegram at once, then work
      bot.handleUpdate(update);
      return;
    }
    if (path.startsWith('/api/')) return send(res, 404, { error: 'not-found' });
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    return serveStatic(req, res);
  } catch (error) {
    if (error instanceof ExtractionError) return send(res, error.code === 'busy' ? 429 : 502, { error: error.code, message: error.message });
    if (error.message === 'too-large') return send(res, 413, { error: 'image', message: 'The screenshot is too large (max 5 MB).' });
    if (error.message === 'bad-url') return send(res, 400, { error: 'url', message: 'That is not a valid website address.' });
    if (error.message === 'bad-json') return send(res, 400, { error: 'request', message: 'Invalid request.' });
    console.error(error);
    return send(res, 500, { error: 'server', message: 'Something went wrong.' });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  http.createServer(handleRequest).listen(PORT, () => {
    console.log(`Secondo Clic on http://localhost:${PORT} · screenshots: ${reader.provider ? reader.provider + ' (' + reader.model + '), server OCR as fallback' : 'server OCR (no outside service)'} · Telegram: ${bot ? 'on' : 'off'}`);
    if (!bot) return;
    const mode = process.env.TELEGRAM_MODE || (publicUrl ? 'webhook' : 'polling');
    (mode === 'webhook' ? bot.startWebhook(publicUrl) : bot.startPolling()).catch(error => console.error('Telegram bot not started: ' + error.message));
  });
}
