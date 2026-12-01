// Live checks on a seller's website: the EU common logo link, VAT number and page
// text, plus the domain's registration date from the public RDAP registry.
//
// Fetching a URL a user typed is a server-side request forgery risk, so every hop:
//  - accepts only http/https on the default ports,
//  - resolves the hostname once, refuses private, loopback, link-local and other
//    non-public addresses, and connects to that exact address (no DNS rebinding),
//  - follows at most 3 redirects, re-checking each,
//  - stops after 8 seconds and 1.5 MB.
import { lookup } from 'node:dns/promises';
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import suffixes from '../dist/vendor/tldts-7.6.3.umd.js';

const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 8000;

function ipv4Private(ip) {
  const [a, b] = ip.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
    (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
}

export function isPublicAddress(ip) {
  if (net.isIPv4(ip)) return !ipv4Private(ip);
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return !ipv4Private(mapped[1]);
    return !(v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') ||
      v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb') ||
      v.startsWith('ff') || v.startsWith('2001:db8') || v.startsWith('64:ff9b'));
  }
  return false;
}

export function normaliseUrl(input) {
  let value = String(input || '').trim();
  if (!/^https?:\/\//i.test(value)) value = 'https://' + value;
  let url;
  try { url = new URL(value); } catch { return null; }
  if (!['http:', 'https:'].includes(url.protocol)) return null;
  if (url.username || url.password) return null;
  if (url.port && !['80', '443'].includes(url.port)) return null;
  if (!/^[a-z0-9.-]+\.[a-z]{2,24}$/i.test(url.hostname)) return null; // no raw IPs, no single labels
  return url;
}

async function resolvePublic(hostname) {
  const addresses = await lookup(hostname, { all: true, verbatim: true });
  const safe = addresses.filter(a => isPublicAddress(a.address));
  if (!safe.length || safe.length !== addresses.length) throw new Error('blocked-address');
  return safe[0];
}

export function requestOnce(url, address) {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === 'https:' ? https : http;
    const req = lib.request({
      protocol: url.protocol, hostname: url.hostname, port: url.port || undefined,
      path: url.pathname + url.search, method: 'GET', servername: url.hostname,
      // Pinned to the address checked above. Node asks for a list when happy-eyeballs
      // (autoSelectFamily, on by default) is active, and for one address otherwise.
      lookup: (_h, opts, cb) => (opts && opts.all) ? cb(null, [{ address: address.address, family: address.family }]) : cb(null, address.address, address.family),
      headers: { 'user-agent': 'SecondoClic-Verifier/1.0 (+consumer safety check)', accept: 'text/html,application/xhtml+xml', 'accept-language': 'it,en;q=0.8' },
      timeout: TIMEOUT_MS
    }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return resolve({ redirect: new URL(res.headers.location, url).href });
      }
      const type = String(res.headers['content-type'] || '');
      if (!/text\/html|application\/xhtml/i.test(type)) { res.resume(); return resolve({ status: res.statusCode, html: '' }); }
      let size = 0; const chunks = [];
      res.on('data', chunk => {
        size += chunk.length;
        if (size > MAX_BYTES) { req.destroy(); resolve({ status: res.statusCode, html: Buffer.concat(chunks).toString('utf8') }); }
        else chunks.push(chunk);
      });
      res.on('end', () => resolve({ status: res.statusCode, html: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end();
  });
}

export async function fetchPage(input) {
  let url = normaliseUrl(input);
  if (!url) throw new Error('bad-url');
  for (let hop = 0; hop <= 3; hop++) {
    const address = await resolvePublic(url.hostname);
    const result = await requestOnce(url, address);
    if (!result.redirect) return { url: url.href, host: url.hostname.replace(/^www\./, ''), ...result };
    url = normaliseUrl(result.redirect);
    if (!url) throw new Error('bad-redirect');
  }
  throw new Error('too-many-redirects');
}

const decode = s => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));

