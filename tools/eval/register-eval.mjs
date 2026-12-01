// Register benchmark on real data:
//  - every website in the imported Ministry register must come out green;
//  - lookalikes generated from those websites (suffix, doubled letter, other TLD) must carry a specific resemblance warning and remain amber;
//  - plausible but unregistered pharmacy domains, built from real pharmacy names in the
//    Ministry open data, must NOT be red (no false "imitates" alarms).
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const engine = require('../../dist/engine.js');
const medicines = require('../../dist/data/medicines.json');
const sellers = require('../../dist/data/sellers.json');
const register = require('../../dist/data/register.json');

const verdict = text => engine.analyse({ facts: { text }, medicines, sellers, register }).verdict;

const offer = host => `Moment 200 mg 24 compresse, 5,90 € su ${host}`;
const registered = new Set(register.entries.map(e => e.domain));
const registeredCores = new Set(register.entries.map(e => engine.core(e.domain)));

function lookalikes(domain) {
  const m = domain.match(/^([a-z0-9-]+)\.([a-z.]+)$/);
  if (!m || domain.split('.').length > 2) return [];
  const [, name, tld] = m;
  if (name.replace(/-/g, '').length < 9) return [];
  const i = Math.floor(name.length / 2);
  return [
    `${name}-shop.${tld}`,
    `${name.slice(0, i)}${name[i]}${name.slice(i)}.${tld}`,
    `${name}.${tld === 'it' ? 'com' : 'it'}`
  ].filter(d => !registered.has(d));
}

function unregisteredNames(limit = 400) {
  const out = new Set();
  const stop = /^(farmacia|farmacie|parafarmacia|dott|dottssa|dr|dei|del|della|delle|di|snc|sas|srl|spa|comunale|sede|soc|societa|e|c)$/;
  for (const rows of Object.values(sellers.sellers)) {
    for (const [, name] of rows) {
      const word = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ')
        .split(' ').find(w => w.length >= 5 && !stop.test(w));
      if (!word) continue;
      const host = `farmacia${word}.it`;
      // Skip the same business under another top-level domain (farmaciacesano.it when
      // farmaciacesano.com is registered): that is its own name, not another pharmacy's.
      if (!registered.has(host) && !registeredCores.has(engine.core(host))) out.add(host);
      if (out.size >= limit) return [...out];
    }
  }
  return [...out];
}

export function evaluateRegister() {
  const real = register.entries.map(e => ({ host: e.domain, v: verdict(offer(e.domain)) }));
  const fakes = register.entries.flatMap(e => lookalikes(e.domain).map(host => ({
    host, generic: e.domain === 'parafarmacia.it'
  }))).map(({ host, generic }) => {
    const r = engine.analyse({ facts: { text: offer(host) }, medicines, sellers, register });
    return { host, generic, v: r.verdict, f: r.verdict === 'amber' && r.checks.some(c => c.id === 'lookalike' && c.status === 'warn') };
  });
  const others = unregisteredNames().map(host => ({ host, v: verdict(offer(host)) }));
  return {
    registered: real.length, registeredGreen: real.filter(r => r.v === 'green').length,
    lookalikes: fakes.length, lookalikesRed: fakes.filter(r => r.v === 'red').length, lookalikesFlagged: fakes.filter(r => r.f).length,
    genericControls: fakes.filter(r => r.generic).length,
    unregistered: others.length, unregisteredFalseRed: others.filter(r => r.v === 'red').length,
    misses: [
      ...real.filter(r => r.v !== 'green').map(r => `registered → ${r.v}: ${r.host}`),
      ...fakes.filter(r => r.v !== 'amber' || r.f === r.generic).map(r => `unexpected resemblance result → ${r.v}: ${r.host}`),
      ...others.filter(r => r.v === 'red').map(r => `unregistered → red: ${r.host}`)
    ]
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = evaluateRegister();
  console.log(`Register snapshot: ${register.entries.length} sites (${(register.regions || []).join(', ')})`);
  console.log(`Registered sites green:            ${r.registeredGreen}/${r.registered}`);
  console.log(`Generated lookalikes with an amber resemblance warning: ${r.lookalikesFlagged}/${r.lookalikes}  · of which red: ${r.lookalikesRed}`);
  console.log(`Generated generic controls excluded from resemblance warnings: ${r.genericControls}`);
  console.log(`Unregistered real-name sites red:   ${r.unregisteredFalseRed}/${r.unregistered}  (should be 0)`);
  if (r.misses.length) process.exitCode = 1;
  for (const m of r.misses.slice(0, 40)) console.log('  MISS ' + m);
}
