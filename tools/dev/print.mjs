// Fingerprint of a run: same numbers before and after a change means the drones flew exactly the same way.
import { Sim } from '../../src/sim/sim.js';
for (const seed of process.argv.slice(2).map(Number)) { const s = new Sim({ seed }); let h = 0; while (s.t < 90) { s.step(); for (const d of s.drones) for (const v of d.pos) h = (Math.imul(h, 31) + Math.round(v * 1e6)) | 0; } console.log(seed, h, s.coverage().toFixed(5), s.reports.length); }
