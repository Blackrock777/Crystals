// Imports the Ministry of Health list of sellers authorised to sell medicines online
// ("Soggetti autorizzati al commercio online di medicinali") into dist/data/register.json.
//
// The Ministry publishes the list only as a paginated search page behind a CDN that
// challenges automated clients. Collect it from a real browser, one region at a time,
// with tools/data/collect-register.js (pasted in the browser console on that page: it
// walks the pages slowly and downloads a CSV), then run:
//
//   node tools/data/import-register.mjs --region Lazio lazio.csv
//   node tools/data/import-register.mjs --region Lombardia lombardia.csv   # merges
//   node tools/data/import-register.mjs --complete                         # mark the snapshot as fully imported (coverage metadata)
//
// Columns are recognised by their content, so any copy of the results table works:
// website (http...), VAT number (11 digits), the Ministry detail link (VOLID code),
// type (Farmacia / Esercizio commerciale), names and comune.
import { readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist', 'data', 'register.json');
const args = process.argv.slice(2);
const flag = name => { const i = args.indexOf(name); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
const region = flag('--region');
const complete = args.includes('--complete');
const file = args.find(a => !a.startsWith('--'));
const REGIONS = 20;

function parseCsv(text, sep) {
  const rows = []; let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(v => v.trim())) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field); if (row.some(v => v.trim())) rows.push(row);
  return rows.map(r => r.map(v => v.replace(/\s+/g, ' ').trim()));
}

export function hostOf(value) {
  const m = String(value || '').toLowerCase().trim().match(/^(?:https?:\/\/)?(?:www\.)?([a-z0-9.-]+\.[a-z]{2,24})(?:[/:?#]|$)/);
  return m ? m[1] : null;
}

export function rowsToEntries(rows) {
  const width = Math.max(...rows.map(r => r.length));
  const score = (test) => Array.from({ length: width }, (_, c) => rows.filter(r => test(r[c] || '')).length);
  const best = scores => scores.indexOf(Math.max(...scores));
  const urlCol = best(score(v => /^https?:\/\/(?!www\.salute\.gov\.it)/i.test(v)));
  const vatCol = best(score(v => /^\d{11}$/.test(v)));
  const detailCol = best(score(v => /VOLID=/.test(v)));
  const typeCol = best(score(v => /^(farmacia|esercizio commerciale)$/i.test(v)));
  const capCol = best(score(v => /^\d{5}$/.test(v)));
  const textCols = Array.from({ length: width }, (_, c) => c).filter(c => ![urlCol, vatCol, detailCol, typeCol, capCol].includes(c));
  // Names: the two text columns right after the type column. Comune: the last text column
  // after CAP (some exports add the provincia between CAP and comune).
  const [nameCol, denomCol] = textCols.filter(c => c > typeCol).slice(0, 2);
  const comuneCol = textCols.filter(c => c > capCol && c < vatCol).pop() ?? textCols.find(c => c > capCol);
  const entries = [];
  for (const r of rows) {
    const domain = hostOf(r[urlCol]);
    if (!domain || /salute\.gov\.it$/.test(domain)) continue;
    entries.push({
      domain,
      name: r[denomCol] || r[nameCol] || '',
      legalName: r[nameCol] || '',
      vat: /^\d{11}$/.test(r[vatCol] || '') ? r[vatCol] : '',
      code: ((r[detailCol] || '').match(/VOLID=([A-Z0-9]+)/) || [])[1] || '',
      kind: /esercizio/i.test(r[typeCol] || '') ? 'parafarmacia' : 'farmacia',
      comune: r[comuneCol] || '',
      region: region || ''
    });
  }
  return entries;
}

let register = { entries: [], regions: [] };
try { register = JSON.parse(await readFile(out, 'utf8')); register.entries ||= []; register.regions ||= []; } catch {}

if (file) {
  if (!region) { console.error('Add --region <Name>: the export does not say which region it covers.'); process.exit(1); }
  const text = (await readFile(file, 'utf8')).replace(/^﻿/, '');
  const firstLine = text.slice(0, text.indexOf('\n'));
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = parseCsv(text, sep).filter(r => r.some(v => /^https?:\/\//i.test(v)));
  const fresh = rowsToEntries(rows);
  const before = register.entries.length;
  register.entries = register.entries.filter(e => e.region !== region);
  // Chains list several branches (different VAT numbers and codes) under one website:
  // keep one entry per website with every VAT number and code.
  const byDomain = new Map(register.entries.map(e => [e.domain, e]));
  for (const e of fresh) {
    const known = byDomain.get(e.domain);
    if (!known) { e.vats = e.vat ? [e.vat] : []; e.codes = e.code ? [e.code] : []; register.entries.push(e); byDomain.set(e.domain, e); continue; }
    known.vats ||= known.vat ? [known.vat] : []; known.codes ||= known.code ? [known.code] : [];
    if (e.vat && !known.vats.includes(e.vat)) known.vats.push(e.vat);
    if (e.code && !known.codes.includes(e.code)) known.codes.push(e.code);
  }
  if (!register.regions.includes(region)) register.regions.push(region);
  console.log(`${region}: ${fresh.length} rows → ${register.entries.filter(e => e.region === region).length} websites (total ${register.entries.length})`);
} else if (!complete) {
  console.error('Usage: node tools/data/import-register.mjs --region <Name> <export.csv>   |   --complete');
  process.exit(1);
}

// Mark websites whose distinctive name is common among Italian pharmacies (Rocco, Bianco,
// Mazzini...): for those, a same-name domain elsewhere may be another real pharmacy.
try {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const engine = require('../../dist/engine.js');
  const sellers = require('../../dist/data/sellers.json');
  const counts = new Map();
  for (const rows of Object.values(sellers.sellers)) for (const [, name] of rows) {
    for (const w of new Set(name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]+/g, ' ').split(' '))) if (w.length >= 4) counts.set(w, (counts.get(w) || 0) + 1);
  }
  for (const e of register.entries) {
    const d = engine.distinctive(engine.core(e.domain));
    e.common = d.length < 5 || (counts.get(d) || 0) >= 3;
  }
} catch (error) { console.warn('Could not compute name frequency: ' + error.message); }

register = {
  source: 'Ministero della Salute · Soggetti autorizzati al commercio online di medicinali',
  sourceUrl: 'https://www.salute.gov.it/LogoCommercioElettronico/CercaSitoEComm',
  built: new Date().toISOString().slice(0, 10),
  regions: register.regions.sort(),
  // These flags describe snapshot coverage. An address missing from a dated copy
  // still needs to be checked against the current Ministry list.
  allRegions: register.regions.length >= REGIONS,
  complete,
  entries: register.entries.sort((a, b) => a.domain.localeCompare(b.domain))
};
await writeFile(out, JSON.stringify(register));
console.log(`register.json: ${register.entries.length} authorised websites · regions: ${register.regions.join(', ')} · complete: ${register.complete}`);
