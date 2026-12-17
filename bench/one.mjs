// Flies the missions it is given on stdin-style args and appends one JSON line per mission. Started by run.mjs.
import { appendFileSync } from 'node:fs'; import { Sim } from '../src/sim/sim.js';
import { use } from '../src/sim/brain/trained.js'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
const CAP = 600, [file, jobs] = process.argv.slice(2);
for (const j of JSON.parse(jobs)) {
  if (j.opt.net) { use((await import(pathToFileURL(resolve(j.opt.net)).href)).WEIGHTS); delete j.opt.net; }
  const s = new Sim({ seed: j.seed, ...j.opt }), P = s.warm.people, told = P.map(() => null), T = s.truth, D = s.drones, all = [], base = [], w0 = performance.now(); let wrong = 0, at = 0;
  while (s.t < CAP && !s.done()) { s.step();
    if (s.tick % 20 === 0) { let n = 0, m = 0; const B = s.base.map.state, M = D.map(d => d.brain.map.state); for (const i of T) { if (B[i]) m++; for (const q of M) if (q[i]) { n++; break; } } all.push(+(n / T.length).toFixed(4)); base.push(+(m / T.length).toFixed(4));
      if (s.reports.length > at) { at = s.reports.length; const c = s.score(); wrong = c.wrong; c.found.forEach((f, i) => { if (f && told[i] === null) told[i] = +s.t.toFixed(1); }); } } }
  const c = s.score(); wrong = c.wrong; c.found.forEach((f, i) => { if (f && told[i] === null) told[i] = +s.t.toFixed(1); });
  const union = new Uint8Array(D[0].brain.map.N); let own = 0, u = 0; for (const d of D) { const L = d.brain.map.logs[d.id], n = d.brain.map.have[d.id]; for (let k = 0; k < n; k++) if ((L[k] & 3) === 1) { own++; const i = (L[k] >>> 2) & 0x3fffff; if (!union[i]) { union[i] = 1; u++; } } }
  appendFileSync(file, JSON.stringify({ name: j.name, seed: j.seed, end: +s.t.toFixed(1), finished: s.done(), told, wrong, twice: +(own / u - 1).toFixed(4), flown: Math.round(D.reduce((a, d) => a + d.flown, 0)), swaps: D.reduce((a, d) => a + d.swaps, 0), bumps: D.reduce((a, d) => a + d.bumps, 0), down: D.filter(d => d.down).length, team: D.length, all, base, wall: Math.round((performance.now() - w0) / 1000) }) + '\n');
}
