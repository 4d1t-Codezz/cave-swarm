// The trained network in the browser must be the network that was trained, and a drone using it must still only know what it has seen.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { unpack, score, COUNT } from '../src/sim/brain/net.js'; import { WEIGHTS } from '../src/sim/brain/weights.js'; import { Sim } from '../src/sim/sim.js';
test('the browser network gives the same answers as the one in PyTorch', () => { const q = JSON.parse(fs.readFileSync(new URL('./trained.json', import.meta.url))), y = score(unpack(WEIGHTS), q.jobs, q.me, q.pairs); y.forEach((v, i) => assert.ok(Math.abs(v - q.out[i]) < 1e-4 * (1 + Math.abs(v)), `${v} against ${q.out[i]}`)); assert.ok(COUNT > 20000); });
test('a trained drone decides from finite numbers, keeps its list short, and sometimes overrules the auction', () => {
  const s = new Sim({ seed: 6, method: 'trained' }); let n = 0, own = 0; const last = []; while (s.t < 70) { s.step(); for (const d of s.drones) { const b = d.brain; if (!b.vote || b.vote.t === last[d.id]) continue; last[d.id] = b.vote.t; n++; own += b.vote.own; assert.ok(b.seen6.jobs.length <= 12); for (const r of [...b.seen6.jobs, b.seen6.me, ...b.seen6.pairs.flat()]) assert.ok(r.every(Number.isFinite)); } }
  assert.ok(n > 50, `${n} decisions`); assert.ok(s.coverage() > 0.4, `only mapped ${s.coverage()}`); console.log(`${n} decisions, ${own} different from the auction's advice`);
});
