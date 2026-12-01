// Server-side check pipeline (used by the Telegram bot): the same rule engine and
// official data as the web page, plus the live site inspection.
import { createRequire } from 'node:module';
import { inspect as inspectSite } from './inspect.mjs';

const require = createRequire(import.meta.url);
export const engine = require('../dist/engine.js');
const data = name => require(`../dist/data/${name}.json`);
let cache = null;
export function officialData() {
  cache ||= { medicines: data('medicines'), sellers: data('sellers'), register: data('register'), geo: data('pharmacies-geo'), shortages: data('shortages') };
  return cache;
}

export async function checkFacts(facts, { inspect = inspectSite } = {}) {
  const { medicines, sellers, register } = officialData();
  const first = engine.analyse({ facts, medicines });
  const site = first.facts.shopDomains.find(d => !d.endsWith('.example'));
  if (site) {
    try {
      const live = await inspect(site);
      if (live.page?.fetched) live.page.vat = engine.findVat(live.page.text);
      facts = { ...facts, page: live.page, domainAge: live.domainAge };
    } catch {}
  }
  return engine.analyse({ facts, medicines, sellers, register });
}

const distanceKm = (a, b, c, d) => {
  const rad = x => x * Math.PI / 180;
  const h = Math.sin(rad(c - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(rad(d - b) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};
export function nearestPharmacies(lat, lon, n = 5) {
  return officialData().geo.rows
    .map(([plat, plon, name, address, comune, prov, cap]) => ({ lat: plat, lon: plon, name, address, comune, prov, cap, km: distanceKm(lat, lon, plat, plon) }))
    .sort((a, b) => a.km - b.km).slice(0, n);
}

export function shortageFor(name) {
  const key = String(name).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const hit = officialData().shortages.byName[key];
  return hit ? { start: hit[0][1], advice: hit[0][5], updated: officialData().shortages.updated } : null;
}

// "L'ho già comprato": check a pack that has arrived (AIC code, foreign market, mismatch).
let packs = null;
export function checkPackFacts(facts) {
  packs ||= data('packs');
  return engine.checkPack(facts, packs, officialData().medicines);
}
export function wantsPackCheck(text) {
  return engine.wantsPack(text, engine.analyse({ facts: { text }, medicines: officialData().medicines }));
}
