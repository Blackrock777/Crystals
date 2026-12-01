// Writes dist/data/metrics.json: fixture results and data snapshot facts shown on
// metodo.html. Generated from the same evaluations the tests run, so the page can never
// claim more than the code does (an engine test fails when this file is stale).
//
//   node tools/eval/write-metrics.mjs
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { evaluate } from './run-eval.mjs';
import { evaluateRegister } from './register-eval.mjs';
import { cases } from './cases.mjs';

const require = createRequire(import.meta.url);
const data = name => require(`../../dist/data/${name}.json`);

export function computeMetrics() {
  const e = evaluate(), r = evaluateRegister();
  const medicines = data('medicines'), sellers = data('sellers'), register = data('register'),
    shortages = data('shortages'), geo = data('pharmacies-geo'), packs = data('packs');
  const packages = Object.values(packs.products || {}).reduce((n, p) => n + Object.keys(p[6] || {}).length, 0);
  return {
    built: new Date().toISOString().slice(0, 10),
    cases: {
      total: e.cases, scams: e.scams, scamRed: e.scamRed, scamAmber: e.scamAmber, nonScams: e.nonScams, falseRed: e.falseRed,
      questions: e.questions, questionsAdvised: e.questionsAdvised,
      groups: Object.fromEntries(['scam', 'legit', 'question', 'other'].map(g => [g, cases.filter(c => c.group === g).length]))
    },
    register: {
      sites: r.registered, green: r.registeredGreen, lookalikes: r.lookalikes, flagged: r.lookalikesFlagged, genericControls: r.genericControls, red: r.lookalikesRed,
      unregistered: r.unregistered, falseRed: r.unregisteredFalseRed, regions: register.regions.length, built: register.built
    },
    data: {
      medicines: { names: medicines.names.length, ingredients: medicines.ingredients.length, built: medicines.built },
      sellers: { count: sellers.count, built: sellers.built },
      pharmaciesGeo: { count: geo.rows.length, built: geo.built },
      register: { sites: register.entries.length, regions: register.regions.length, built: register.built },
      shortages: { count: shortages.count || Object.keys(shortages.byName || {}).length, updated: shortages.updated },
      packs: { products: Object.keys(packs.products || {}).length, packages, built: packs.built }
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist', 'data', 'metrics.json');
  const m = computeMetrics();
  await writeFile(out, JSON.stringify(m, null, 1) + '\n');
  console.log(`metrics.json: ${m.cases.scamRed} red and ${m.cases.scamAmber} amber across ${m.cases.scams} suspicious fixtures, ${m.cases.falseRed}/${m.cases.nonScams} false alarms, register ${m.register.green}/${m.register.sites} green, ${m.register.flagged}/${m.register.lookalikes} imitations flagged`);
}
