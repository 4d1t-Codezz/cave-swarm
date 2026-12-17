// The referee. Holds the true cave, moves the drones, and hands each brain only what its own sensors and radio would give it.
import { rng } from './rng.js';
import { makeCave, reachable, dist, weakSpots, collapse, SIZE } from './world/cave.js';
import { scan, newScan, fly, touch, canTalk, BATTERY, drain } from './world/sensors.js';
import { placePeople, photo } from './world/people.js';
import { CAM } from './brain/heat.js';
import { Base } from './brain/base.js';
import { Brain } from './brain/brain.js';
import { BEST } from './brain/choose.js';

export const DT = 0.05, MAP_CELL = 1, TEAM = 6;

export class Sim {
  constructor({ seed = 1, team = TEAM, cave = null, gap = 1.1, people = 5, method = BEST, tune = {}, radio = true } = {}) {
    this.radio = radio; // radio: false means rock and distance do not block it (a reference case in the benchmark, never the demo)
    this.cave = cave || makeCave(seed); this.r = rng(seed * 104729 + 7); this.t = 0; this.tick = 0; this.team = team; const s = this.cave.start, grid = this.grid = this.cave.grid || { n: SIZE.map(v => v / MAP_CELL), cell: MAP_CELL };
    this.start = s;
    this.drones = Array.from({ length: team }, (_, i) => {
      const a = i / team * 6.283 + 0.4, home = this.pad(s, a);
      return { id: i, pos: home.slice(), vel: [0, 0, 0], acc: [0, 0, 0], bumps: 0, charge: 1, swaps: 0, down: null, photo: null, worst: 0, flown: 0, go: 0.6 + i * gap, scan: newScan(i * 1.3), brain: new Brain({ id: i, team, grid, home, method, tune }), lens: [], times: [] };
    });
    this.links = []; this.up = []; this.truth = reachable(this.cave, grid); this.onScan = null; this.eyes = rng(seed * 31 + 5); this.base = new Base({ team, grid, at: [s[0], s[1], s[2] + 1.2] }); this.warm = placePeople(this.cave, seed, people, this.truth); this.weak = weakSpots(this.cave); this.fallen = []; this.reports = [];
  }
  pad(s, a) { // a level parking spot near the launch point, clear of the walls
    for (let R = 2.4; R > 0; R -= 0.2) { const x = s[0] + Math.cos(a) * R, y = s[1] + Math.sin(a) * R; let z = s[2] + 1.5; while (z > s[2] - 2 && dist(this.cave, x, y, z) > 0.55) z -= 0.05; if (z < s[2] + 1 && dist(this.cave, x, y, z + 0.6) > 0.8) return [x, y, z]; } return s.slice();
  }
  step() {
    const t = this.t, D = this.drones;
    for (const d of D) { if (t < d.go) continue;
      if (d.down) { if (d.drop > 0) { d.vel[2] -= 9.8 * DT; const z = d.vel[2] * DT; d.pos[2] += z; d.drop = dist(this.cave, ...d.pos) - 0.2; if (d.drop <= 0) { d.pos[2] -= d.drop; d.vel = [0, 0, 0]; } } continue; }
      const b = d.brain, parked = b.mode === 'home' || b.mode === 'swap', h = b.home; d.scan.n = 0; if (!parked) scan(this.cave, d.pos, t, DT, this.r, d.scan, this.warm.people); // laser off once landed
      const pic = !parked && (this.tick + d.id) % CAM.every === 0 ? photo(this.cave, this.warm, d.pos, d.id * 1.1 + (this.tick + d.id) / CAM.every * CAM.turn, this.eyes) : null; if (pic) d.photo = pic;
      const cmd = b.think(t, DT, { pos: d.pos.slice(), vel: d.vel.slice(), scan: d.scan, charge: d.charge, photo: pic }); if (this.onScan) this.onScan(d, t);
      const p = d.pos.slice(); fly(this.cave, d, cmd, DT); d.flown += Math.hypot(d.pos[0] - p[0], d.pos[1] - p[1], d.pos[2] - p[2]);
      if (parked && Math.hypot(d.pos[0] - h[0], d.pos[1] - h[1], d.pos[2] - h[2]) < 1.2) { d.swap = (d.swap || 0) + DT; if (d.swap >= BATTERY.swap && d.charge < 1) { d.charge = 1; d.swaps++; } } else { d.swap = 0; d.charge = Math.max(0, d.charge - drain(d, DT)); if (!d.charge) this.kill(d.id, 'battery'); }
      d.lens.push(b.map.have[d.id]); d.times.push(t);
    }
    if (this.cave.real) touch(D.filter(d => t >= d.go && !d.down), this.cave);
    if (this.tick % 5 === 0) { // four times a second, whoever is in contact swaps news
      this.links = []; const up = D.filter(d => d.lens.length && !d.down).map(d => ({ id: d.id, pos: d.pos, brain: d.brain })); up.push({ id: this.team, pos: this.base.at, brain: this.base }); const hi = up.map(d => d.brain.hello(t));
      for (let i = 0; i < up.length; i++) for (let j = i + 1; j < up.length; j++) if (!this.radio || canTalk(this.cave, up[i].pos, up[j].pos)) { this.links.push([up[i].id, up[j].id]); const a = up[i].brain.reply(hi[j]), b = up[j].brain.reply(hi[i]); up[i].brain.hear(hi[j], b); up[j].brain.hear(hi[i], a); }
    }
    if (this.tick % 5 === 0) for (const s of this.base.heat.spots) if (s.is === 'person' && !this.reports.some(r => Math.hypot(r.at[0] - s.at[0], r.at[1] - s.at[1], r.at[2] - s.at[2]) < 4)) this.reports.push({ at: s.at.slice(), t: this.t }); // once the base has been told, it cannot be taken back
    this.tick++; this.t = this.tick * DT;
  }
  kill(i, why = 'broken') { const d = this.drones[i]; if (d.down || this.t < d.go) return; d.down = { why, t: this.t }; d.drop = 1; d.photo = null; }
  cave_in(k) { const w = this.weak[k]; if (!w) return; const rubble = collapse(this.cave, w); this.fallen.push({ ...w, t: this.t, rubble }); // rubble: for the news feed only, no drone is given it
    for (const d of this.drones) if (!d.down && this.t >= d.go && dist(this.cave, ...d.pos) < -0.2) { this.kill(d.id, 'buried'); d.drop = 0; } this.truth = reachable(this.cave, this.grid); }
  // Scoring and display only. None of this is passed to a brain.
  coverage() { const T = this.truth, M = this.drones.map(d => d.brain.map.state); let n = 0; for (const i of T) for (const m of M) if (m[i]) { n++; break; } return n / T.length; }
  knows(m, s) { if (m === s) return this.t; const h = this.drones[m].brain.map.have[s], { lens, times } = this.drones[s]; if (!h || !lens.length) return -1; let lo = 0, hi = lens.length - 1; if (lens[hi] <= h) return times[hi]; while (lo < hi) { const q = (lo + hi + 1) >> 1; if (lens[q] <= h) lo = q; else hi = q - 1; } return times[lo]; } // how recent drone m's copy of drone s's map is
  done() { return this.drones.every(d => d.down || d.brain.mode === 'home'); }
  score() { const near = (s, p) => Math.hypot(s.at[0] - p.pos[0], s.at[1] - p.pos[1], s.at[2] - p.pos[2]) < 3, R = this.reports; return { found: this.warm.people.map(p => R.some(s => near(s, p))), wrong: R.filter(s => !this.warm.people.some(p => near(s, p))).length }; } // judged only on what reached the base
}
