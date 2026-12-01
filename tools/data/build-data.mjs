// Builds the official-data snapshots the checker reads in the browser.
//
//   node tools/data/build-data.mjs            # download and rebuild dist/data/*.json
//   node tools/data/build-data.mjs --cache D  # reuse/keep the raw downloads in folder D
//   node tools/data/build-data.mjs --only-medicines  # rebuild only dist/data/medicines.json
//
// Sources (open data, Italian Open Data Licence 2.0):
//   AIFA  · Banca dati farmaci, confezioni con regime di fornitura
//   Ministero della Salute · dati.salute.gov.it, datasets "farmacie" and "parafarmacie"
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'dist', 'data');
const cacheArg = process.argv.indexOf('--cache');
const cache = cacheArg > 0 ? process.argv[cacheArg + 1] : null;

const AIFA_URL = 'https://drive.aifa.gov.it/farmaci/confezioni_fornitura.csv';
const PORTAL = 'https://www.dati.salute.gov.it';
const DATASETS = { farmacia: '/it/dataset/farmacie/', parafarmacia: '/it/dataset/parafarmacie/' };

async function download(url, name, encoding = 'utf-8') {
  if (cache) {
    const file = join(cache, name);
    try { if ((await stat(file)).size > 0) return readFile(file, 'utf8'); } catch {}
  }
  const response = await fetch(url, { headers: { 'user-agent': 'secondo-clic-data-build' } });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  const text = new TextDecoder(encoding).decode(await response.arrayBuffer());
  if (cache) { await mkdir(cache, { recursive: true }); await writeFile(join(cache, name), text); }
  return text;
}

// Semicolon CSV with optional double quotes (RFC 4180 style escaping).
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ';') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return body.map(values => Object.fromEntries(header.map((key, i) => [key.trim(), (values[i] ?? '').trim()])));
}

// AIFA "FORNITURA" text -> compact dispensing class.
//   otc  da banco                     (may be sold online by authorised sellers)
//   sop  senza ricetta, non da banco  (may be sold online by authorised sellers)
//   rx   ricetta (RR / RNR)
//   rxl  ricetta limitativa / specialist / hospital
//   rxs  ricetta speciale (stupefacenti)
function dispensing(text) {
  const t = text.toLowerCase();
  if (!t || t === 'n.d.') return null;
  if (t.startsWith('medicinali non soggetti') && t.includes('da banco') && !t.includes('non da banco')) return 'otc';
  if (t.startsWith('medicinali non soggetti')) return 'sop';
  if (t.includes('speciale')) return 'rxs';
  if (t.includes('limitativa')) return 'rxl';
  if (t.includes('soggetti a prescrizione')) return 'rx';
  return null;
}
const strictness = ['otc', 'sop', 'rx', 'rxl', 'rxs'];

export const SALTS = /\b(?:di|mono|tri)?(?:cloridrato|idrocloruro|bromidrato|citrato|maleato|fumarato|mesilato|besilato|tosilato|acetato|fosfato|solfato|tartrato|succinato|lattato|gluconato|propionato|valerato|benzoato|malato|pidolato|decanoato|nitrato|carbonato)\b|\b(?:di|tri)?(?:sodico|sodica|potassico|potassica|calcico|calcica|magnesico|magnesica)\b|\b(?:mono|di|tri|emi|sesqui)?idrato\b|\banidro\b/gi;

