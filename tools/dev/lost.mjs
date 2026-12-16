// What went wrong late in a mission: who is lost or still out, and what they were doing. usage: lost.mjs seed [until]
import { Sim } from '../../src/sim/sim.js'; import { dist } from '../../src/sim/world/cave.js';
const s = new Sim({ seed: +process.argv[2] }), end = +process.argv[3] || 600, was = [], f = v => v?.map(q => +q.toFixed(1)).join(',');
while (s.t < end && !s.done()) { s.step(); for (const d of s.drones) { const b = d.brain, m = d.down ? 'DOWN ' + d.down : b.mode; if (m !== was[d.id]) { if (s.t > 100 || d.down) console.log(s.t.toFixed(1), d.id, m, 'at', f(d.pos), 'charge', d.charge.toFixed(2), 'back', b.back?.toFixed?.(0), 'bumps', d.bumps); was[d.id] = m; } } }
for (const d of s.drones) console.log('end', s.t.toFixed(0), d.id, d.down || d.brain.mode, f(d.pos), 'charge', d.charge.toFixed(2), 'swaps', d.swaps, 'bumps', d.bumps, 'rock', dist(s.cave, ...d.pos).toFixed(2));
