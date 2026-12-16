import { Sim } from '../../src/sim/sim.js'; import { flood } from '../../src/sim/brain/planner.js';
const s = new Sim({ seed: 4 }); while (s.t < 60) s.step(); const b = s.drones[0].brain; let t = performance.now(); for (let i = 0; i < 20; i++) flood(b.map, b.map.index(...b.pos), b.avoid); console.log('flood ms', (performance.now() - t) / 20, 'known', b.map.known, b.mode);
