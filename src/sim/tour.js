// The guided opening. It only decides when drones launch and when time stops: the drones themselves run exactly as in the demo.
import { rockBetween } from './world/sensors.js';

export class Tour {
  constructor(sim) { this.sim = sim; this.stage = 0; this.hit = true; this.miss = [0, 0]; this.before = null; sim.drones.forEach(d => { d.go = 1e9; }); }
  go(n) { // each stage runs until something real has happened, then time stops
    const { sim } = this, D = sim.drones; this.stage = n; this.hit = false; this.t0 = sim.t; this.since = null;
    if (n === 1) D[0].go = sim.t + 0.3; if (n === 3) D[1].go = sim.t; if (n === 6) { let k = 0; for (const d of D) if (d.go > 1e8) d.go = sim.t + 0.8 * k++; }
    if (n === 7) this.votes = this.decided();
    if (n === 4) this.before = this.count();
    return [1, 0.6, 1, 6, 6, 3, 2, 2][n]; // playback speed
  }
  count() { // cubic metres of open cave: what drone 1 lacks from drone 2, and the other way round
    const [a, b] = this.sim.drones.map(d => d.brain.map.state); let x = 0, y = 0; for (let i = 0; i < a.length; i++) { if (b[i] === 1 && !a[i]) x++; else if (a[i] === 1 && !b[i]) y++; } return [x, y];
  }
  decided() { const v = { n: 0, own: 0 }; for (const d of this.sim.drones) if (d.brain.votes) { v.n += d.brain.votes.n; v.own += d.brain.votes.own; } return v; } // how often the trained networks have decided, and how often against the auction
  spot(d, b) { return d.brain.heat.spots.find(s => Math.hypot(s.at[0] - b.c.at[0], s.at[1] - b.c.at[1], s.at[2] - b.c.at[2]) < 2.7); }
  linked() { return this.sim.links.some(l => l[0] === 0 && l[1] === 1); }
  check() { // true once, when the stage has reached the moment worth stopping at
    if (this.hit) return false; const { sim, stage } = this, t = sim.t - this.t0; let ok = false; if (stage >= 3 && stage < 5 && sim.tick % 10 === 0) this.miss = this.count();
    if (stage === 1) ok = t > 3.2;
    if (stage === 2) ok = t > 2 && sim.drones[0].brain.mode === 'explore' && sim.drones[0].brain.list.length > 1 || t > 12;
    if (stage === 3) ok = t > 6 && !this.linked() && this.miss[0] > 1500 && this.miss[1] > 1500;
    if (stage === 4) { if (!this.linked()) { this.since = null; if (this.miss[0] > 100) this.before = this.miss; } else this.since ??= sim.t; ok = this.since !== null && sim.t - this.since > 0.6; if (ok) { const now = this.count(); this.gained = this.before.map((v, i) => Math.max(0, v - now[i])); } }
    if (stage === 5) { for (const d of sim.drones.slice(0, 2)) { const b = d.photo && (d.brain.heat.last || []).find(b => b.c && b.d < 11 && b.n > 14 && this.spot(d, b)?.is === 'person'); if (b && !d.down) { this.who = d.id; ok = true; break; } } if (!ok) { const d = sim.drones.slice(0, 2).find(d => d.brain.mode === 'check'); if (d) this.who = d.id; } }
    if (stage === 6) ok = t > 16;
    if (stage === 7) ok = t > 24;
    return this.hit = ok;
  }
  info() {
    const { sim } = this, [a, b] = sim.drones, gap = Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]); let n = 0; if (this.stage < 3) for (const i of sim.truth) if (a.brain.map.state[i]) n++;
    const goals = []; for (const d of sim.drones) { const g = !d.down && d.brain.goal; if (g && !goals.some(q => Math.hypot(q[0] - g.at[0], q[1] - g.at[1], q[2] - g.at[2]) < 6)) goals.push(g.at); }
    const w = sim.drones[this.who ?? 0], S = w.brain.heat.spots, see = (w.brain.heat.last || []).filter(b => b.c).map(b => this.spot(w, b)).filter(Boolean).sort((a, b) => b.p - a.p)[0];
    return { who: this.who ?? 0, sure: see ? see.p : 0, rocks: S.filter(s => s.is === 'rock').length, stage: this.stage, hit: this.hit, hits: a.hits || 0, part: n / sim.truth.length, miss: this.miss, gained: this.gained, linked: this.linked(), gap, rock: rockBetween(sim.cave, a.pos, b.pos), targets: goals.length, votes: this.stage === 7 ? (v => ({ n: v.n - this.votes.n, own: v.own - this.votes.own }))(this.decided()) : null,
      list: (a.brain.list || []).map(o => ({ at: o.at, cost: o.cost, pick: !!a.brain.goal && o.cell === a.brain.goal.cell })) };
  }
}
