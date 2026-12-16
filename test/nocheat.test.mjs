// Proof that the drones cannot see the true cave, checked three ways.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { Sim } from '../src/sim/sim.js'; import { makeCave, CELL, SIZE } from '../src/sim/world/cave.js'; import { Brain } from '../src/sim/brain/brain.js';

test('brain files import only other brain files', () => {
  const dir = new URL('../src/sim/brain/', import.meta.url);
  for (const f of fs.readdirSync(dir)) { const s = fs.readFileSync(new URL(f, dir), 'utf8'); assert.ok(!/\bimport\s*\(|require\s*\(|globalThis|self\./.test(s), f); for (const m of s.matchAll(/from\s+['"](.+?)['"]/g)) assert.match(m[1], /^\.\/[a-z]+\.js$/, `${f} imports ${m[1]}`); }
});

test('nothing handed to a brain leads back to the true cave', () => {
  const s = new Sim({ seed: 3, team: 3 }), real = Brain.prototype.think, secret = new Set([s.cave, s.cave.D, s.cave.D.buffer, s, s.truth, s.warm, s.warm.people, s.warm.seeps, ...s.warm.people, ...s.warm.seeps, s.weak, s.fallen]);
  const search = (o, seen = new Set()) => { if (o === null || typeof o !== 'object' || seen.has(o)) return; assert.ok(!secret.has(o), 'found the true cave inside a brain'); seen.add(o); if (ArrayBuffer.isView(o)) { assert.ok(!secret.has(o.buffer)); return; } for (const k of Reflect.ownKeys(o)) search(o[k], seen); if (o instanceof Set || o instanceof Map) for (const v of o.values()) search(v, seen); };
  Brain.prototype.think = function (t, dt, me) { assert.deepEqual(Object.keys(me).sort(), ['charge', 'photo', 'pos', 'scan', 'vel']); search(me); return real.call(this, t, dt, me); };
  try { while (s.t < 8) s.step(); } finally { Brain.prototype.think = real; } for (const d of s.drones) search(d.brain);
});

test('drones do not know a tunnel fell in until a laser hits the rubble', () => {
  const a = new Sim({ seed: 4 }), b = new Sim({ seed: 4 }); while (a.t < 60) { a.step(); b.step(); } let best = -1, far = 0; b.weak.forEach((w, k) => { const d = Math.min(...b.drones.map(q => Math.hypot(...q.pos.map((v, i) => v - w.at[i])))); if (b.drones.some(q => q.brain.map.state[q.brain.map.index(...w.at)] === 1) && d > far) { far = d; best = k; } }); b.cave_in(best); const w = b.weak[best];
  let same = 0, hit = false; while (!hit && b.t < 260 && !b.done()) { a.step(); b.step(); for (const d of b.drones) { const { dir, range, n } = d.scan; for (let i = 0; i < n && !hit; i++) if (range[i] > 0 && Math.hypot(...d.pos.map((v, k) => v + dir[i * 3 + k] * range[i] - w.at[k])) < w.r + 2.5) hit = true; } if (!hit) { assert.deepEqual(b.drones.map(d => d.pos), a.drones.map(d => d.pos)); same++; } }
  assert.ok(same > 5 && hit, `same for ${same} ticks, seen ${hit}`); while (b.t < 300 && !b.done()) b.step(); assert.ok(b.drones.some(d => d.brain.map.state[d.brain.map.index(...w.at.map((v, k) => v))] !== 1 || d.brain.map.caved > 0), 'nobody ever noticed');
});

test('changing rock that nobody has seen yet changes nothing the drones do', () => {
  const T = 14, play = (cave, warm) => { const s = new Sim({ seed: 5, cave }), log = []; if (warm) s.warm = warm; // the same people and warm rocks in the same places: filling rock would otherwise move them
    while (s.t < T) { s.step(); for (const d of s.drones) log.push(...d.pos); } return { s, log }; };
  const a = play(makeCave(5)), twin = makeCave(5), M = a.s.drones.map(d => d.brain.map.state), [nx, ny] = SIZE; let filled = 0;
  const NX = SIZE[0] / CELL + 1, NY = SIZE[1] / CELL + 1, NZ = SIZE[2] / CELL + 1;
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { // fill every cavity more than 2 m from anything any drone has mapped with solid rock
    const n = i + NX * (j + NY * k); if (twin.D[n] <= 0) continue; let known = false; const X = Math.floor(i * CELL), Y = Math.floor(j * CELL), Z = Math.floor(k * CELL);
    for (let c = -2; c <= 2 && !known; c++) for (let b = -2; b <= 2 && !known; b++) for (let d = -2; d <= 2; d++) { const q = X + d + nx * (Y + b + ny * (Z + c)); if (M.some(m => m[q])) { known = true; break; } } if (!known) { twin.D[n] = -1024; filled++; } }
  assert.ok(filled > 50000, `only ${filled} samples changed`); const b = play(twin, a.s.warm); assert.deepEqual(b.log, a.log);
});
