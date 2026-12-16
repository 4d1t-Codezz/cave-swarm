// Where does mission time go? Share of flying time per mode, before and after 90% is mapped, and what the late goals are.
import { Sim } from '../../src/sim/sim.js';
const [m, ...S] = process.argv.slice(2); for (const seed of S.map(Number)) { const s = new Sim({ seed, method: m }), A = {}, B = {}; let t90 = 0; const size = [];
  while (s.t < 600 && !s.done()) { s.step(); if (s.tick % 20) continue; if (!t90 && s.coverage() > 0.9) t90 = s.t; for (const d of s.drones) { if (d.down) continue; const k = d.brain.mode; (t90 ? B : A)[k] = ((t90 ? B : A)[k] || 0) + 1; if (t90 && k === 'explore') size.push(d.brain.goal.size); } }
  size.sort((a, b) => a - b); console.log(m, seed, 'end', s.t | 0, 't90', t90 | 0, '| before', JSON.stringify(A), '| after', JSON.stringify(B), '| late opening size median', size[size.length >> 1], 'p90', size[size.length * 0.9 | 0]); }
