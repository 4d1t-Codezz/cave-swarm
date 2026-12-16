// The referee. Holds the true cave, moves the drones, and hands each brain only what its own sensors and radio would give it.
import { rng } from './rng.js';
import { makeCave, reachable, dist, SIZE } from './world/cave.js';
import { scan, newScan, fly, canTalk } from './world/sensors.js';
import { Brain } from './brain/brain.js';

export const DT = 0.05, MAP_CELL = 1, TEAM = 6;

export class Sim {
  constructor({ seed = 1, team = TEAM, cave = null, gap = 1.1 } = {}) {
    this.cave = cave || makeCave(seed); this.r = rng(seed * 104729 + 7); this.t = 0; this.tick = 0; this.team = team; const s = this.cave.start, grid = { n: SIZE.map(v => v / MAP_CELL), cell: MAP_CELL };
    this.start = s;
    this.drones = Array.from({ length: team }, (_, i) => {
      const a = i / team * 6.283 + 0.4, home = this.pad(s, a);
      return { id: i, pos: home.slice(), vel: [0, 0, 0], acc: [0, 0, 0], bumps: 0, worst: 0, flown: 0, go: 0.6 + i * gap, scan: newScan(i * 1.3), brain: new Brain({ id: i, team, grid, home }), lens: [], times: [] };
    });
    this.links = []; this.truth = reachable(this.cave, MAP_CELL); this.onScan = null;
  }
  pad(s, a) { // a level parking spot near the launch point, clear of the walls
    for (let R = 2.4; R > 0; R -= 0.2) { const x = s[0] + Math.cos(a) * R, y = s[1] + Math.sin(a) * R; let z = s[2] + 1.5; while (z > s[2] - 2 && dist(this.cave, x, y, z) > 0.55) z -= 0.05; if (z < s[2] + 1 && dist(this.cave, x, y, z + 0.6) > 0.8) return [x, y, z]; } return s.slice();
  }
  step() {
    const t = this.t, D = this.drones;
    for (const d of D) { if (t < d.go) continue;
      if (d.brain.mode === 'home') d.scan.n = 0; else scan(this.cave, d.pos, t, DT, this.r, d.scan); // laser off once landed
      const cmd = d.brain.think(t, DT, { pos: d.pos.slice(), vel: d.vel.slice(), scan: d.scan }); if (this.onScan) this.onScan(d, t);
      const p = d.pos.slice(); fly(this.cave, d, cmd, DT); d.flown += Math.hypot(d.pos[0] - p[0], d.pos[1] - p[1], d.pos[2] - p[2]);
      d.lens.push(d.brain.map.have[d.id]); d.times.push(t);
    }
    if (this.tick % 5 === 0) { // four times a second, whoever is in contact swaps news
      this.links = []; const up = D.filter(d => d.lens.length), hi = up.map(d => d.brain.hello(t));
      for (let i = 0; i < up.length; i++) for (let j = i + 1; j < up.length; j++) if (canTalk(this.cave, up[i].pos, up[j].pos)) { this.links.push([up[i].id, up[j].id]); const a = up[i].brain.reply(hi[j]), b = up[j].brain.reply(hi[i]); up[i].brain.hear(hi[j], b); up[j].brain.hear(hi[i], a); }
    }
    this.tick++; this.t = this.tick * DT;
  }
  // Scoring and display only. None of this is passed to a brain.
  coverage() { const T = this.truth, M = this.drones.map(d => d.brain.map.state); let n = 0; for (const i of T) for (const m of M) if (m[i]) { n++; break; } return n / T.length; }
  knows(m, s) { if (m === s) return this.t; const h = this.drones[m].brain.map.have[s], { lens, times } = this.drones[s]; if (!h || !lens.length) return -1; let lo = 0, hi = lens.length - 1; if (lens[hi] <= h) return times[hi]; while (lo < hi) { const q = (lo + hi + 1) >> 1; if (lens[q] <= h) lo = q; else hi = q - 1; } return times[lo]; } // how recent drone m's copy of drone s's map is
  done() { return this.drones.every(d => d.brain.mode === 'home'); }
}
