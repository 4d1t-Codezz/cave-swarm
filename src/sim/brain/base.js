// The base station at the cave mouth. It has a radio and a memory, but no eyes: it knows only what drones in range have told it.
import { MyMap } from './map.js';
import { Heat } from './heat.js';
export class Base {
  constructor({ team, grid, at }) { this.id = team; this.at = at; this.map = new MyMap(grid, team, team); this.heat = new Heat(team, team); this.tired = []; }
  hello(t) { return { id: this.id, base: true, toldPeople: this.heat.spots.filter(s => s.is === 'person').map(s => s.at.slice()), t, pos: this.at, vel: [0, 0, 0], goal: null, parked: true, have: this.map.have.slice(), ver: this.heat.ver.slice(), tired: this.tired }; }
  reply(h) { return { map: this.map.missing(h.have, 30000), heat: this.heat.missing(h.ver) }; }
  hear(h, r) { for (const q of h.tired) if (!this.tired.some(p => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1.5)) this.tired.push(q.slice()); this.map.merge(r.map); this.heat.merge(r.heat); }
}
