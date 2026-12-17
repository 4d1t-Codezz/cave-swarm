// The real DARPA course. The scan is not stored with the code, so these are skipped where it is missing.
import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs';
import { Sim } from '../src/sim/sim.js'; import { loadCave, fresh, dist } from '../src/sim/world/cave.js';
const FILE = new URL('../public/subt-finals.bin', import.meta.url), skip = !existsSync(FILE) && 'subt-finals.bin is not here', load = () => loadCave(readFileSync(FILE));

test('the course loads, and everybody sits in open space', { skip }, async () => {
  const s = new Sim({ cave: fresh(await load()), seed: 5 }); assert.equal(s.warm.people.length, 3); assert.ok(dist(s.cave, ...s.start) > 0.3); for (const p of s.warm.people) assert.ok(dist(s.cave, p.pos[0], p.pos[1], p.pos[2] + 0.6) > 0, 'a mannequin is inside the rock');
});

test('drones get out of the start area and stay out of the rock', { skip }, async () => {
  const s = new Sim({ cave: fresh(await load()), seed: 5 }); while (s.t < 120) { s.step(); for (const d of s.drones) if (s.t > d.go && !d.down) assert.ok(dist(s.cave, ...d.pos) > 0.05, `drone ${d.id + 1} is in the rock at ${s.t.toFixed(1)} s`); }
  assert.ok(s.coverage() > 0.12, `only ${s.coverage().toFixed(3)} mapped`); assert.ok(s.drones.every(d => !d.down));
});

test('rock nobody has seen yet changes nothing the drones do here either', { skip }, async () => {
  const C = await load(), T = 14, play = (cave, warm) => { const s = new Sim({ seed: 5, cave }), log = []; if (warm) s.warm = warm; while (s.t < T) { s.step(); for (const d of s.drones) log.push(...d.pos); } return { s, log }; };
  const a = play(fresh(C)), twin = fresh(C), M = a.s.drones.map(d => d.brain.map), g = a.s.grid, [nx, ny, nz] = twin.n, q = g.cell; let filled = 0;
  const known = new Uint8Array(g.n[0] * g.n[1] * g.n[2]), near = new Uint8Array(known.length); for (let i = 0; i < known.length; i++) if (M.some(m => m.state[i])) known[i] = 1;
  const R = 4, W = g.n[0], H = W * g.n[1]; for (let i = 0; i < known.length; i++) if (known[i]) for (let c = -R; c <= R; c++) for (let b = -R; b <= R; b++) for (let e = -R; e <= R; e++) { const j = i + e + W * b + H * c; if (j >= 0 && j < near.length) near[j] = 1; }
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const n = i + nx * (j + ny * k); if (twin.D[n] <= 0) continue; const X = Math.floor((twin.org[0] + i * twin.cell) / q), Y = Math.floor((twin.org[1] + j * twin.cell) / q), Z = Math.floor((twin.org[2] + k * twin.cell) / q); if (near[X + W * Y + H * Z]) continue; twin.D[n] = -1024; filled++; }
  assert.ok(filled > 50000, `only ${filled} samples changed`); const b = play(twin, a.s.warm); assert.deepEqual(b.log, a.log);
});
