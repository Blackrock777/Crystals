#!/usr/bin/env node
// Builds dist/data/packs.json: every medicine package authorised in Italy, by AIC code
// (the 9-digit number on the "bollino" of every Italian pack), from AIFA's open data.
// Used by "L'ho già comprato": a person photographs the box they received and we check
// that the code exists, is authorised and belongs to the medicine written on the box.
//
//   NODE_USE_ENV_PROXY=1 node tools/data/build-packs.mjs [--cache DIR]
//
// Size: every product with all its package codes; the package description (strength and
// pack size) only for the classes counterfeiters target most, to keep the file small.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const URL_CSV = 'https://drive.aifa.gov.it/farmaci/confezioni_fornitura.csv';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../dist/data/packs.json');
const args = process.argv.slice(2);
const cacheDir = args.includes('--cache') ? args[args.indexOf('--cache') + 1] : null;

// Diabetes and weight-loss (GLP-1, insulin), erectile dysfunction, anabolic steroids,
// growth hormone, stimulants, benzodiazepines.
const DESCRIBED = ['A10', 'A08', 'G04BE', 'A14', 'H01AC', 'N06BA', 'N05BA'];

async function csvText() {
  const cached = cacheDir && path.join(cacheDir, 'aifa-confezioni-fornitura.csv');
  if (cached && existsSync(cached)) return readFile(cached, 'utf8');
  const res = await fetch(URL_CSV);
  if (!res.ok) throw new Error('AIFA download: HTTP ' + res.status);
  const text = await res.text();
  if (cached) { await mkdir(cacheDir, { recursive: true }); await writeFile(cached, text); }
  return text;
}

function parse(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ';') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const supply = s => {
  const t = s.toLowerCase();
  if (/da banco/.test(t) && !/non da banco/.test(t)) return 'otc';
  if (/non soggetti a prescrizione/.test(t)) return 'sop';
  if (/limitativa/.test(t)) return 'rxl';
  if (/speciale/.test(t)) return 'rxs';
  if (/prescrizione/.test(t)) return 'rx';
  return '';
};
const shortDesc = d => {
  const parts = d.split(' - ').map(p => p.trim()).filter(Boolean);
  return (parts.length > 1 ? `${parts[0]} · ${parts[parts.length - 1]}` : parts[0] || '').slice(0, 90);
};

const [header, ...rows] = parse(await csvText());
const col = name => header.indexOf(name);
const C = { aic: col('CODICE_AIC'), farmaco: col('COD_FARMACO'), conf: col('COD_CONFEZIONE'), name: col('DENOMINAZIONE'), desc: col('DESCRIZIONE'),
  ditta: col('CODICE_DITTA'), holder: col('RAGIONE_SOCIALE'), state: col('STATO_AMMINISTRATIVO'), atc: col('CODICE_ATC'), pa: col('PA_ASSOCIATI'), supply: col('FORNITURA') };
if (Object.values(C).some(i => i < 0)) throw new Error('AIFA columns changed: ' + header.join(';'));

const holders = [], holderIdx = new Map();
const products = {};
let packages = 0;
for (const r of rows) {
  const aic = (r[C.aic] || '').trim();
  if (!/^\d{9}$/.test(aic)) continue;
  const prod = aic.slice(0, 6), conf = aic.slice(6);
  const h = r[C.holder].trim();
  if (!holderIdx.has(h)) { holderIdx.set(h, holders.length); holders.push(h); }
  const atc = r[C.atc].trim();
  const p = products[prod] ||= [r[C.name].trim(), holderIdx.get(h), atc, supply(r[C.supply]), Number(r[C.ditta]) || 0, r[C.pa].trim().slice(0, 80), {}];
  const suspended = /^sosp/i.test(r[C.state]);
  p[6][conf] = DESCRIBED.some(x => atc.startsWith(x)) ? (suspended ? '!' : '') + shortDesc(r[C.desc]) : (suspended ? '!' : 1);
  packages++;
}

const out = {
  source: 'AIFA · Banca dati farmaci (confezioni_fornitura.csv)',
  sourceUrl: URL_CSV,
  licence: 'IODL 2.0',
  built: new Date().toISOString().slice(0, 10),
  columns: ['name', 'holder', 'atc', 'supply', 'companyCode', 'ingredients', 'packages (code → description, 1 = authorised, "!" = suspended)'],
  holders,
  products
};
await writeFile(OUT, JSON.stringify(out));
console.log(`${Object.keys(products).length} products, ${packages} packages → ${path.relative(process.cwd(), OUT)}`);