function normalise(name) {
  return name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

let lastAic = null;
async function buildMedicines() {
  const rows = parseCsv(await download(AIFA_URL, 'aifa-confezioni-fornitura.csv'));
  const byName = new Map();
  const byIngredient = new Map();
  const add = (map, key, cls, display, atc, holder) => {
    if (!key || key.length < 3) return;
    const entry = map.get(key) ?? { display, classes: new Set(), atc: new Set(), holders: new Map() };
    entry.classes.add(cls); if (atc) entry.atc.add(atc);
    if (holder) entry.holders.set(holder, (entry.holders.get(holder) || 0) + 1);
    map.set(key, entry);
  };
  // Prescription status is set per pack: paracetamol 1000 mg is prescription-only in a pack
  // of 8 and not in other packs. strengths[ingredient][strength in mg][pack count or "*"]
  // holds the classes of the single-substance packs, so an offer naming the strength and the
  // pack size can be placed exactly.
  const strengths = {};
  // Exact prescription class of every authorised pack, by AIC code: { product: { pack: class } }.
  const aic = {};
  const addStrength = (ingredient, mg, count, cls) => {
    const byMg = (strengths[ingredient] ??= {});
    const byCount = (byMg[mg] ??= {});
    for (const key of [String(count ?? '*'), '*']) (byCount[key] ??= new Set()).add(cls);
  };
  let used = 0;
  for (const row of rows) {
    if (row.STATO_AMMINISTRATIVO !== 'Autorizzata') continue;
    const cls = dispensing(row.FORNITURA);
    if (!cls) continue;
    used++;
    const name = row.DENOMINAZIONE;
    add(byName, normalise(name), cls, name, row.CODICE_ATC, row.RAGIONE_SOCIALE);
    for (const ingredient of row.PA_ASSOCIATI.split(/[\/,]+/)) {
      // Only single-substance names are useful keys ("TIRZEPATIDE", "SILDENAFIL").
      // Salt and hydrate words are stripped so every spelling of one active ingredient
      // shares a key: "CETIRIZINA" (prescription packs) and "CETIRIZINA DICLORIDRATO"
      // (non-prescription packs) must merge, or the bare name looks prescription-only.
      const key = normalise(ingredient.replace(SALTS, ''));
      if (key.split(' ').length <= 2) add(byIngredient, key, cls, ingredient.trim(), row.CODICE_ATC);
    }
    if (/^\d{9}$/.test(row.CODICE_AIC)) (aic[row.CODICE_AIC.slice(0, 6)] ??= {})[row.CODICE_AIC.slice(6)] = cls;
    const single = row.PA_ASSOCIATI.split(/[\/,]+/);
    const dose = /^\s*([\d.,]+)\s*(MG|G|MCG|µG|MICROGRAMMI)\b/i.exec(row.DESCRIZIONE);
    if (single.length === 1 && dose) {
      const n = parseFloat(dose[1].replace(',', '.'));
      const unit = dose[2].toUpperCase();
      const mg = unit === 'G' ? n * 1000 : unit === 'MG' ? n : n / 1000;
      const count = /-\s*(\d{1,4})\s+[A-Z]/i.exec(row.DESCRIZIONE)?.[1] ?? null;
      const ingredientKey = normalise(single[0].replace(SALTS, ''));
      if (Number.isFinite(mg) && ingredientKey) addStrength(ingredientKey, String(+mg.toFixed(4)), count, cls);
    }
  }
  // Marketing-authorisation holder: the most frequent one for the name (parallel
  // importers also hold some packs). Stored as an index into a shared list.
  const holders = [], holderIndex = new Map();
  const holderOf = e => {
    const top = [...e.holders].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!top) return -1;
    if (!holderIndex.has(top)) { holderIndex.set(top, holders.length); holders.push(top); }
    return holderIndex.get(top);
  };
  const pack = map => [...map].map(([key, e]) => {
    const row = [key, e.display, strictness.filter(c => e.classes.has(c)).join(','), [...e.atc][0] ?? ''];
    const h = holderOf(e);
    if (h >= 0) row.push(h);
    return row;
  }).sort((a, b) => a[0] < b[0] ? -1 : 1);
  lastAic = { source: 'AIFA · Banca dati farmaci (confezioni_fornitura.csv)', sourceUrl: AIFA_URL, licence: 'IODL 2.0',
    built: new Date().toISOString().slice(0, 10), legend: 'class of each authorised pack by AIC code: products[first 6 digits][last 3 digits]', products: aic };
  return {
    source: 'AIFA · Banca dati farmaci (confezioni_fornitura.csv)',
    sourceUrl: AIFA_URL,
    licence: 'IODL 2.0',
    built: new Date().toISOString().slice(0, 10),
    packagesUsed: used,
    legend: { otc: 'da banco', sop: 'senza ricetta, non da banco', rx: 'con ricetta', rxl: 'ricetta limitativa / specialistica / ospedaliera', rxs: 'ricetta speciale' },
    columns: ['key', 'name', 'classes', 'atc', 'holder'],
    names: pack(byName),
    ingredients: pack(byIngredient),
    strengths: Object.fromEntries(Object.entries(strengths).map(([ingredient, byMg]) => [ingredient,
      Object.fromEntries(Object.entries(byMg).map(([mg, byCount]) => [mg,
        Object.fromEntries(Object.entries(byCount).map(([count, set]) => [count, strictness.filter(c => set.has(c)).join(',')]))]))])),
    holders
  };
}

async function datasetCsvUrl(path) {
  const page = await download(PORTAL + path, `portal-${path.replace(/\W+/g, '-')}.html`);
  const match = page.match(/\/sites\/default\/files\/opendata\/[A-Z0-9_]+\.csv/);
  if (!match) throw new Error('No CSV link on ' + PORTAL + path);
  return PORTAL + match[0];
}