// Finds the EU common logo link. The genuine logo links to the seller's entry on
// salute.gov.it; fakes often link back to the shop or nowhere.
export function analyseHtml(html, baseUrl) {
  const base = new URL(baseUrl);
  const anchors = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map(m => {
    const href = (m[1].match(/\bhref\s*=\s*["']([^"']+)["']/i) || [])[1];
    let abs = null;
    try { abs = href ? new URL(decode(href), base) : null; } catch {}
    return { abs, inner: m[2], attrs: m[1] };
  }).filter(a => a.abs && /^https?:$/.test(a.abs.protocol));
  const ministry = anchors.find(a => /(^|\.)salute\.gov\.it$/i.test(a.abs.hostname) &&
    (/<img|<svg|logo|commercio|vendita|elenco|farmaci/i.test(a.inner + a.attrs + a.abs.pathname + a.abs.search)));
  const logoLike = /logo[\s_-]*(comune|ue|eu|europeo|ministero|farmac\w*|vendita)|common[\s_-]*logo|bollino|logo_?min|eu[\s_-]?logo|salute\.gov/i;
  const imgLogo = anchors.find(a => /<img|<svg/i.test(a.inner) && logoLike.test(a.inner + a.attrs));
  const logo = ministry || imgLogo || null;
  const text = decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const title = decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').trim().slice(0, 140);
  return {
    title,
    logoHref: logo ? logo.abs.href : null,
    logoHost: logo ? logo.abs.hostname.toLowerCase() : null,
    sellsMedicines: /carrello|aggiungi|acquista|add to (cart|basket)|buy now/i.test(text) && /farmac|medicin|pharm|compress|capsul/i.test(text),
    // Keep the start and the end: the VAT number and the logo usually live in the footer.
    text: text.length > 20000 ? text.slice(0, 12000) + ' … ' + text.slice(-8000) : text
  };
}

// Registration date from RDAP. The registry for each TLD comes from IANA's official RDAP
// bootstrap file (cached); known registries and rdap.org are fallbacks.
const RDAP = {
  it: 'https://rdap.nic.it/',
  com: 'https://rdap.verisign.com/com/v1/',
  net: 'https://rdap.verisign.com/net/v1/'
};
let bootstrap = null;
async function rdapBases(tld, fetchImpl) {
  if (!bootstrap) {
    bootstrap = fetchImpl('https://data.iana.org/rdap/dns.json', { headers: { accept: 'application/json' } })
      .then(r => r.ok ? r.json() : null).then(j => {
        const map = {};
        for (const [tlds, urls] of j?.services || []) for (const t of tlds) map[t] = urls.find(u => u.startsWith('https')) || urls[0];
        return map;
      }).catch(() => ({}));
  }
  const map = await bootstrap;
  return [...new Set([map[tld], RDAP[tld], 'https://rdap.org/'].filter(Boolean))];
}
export function resetRdapBootstrap() { bootstrap = null; }

export async function domainAge(host, fetchImpl = fetch) {
  const domain = suffixes.getDomain(host);
  if (!domain) return { domain: null, days: null, error: 'not-registrable' };
  if (suffixes.getDomain(host, { allowPrivateDomains: true }) !== domain) {
    return { domain, days: null, error: 'shared-hosting' };
  }
  const tld = domain.split('.').pop();
  let last = { domain, days: null, error: 'network' };
  for (const base of await rdapBases(tld, fetchImpl)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetchImpl(base.replace(/\/?$/, '/') + 'domain/' + encodeURIComponent(domain), {
        headers: { accept: 'application/rdap+json, application/json', 'user-agent': 'SecondoClic-Verifier/1.0 (+consumer safety check)' }, signal: controller.signal });
      if (!res.ok) { last = { domain, days: null, status: res.status }; continue; }
      const json = await res.json();
      const event = (json.events || []).find(e => e.eventAction === 'registration');
      if (!event?.eventDate) { last = { domain, days: null, error: 'no-registration-date' }; continue; }
      const days = Math.floor((Date.now() - new Date(event.eventDate).getTime()) / 86_400_000);
      return { domain, created: event.eventDate.slice(0, 10), days: Number.isFinite(days) ? days : null };
    } catch (error) {
      last = { domain, days: null, error: error.name === 'AbortError' ? 'timeout' : 'network' };
    } finally {
      clearTimeout(timer);
    }
  }
  return last;
}

export async function inspect(input) {
  const url = normaliseUrl(input);
  if (!url) throw new Error('bad-url');
  const [page, age] = await Promise.all([
    fetchPage(url.href).then(p => {
      const blocked = p.status >= 400 || /just a moment|attention required|access denied/i.test((p.html.match(/<title[^>]*>([^<]*)/i) || [])[1] || '');
      if (blocked) return { fetched: false, host: p.host, status: p.status, error: 'blocked-by-site' };
      return { fetched: true, host: p.host, status: p.status, ...analyseHtml(p.html, p.url) };
    })
      .catch(error => ({ fetched: false, host: url.hostname.replace(/^www\./, ''), error: error.message === 'blocked-address' ? 'blocked' : 'unreachable', reason: String(error.code || error.message).slice(0, 60) })),
    domainAge(url.hostname)
  ]);
  return { page, domainAge: age };
}
