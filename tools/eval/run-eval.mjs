// Measures the rule engine on the labelled cases (text only, no network, no AI).
//   node tools/eval/run-eval.mjs           # summary + misses
//   node tools/eval/run-eval.mjs --json    # machine-readable
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { cases, accept } from './cases.mjs';

const require = createRequire(import.meta.url);
const engine = require('../../dist/engine.js');
const medicines = require('../../dist/data/medicines.json');
const sellers = require('../../dist/data/sellers.json');

export function evaluate() {
  const rows = cases.map(c => {
    const r = engine.analyse({ facts: { text: c.text }, medicines, sellers });
    const why = r.checks.filter(x => x.status === 'fail' || x.status === 'warn').map(x => x.id);
    return { ...c, verdict: r.verdict, ok: accept[c.group].includes(r.verdict) && (c.group !== 'scam' || why.length > 0), why };
  });
  const by = g => rows.filter(r => r.group === g);
  const scams = by('scam'), safe = rows.filter(r => r.group !== 'scam');
  return {
    cases: rows.length,
    scams: scams.length,
    scamRed: scams.filter(r => r.verdict === 'red').length,
    scamAmber: scams.filter(r => r.verdict === 'amber' && r.why.length > 0).length,
    nonScams: safe.length,
    falseRed: safe.filter(r => r.verdict === 'red').length,
    questionsAdvised: by('question').filter(r => r.verdict === 'advice').length,
    questions: by('question').length,
    accepted: rows.filter(r => r.ok).length,
    misses: rows.filter(r => !r.ok).map(r => ({ group: r.group, verdict: r.verdict, text: r.text, why: r.why }))
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = evaluate();
  if (process.argv.includes('--json')) { console.log(JSON.stringify(r, null, 2)); process.exit(0); }
  console.log(`Team-authored fixture cases: ${r.cases}`);
  console.log(`Simulated suspicious offers: ${r.scamRed} prescription restrictions (red), ${r.scamAmber} warnings (amber), of ${r.scams}`);
  console.log(`Red results across other fixtures: ${r.falseRed}/${r.nonScams}`);
  console.log(`Questions answered as advice: ${r.questionsAdvised}/${r.questions}`);
  console.log(`Expected fixture results: ${r.accepted}/${r.cases}`);
  if (r.misses.length) process.exitCode = 1;
  for (const m of r.misses) console.log(`  MISS [${m.group} → ${m.verdict}] ${m.text}${m.why.length ? '  (' + m.why.join(', ') + ')' : ''}`);
}