async function buildSellers() {
  const sellers = {};
  const files = {};
  const geo = [];
  for (const [kind, path] of Object.entries(DATASETS)) {
    const url = await datasetCsvUrl(path);
    files[kind] = url;
    const rows = parseCsv(await download(url, url.split('/').pop()));
    for (const row of rows) {
      if (row.data_fine_validita && row.data_fine_validita !== '-') continue; // closed
      const vat = (row.p_iva ?? row.partita_iva ?? '').replace(/\D/g, '');
      if (vat.length !== 11) continue;
      const name = row.descrizione_farmacia ?? row.sito_logistico ?? '';
      const place = `${row.comune} (${row.sigla_provincia})`;
      const lat = parseFloat(String(row.latitudine).replace(',', '.'));
      const lon = parseFloat(String(row.longitudine).replace(',', '.'));
      if (kind === 'farmacia' && Number.isFinite(lat) && Number.isFinite(lon) && lat > 35 && lat < 48 && lon > 6 && lon < 19) {
        geo.push([Math.round(lat * 1e4) / 1e4, Math.round(lon * 1e4) / 1e4, name, row.indirizzo, row.comune, row.sigla_provincia, row.cap]);
      }
      (sellers[vat] ??= []).length < 3 && sellers[vat].push([kind === 'farmacia' ? 'F' : 'P', name, place]);
    }
  }
  // Some records carry coordinates far from their own town: drop pharmacies more
  // than 25 km from the median position of their comune (or 80 km from their province).
  const median = xs => { const v = [...xs].sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
  const centre = key => {
    const groups = new Map();
    for (const r of geo) { const k = key(r); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
    return new Map([...groups].map(([k, rs]) => [k, { n: rs.length, lat: median(rs.map(r => r[0])), lon: median(rs.map(r => r[1])) }]));
  };
  const km = (a, b, c, d) => Math.hypot((a - c) * 111, (b - d) * 111 * Math.cos(a * Math.PI / 180));
  const byTown = centre(r => r[4] + '|' + r[5]), byProv = centre(r => r[5]);
  const before = geo.length;
  const clean = geo.filter(r => {
    const town = byTown.get(r[4] + '|' + r[5]), prov = byProv.get(r[5]);
    if (town.n >= 3 && km(r[0], r[1], town.lat, town.lon) > 25) return false;
    return !(prov.n >= 3 && km(r[0], r[1], prov.lat, prov.lon) > 80);
  });
  geo.length = 0; geo.push(...clean);
  const dropped = before - clean.length;

  return {
    sellers: {
      source: 'Ministero della Salute · dati.salute.gov.it (farmacie, parafarmacie attive)',
      sourceUrls: files,
      licence: 'IODL 2.0',
      built: new Date().toISOString().slice(0, 10),
      count: Object.keys(sellers).length,
      sellers
    },
    geo: {
      droppedBadCoordinates: dropped,
      source: 'Ministero della Salute · dati.salute.gov.it (farmacie attive con coordinate)',
      sourceUrl: files.farmacia,
      licence: 'IODL 2.0',
      built: new Date().toISOString().slice(0, 10),
      columns: ['lat', 'lon', 'name', 'address', 'comune', 'prov', 'cap'],
      rows: geo
    }
  };
}

// AIFA list of medicines in shortage, with AIFA's own advice for each.
const SHORTAGE_URL = 'https://www.aifa.gov.it/documents/20142/847339/elenco_medicinali_carenti.csv';
async function buildShortages() {
  const text = await download(SHORTAGE_URL, 'aifa-carenti.csv', 'windows-1252');
  const lines = text.split(/\r?\n/);
  const headerAt = lines.findIndex(l => l.startsWith('Nome medicinale;'));
  const updated = (text.match(/aggiornato al (\d{2}\/\d{2}\/\d{4})/) || [])[1] || null;
  const rows = parseCsv(lines.slice(headerAt).join('\n'));
  const byName = {};
  for (const row of rows) {
    const key = normalise(row['Nome medicinale'] || '');
    if (!key) continue;
    (byName[key] ??= []).length < 4 && byName[key].push([
      row['Forma farmaceutica e dosaggio'].replace(/"+/g, '"').slice(0, 140), row['Data inizio'], row['Fine presunta'],
      row['Equivalente'], row['Motivazioni'], row['Suggerimenti/Indicazioni AIFA'].slice(0, 400)
    ]);
  }
  return {
    source: 'AIFA · Elenco dei farmaci carenti', sourceUrl: SHORTAGE_URL, licence: 'IODL 2.0',
    updated, built: new Date().toISOString().slice(0, 10),
    columns: ['pack', 'start', 'expectedEnd', 'equivalent', 'reason', 'aifaAdvice'],
    count: Object.keys(byName).length, byName
  };
}

await mkdir(out, { recursive: true });
const medicines = await buildMedicines();
await writeFile(join(out, 'medicines.json'), JSON.stringify(medicines));
await writeFile(join(out, 'aic.json'), JSON.stringify(lastAic));
console.log(`aic.json: ${Object.values(lastAic.products).reduce((n, p) => n + Object.keys(p).length, 0)} packs by AIC code`);
console.log(`medicines.json: ${medicines.names.length} names, ${medicines.ingredients.length} ingredients from ${medicines.packagesUsed} packages`);
if (process.argv.includes('--only-medicines')) process.exit(0);
const { sellers, geo } = await buildSellers();
await writeFile(join(out, 'sellers.json'), JSON.stringify(sellers));
console.log(`sellers.json: ${sellers.count} VAT numbers of active pharmacies and parafarmacie`);
await writeFile(join(out, 'pharmacies-geo.json'), JSON.stringify(geo));
console.log(`pharmacies-geo.json: ${geo.rows.length} active pharmacies with coordinates`);
const shortages = await buildShortages();
await writeFile(join(out, 'shortages.json'), JSON.stringify(shortages));
console.log(`shortages.json: ${shortages.count} medicines in shortage (AIFA list of ${shortages.updated})`);
