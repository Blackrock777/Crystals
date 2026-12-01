// Collects one region of the Ministry register from the browser, as a CSV for
// tools/data/import-register.mjs.
//
// The Ministry publishes the list only as a paginated search form behind a CDN that
// challenges anything fast or headless, so the copy has to happen in a real browser,
// signed in to nothing, one region at a time, slowly:
//
//   1. Open https://www.salute.gov.it/LogoCommercioElettronico/CercaSitoEComm
//      (if a "Are you human?" page appears, answer it and open the page again).
//   2. Open the browser console (F12 → Console), paste this whole file, press Enter.
//   3. Run:  collectRegister('010')        // Piemonte; codes are listed below
//      About 2 seconds per page of 10 rows: Piemonte (163 sites) takes about 40 s.
//      A CSV file downloads when the region is complete; the console shows the count.
//   4. node tools/data/import-register.mjs --region Piemonte piemonte.csv
//
// Region codes (the values of the "Regione" menu on that page):
//   010 Piemonte · 020 Valle d'Aosta · 030 Lombardia · 041 Bolzano · 042 Trento · 050 Veneto
//   060 Friuli-Venezia Giulia · 070 Liguria · 080 Emilia-Romagna · 090 Toscana · 100 Umbria
//   110 Marche · 120 Lazio · 130 Abruzzo · 140 Molise · 150 Campania · 160 Puglia
//   170 Basilicata · 180 Calabria · 190 Sicilia · 200 Sardegna
//
// Columns written (the importer recognises them by content, in any order):
//   Tipologia; Ragione sociale; Denominazione; Indirizzo; CAP; Regione; Provincia; Comune;
//   Partita IVA; Indirizzo (URL) web; Dettaglio dati (link with the VOLID code)
async function collectRegister(reg, { pauseMs = 2000 } = {}) {
  const url = 'https://www.salute.gov.it/LogoCommercioElettronico/CercaSitoEComm';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const post = async fields => {
    const res = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString() });
    const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
    if (!doc.querySelector('input[name=PAGE_NUMBER]') && /human|captcha/i.test(doc.body?.textContent || '')) throw new Error('The site asked for a CAPTCHA: answer it in a normal tab, reload the search page and run this again.');
    const tables = [...doc.querySelectorAll('table')], t = tables[tables.length - 1];
    const rows = t ? [...t.querySelectorAll('tr')].slice(1).map(tr => [...tr.children].map(td => {
      const a = td.querySelector('a');
      return (a && a.href && !/^javascript/.test(a.href) ? a.href : td.textContent).replace(/\s+/g, ' ').trim();
    })).filter(r => r.length >= 10) : [];
    const page = +(doc.querySelector('input[name=PAGE_NUMBER]')?.value || 0);
    const total = +(doc.querySelector('input[name=TOTAL_PAGES]')?.value || 0);
    const expected = +((doc.body.textContent.match(/risultati \d+ - \d+ di (\d+)/) || [])[1] || 0);
    return { rows, page, total, expected };
  };
  const base = { reg, prv: '-1', com: '-1', tipologia: '-1', web_add: '', denominazione: '' };
  let r = await post({ ...base, TODO: 'Cerca' });
  const expected = r.expected, all = [...r.rows];
  console.log(`Region ${reg}: ${expected} sites on ${r.total} pages`);
  while (r.page < r.total) {
    await sleep(pauseMs);
    r = await post({ ...base, PAGE_NUMBER: String(r.page), TOTAL_PAGES: String(r.total), TODO: 'AVANTI' });
    all.push(...r.rows);
    console.log(`  page ${r.page}/${r.total}: ${all.length} rows`);
  }
  const rows = [...new Map(all.map(x => [x.join('|'), x])).values()];
  if (expected && rows.length !== expected) console.warn(`Collected ${rows.length} rows, the page announced ${expected}: run it again before importing.`);
  const csv = ['Tipologia;Ragione sociale;Denominazione;Indirizzo;CAP;Regione;Provincia;Comune;Partita IVA;Indirizzo (URL) web;Dettaglio dati',
    ...rows.map(row => row.map(v => '"' + v.replace(/"/g, '""') + '"').join(';'))].join('\n');
  const name = (rows[0]?.[5] || reg).toLowerCase().replace(/[^a-z]+/g, '-') + '.csv';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  console.log(`${rows.length} sites saved as ${name}. Import with: node tools/data/import-register.mjs --region <Name> ${name}`);
  return rows;
}
