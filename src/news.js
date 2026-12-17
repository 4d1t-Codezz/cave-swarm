// Turns what happens in the run into short lines for the viewer. It only reads the simulation, never changes it.
import { Heat, CAM } from './sim/brain/heat.js';
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), num = v => Math.round(v).toLocaleString('en-US');
export class News {
  constructor(sim) { this.sim = sim; this.all = new Heat(sim.team, sim.team); this.said = []; this.down = []; this.told = []; this.out = []; this.gone = []; }
  say(text, who = -1) { this.out.push({ t: this.sim.t, text, who }); }
  kill(i) { const { sim } = this, d = sim.drones[i]; if (d.down || sim.t < d.go) return; sim.kill(i); }
  check() {
    const { sim, all } = this; sim.drones.forEach((d, i) => { all.lists[i] = d.brain.heat.lists[i]; }); all.fuse(); // the viewer sees every drone's notes put together
    for (const s of all.spots) if (s.is === 'person' && !this.said.some(p => far(p, s.at) < 4)) { this.said.push(s.at.slice()); this.say(`Drone ${s.by + 1} found someone`, s.by); }
    const had = this.told.length; for (const s of sim.reports) if (!this.told.some(p => far(p, s.at) < 4)) this.told.push(s.at.slice()); if (this.told.length > had) this.say(this.told.length === 1 ? 'The base has been told where one person is' : `The base now knows where ${this.told.length} people are`);
    sim.drones.forEach((d, i) => {
      if (d.down && !this.down[i]) { this.down[i] = true; const h = Math.max(...sim.drones.filter(o => o !== d && !o.down).map(o => o.brain.map.have[i]), sim.base.map.have[i]), L = d.brain.map.logs[i]; let lost = 0; for (let k = h; k < d.brain.map.have[i]; k++) if ((L[k] & 3) === 1) lost += d.brain.map.vol;
        this.say({ broken: `Drone ${i + 1} is down`, battery: `Drone ${i + 1} ran out of battery`, buried: `Drone ${i + 1} was buried` }[d.down.why] + (lost > 20 ? `. ${num(lost)} cubic metres it had not shared yet are lost with it` : '. The others already had its whole map'), i); if (d.brain.goal && d.brain.mode === 'explore') this.gone.push({ i, at: d.brain.goal.at.slice(), t: sim.t }); }
      if (!d.down && sim.t > d.go) for (const f of sim.fallen) if (!f.seen && far(f.at, d.pos) < 40 + f.r) { const { dir, range, n } = d.scan; let k = 0; for (let j = 0; j < n; j++) if (range[j] > 0) { const L = range[j] + 0.3; if (f.rubble(d.pos[0] + dir[j * 3] * L, d.pos[1] + dir[j * 3 + 1] * L, d.pos[2] + dir[j * 3 + 2] * L)) k++; } if (k > 12) { f.seen = true; this.say(`Drone ${i + 1}'s laser has hit the fallen rock`, i); } }
    });
    sim.drones.forEach((d, i) => { const L = this.tell ||= [], on = !d.down && d.brain.mode === 'tell'; if (!on) L[i] = null; else if (!L[i]) L[i] = { t: sim.t }; else if (!L[i].said && sim.t - L[i].t > 3) { L[i].said = true; const p = d.brain.news.people; if (!p && sim.t - (this.ran ?? -99) < 30) return; if (!p) this.ran = sim.t; this.say(`Drone ${i + 1} is taking ${p ? p === 1 ? 'word of a missing person' : `word of ${p} missing people` : 'its map'} back to the base`, i); } });
    this.gone = this.gone.filter(g => { const d = sim.drones.find(d => !d.down && d.brain.mode === 'explore' && d.brain.goal && far(d.brain.goal.at, g.at) < 7); if (d) this.say(`Drone ${d.id + 1} is taking over where drone ${g.i + 1} was heading`, d.id); return !d && sim.t - g.t < 120; });
  }
  take() { const o = this.out; this.out = []; return o; }
  spots(h) { return h.spots.filter(s => s.n > 1 || s.is === 'person').map(s => ({ at: s.at, p: s.p, is: s.is, by: s.by, told: this.told.some(p => far(p, s.at) < 4) })); }
  picture(d) { // the heat picture as bytes, plus the boxes the drone's detector drew on it
    const T = d.photo.temp, px = new Uint8Array(T.length); for (let i = 0; i < T.length; i++) px[i] = Math.max(0, Math.min(255, (T[i] - CAM.rock + 2) * 18));
    return { px, box: (d.brain.heat.last || []).filter(b => b.c).map(b => { const a = Math.atan2(b.dir[1], b.dir[0]) - d.photo.yaw, s = d.brain.heat.spots.find(q => far(q.at, b.c.at) < 2.7); return { u: CAM.w / 2 - Math.atan2(Math.sin(a), Math.cos(a)) / CAM.px, v: CAM.h / 2 - (Math.asin(b.dir[2]) - CAM.pitch) / CAM.px, r: Math.sqrt(b.n), p: s ? s.p : 0.5, is: s ? s.is : 'maybe' }; }) };
  }
}
