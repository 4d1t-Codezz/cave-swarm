// A drone's mind. It is handed its own position, its own laser returns and any radio messages, and nothing else.
// Files in brain/ must not import anything from world/. test/nocheat.test.mjs checks this.
import { MyMap, FREE, ROCK } from './map.js';
import { flood, pathTo, openings, lookout } from './planner.js';
import { METHODS, TUNE, BEST } from './choose.js';
import { Heat } from './heat.js';

const SPARE = 0.06; // share of the battery it never plans to use

export class Brain {
  constructor({ id, team, grid, home, method = BEST, tune = {} }) {
    this.method = method; this.tune = { ...TUNE, ...tune }; this.bids = null; this.told = new Int32Array(team); this.toldPeople = []; this.lastBase = null; // told, toldPeople: what the base is known to have, heard from the base or passed on by teammates
    this.id = id; this.map = new MyMap(grid, id, team); this.heat = new Heat(id, team); this.home = home; this.charge = 1; this.perM = 0.00103; this.homeCost = null; this.homeAt = -1; this.views = []; this.tired = []; this.need = 0; this.givenUp = new Uint8Array(this.map.N); this.avoid = new Uint8Array(this.map.N); this.best = 1e9; this.since = 0; // avoid: places where it got stuck, so routes through them cost more
    this.mates = new Array(team + 1).fill(null); this.goal = null; this.path = []; this.mode = 'start'; this.next = 0; this.push = [0, 0, 0]; this.still = 0; this.ref = home.slice(); this.left = 0; this.want = [0, 0, 0];
    this.near = Array.from({ length: 5 }, () => new Float32Array(7200)); this.nearN = [0, 0, 0, 0, 0]; this.turn = 0;
  }
  think(t, dt, me) { // me: { pos, vel, scan, charge, photo }
    const { map } = this; this.born ??= t; this.pos = me.pos; this.vel = me.vel; map.addScan(me.pos, me.scan); this.feel(me, dt); this.charge = me.charge; if (me.photo) this.heat.look(map, me.pos, me.photo, t);
    if (Math.hypot(me.pos[0] - this.ref[0], me.pos[1] - this.ref[1], me.pos[2] - this.ref[2]) > 1) { this.ref = me.pos.slice(); this.still = 0; } else this.still += dt;
    const R2 = this.ref2 ||= me.pos.slice(), far = Math.hypot(me.pos[0] - R2[0], me.pos[1] - R2[1], me.pos[2] - R2[2]) > 2.5; if (far || !this.path.length || this.mode === 'check') { this.ref2 = me.pos.slice(); this.linger = 0; } else this.linger = (this.linger || 0) + dt;
    const C = this.crumbs ||= [], q = C.at(-1); if (!q || Math.hypot(me.pos[0] - q[0], me.pos[1] - q[1], me.pos[2] - q[2]) > 1) { C.push(me.pos.slice()); if (C.length > 12) C.shift(); } // where it has just been: the way out if it gets wedged
    if (this.retreat && (t > this.retreat.until || Math.hypot(...this.retreat.at.map((v, k) => v - me.pos[k])) < 0.7)) { this.retreat = null; this.next = t; }
    const gone = this.mode === 'explore' && this.goal && !map.edges.has(this.goal.cell);
    if (t >= this.next || (gone && t >= this.next - 0.6)) { this.plan(t); this.next = t + 1; }
    return this.steer(t);
  }
  plan(t) {
    const { map } = this; let s = map.index(...this.pos); if (s < 0) return;
    if (this.mode === 'swap') { if (this.charge < 0.995) return; this.mode = 'start'; this.homeAt = -1; } // fresh battery: carry on
    const g = this.goal && this.goal.at, near = g ? Math.hypot(g[0] - this.pos[0], g[1] - this.pos[1], g[2] - this.pos[2]) : 99;
    if (g && this.mode === 'explore' && ((near < 2 && this.still > 0.8) || this.still > 4)) { this.giveUp(this.goal.cell); this.still = 0; } // reached it, or stuck, and it is still "unknown": stop trying
    if (g && this.mode === 'check') { if (near < 1.4) this.seen = (this.seen || 0) + 1; if (this.seen >= 3) { this.views.push(g.slice()); this.seen = 0; } } else this.seen = 0; // three seconds of looking from one place, then try another angle
    if (map.state[s] !== FREE) for (const o of map.nb) if (map.state[s + o] === FREE) { s += o; break; }
    const stuck = this.path.length && (t - this.since > 6 || this.linger > 5 || (this.still > 2.5 && this.path.length > 3 && this.mode !== 'check')); // not getting closer, or pressed against something: treat this spot as bad, back out the way it came, and route around it or pick something else
    if (stuck) { if (this.goal && this.mode === 'explore') this.giveUp(this.goal.cell); if (this.goal && this.mode === 'check') this.tired.push(this.goal.spot); const wedged = this.still > 2.5 && this.crumbs.length > 3; if (wedged) { this.retreat = { at: this.crumbs.at(-4), until: t + 3 }; this.still = 0; } for (const i of this.path.slice(0, 5 / map.cell)) { this.avoid[i] = Math.min(250, this.avoid[i] + (wedged ? 120 : 60)); for (const o of map.nb) this.avoid[i + o] = Math.min(250, this.avoid[i + o] + 40); } this.since = t; this.linger = 0; this.best = 1e9; this.stucks = (this.stucks || 0) + 1; }
    let h = map.index(this.home[0], this.home[1], this.home[2] + 1.6); if (map.state[h] !== FREE) for (const o of map.nb) if (map.state[h + o] === FREE) { h += o; break; }
    if (t >= this.homeAt || this.caves !== map.caved) { this.homeCost = flood(map, h, this.avoid, map.cell < 1).cost.slice(); this.homeAt = t + 4; this.caves = map.caved; } // how far every known place is from base
    let f = flood(map, s, this.avoid, map.cell < 1), list = openings(map, f, this.givenUp); if (!list.length && map.cell === 1) { let far = 0; for (const e of map.edges) if (f.cost[e] >= 1e9) far++; if (far > 12) { f = flood(map, s, this.avoid, true); list = openings(map, f, this.givenUp); } } // it can see cave beyond a gap that looks shut: try to squeeze through
    const m1 = map.cell, back = f.cost[h] / 10 * m1, H = this.homeCost, was = g, mode = this.mode; this.left = list.length; this.list = list;
    this.cut = back > 1e7; this.back = back; const perM = this.perM * 1.12, want = this.want2 = []; this.need = this.cut ? 0 : back * perM + SPARE;
    const atHome = Math.hypot(this.pos[0] - this.home[0], this.pos[1] - this.home[1], this.pos[2] - this.home[2] - 1) < 3.5;
    for (const o of list) want.push(o);
    for (const o of this.heat.spots) { // skip it if the team has already looked from nine places up close, or a teammate is on it
      if (o.is !== 'maybe' || o.views >= 9 || this.mates.some((m, k) => m && m.goal && t - m.t < 45 && (k < this.id || this.mode !== 'check') && Math.hypot(m.goal[0] - o.at[0], m.goal[1] - o.at[1], m.goal[2] - o.at[2]) < 8) || this.tired.some(q => Math.hypot(q[0] - o.at[0], q[1] - o.at[1], q[2] - o.at[2]) < 2.6)) continue; const v = lookout(map, f, o.at, this.views); if (v) want.push(v); else if (o.d < 9) this.tired.push(o.at.slice()); } // warm spots worth a closer look
    const tell = (this.method === 'messenger' || this.method === 'trained') && !this.cut && this.errand(map, f, h); if (tell) want.push(tell);
    let out = false; const ok = want.filter(o => { const b = H[o.cell] < 1e9 ? H[o.cell] / 10 * m1 : o.cost + back; o.home = b; if (this.cut) return true; const trip = (o.cost + b) * perM + SPARE + 0.02; if (trip < this.charge) return true; if (2 * b * perM + SPARE + 0.04 < 1) out = true; return false; }); // can it get there and home again?
    if (mode === 'charge' ? !this.cut : !this.cut && this.charge < this.need + 0.015) return this.goHome('charge', f, h, back, atHome, t, mode);
    this.bids = null; const pick = METHODS[this.method](ok, this, t, g); this.ok = ok;
    if (pick) { if (pick.spot && this.mode !== 'check') this.views = this.views.slice(-24); this.mode = pick.spot ? 'check' : pick.tell ? 'tell' : 'explore'; this.goal = pick; this.path = pathTo(f, pick.cell); this.dist = pick.cost; }
    else {
      if (t < this.born + 5) { this.mode = 'start'; this.goal = null; this.path = []; return; } // just took off: hover and look around first
      return this.goHome(out && this.charge < 0.9 ? 'charge' : 'return', f, h, back, atHome, t, mode);
    }
    this.track(mode, was, t);
  }
  errand(map, f, h) { // is there news the base lacks? Going back towards it until the radio works again is a job like any other
    let cells = 0; for (let s = 0; s < this.told.length; s++) cells += Math.max(0, map.have[s] - this.told[s]); cells *= map.vol;
    const people = this.heat.spots.filter(o => o.is === 'person' && !this.toldPeople.some(p => Math.hypot(p[0] - o.at[0], p[1] - o.at[1], p[2] - o.at[2]) < 4)).length; this.news = { cells, people }; if (cells < 1500 && !people) return null;
    let c = this.lastBase ? map.index(...this.lastBase) : h; if (c < 0 || f.cost[c] >= 1e9 || f.cost[c] * map.cell < 30) c = h; return { cell: h, size: 1, cost: f.cost[c] / 10 * map.cell, at: map.centre(h), tell: true, cells, people };
  }
  goHome(mode, f, h, back, atHome, t, old) {
    const was = this.goal && this.goal.at; this.goal = null; this.mode = mode; this.dist = back; if (atHome) { this.mode = mode === 'charge' ? 'swap' : 'home'; this.path = []; } else this.path = this.cut ? [] : pathTo(f, h); this.track(old, was, t);
  }
  track(mode, was, t) { // is it still making progress?
    if (this.mode !== mode || (was && this.goal && Math.hypot(was[0] - this.goal.at[0], was[1] - this.goal.at[1], was[2] - this.goal.at[2]) > 4)) this.best = 1e9;
    const w = this.path.length; if (!w || w < this.best - 1.5 || (this.mode === 'check' && w < 4)) { this.best = w || 1e9; this.since = t; }
  }
  giveUp(i) { const { map } = this, R = Math.round(3 / map.cell); for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) { const j = i + a + b * map.sy + c * map.sz; if (j >= 0 && j < map.N) this.givenUp[j] = 1; } }

  feel(me, dt) { // push away from anything the laser measures close by, and remember nearby rock points for braking
    const { dir, range, n } = me.scan, N = this.near, p0 = me.pos; let x = 0, y = 0, z = 0, w = 0, c = 0; const tight = this.map.cell < 1, R = tight ? 1 : 2, top = tight ? 0.8 : 1.6, slot = this.turn++ % 5, B = N[slot];
    for (let i = 0; i < n; i++) { const r = range[i]; if (r < 0 || r > 7) continue; const j = i * 3;
      if (r < R) { const k = (R / Math.max(r, 0.25) - 1) ** 2; w++; x -= dir[j] * k; y -= dir[j + 1] * k; z -= dir[j + 2] * k; }
      if ((i % 3 === 0 || r < 1.5) && c < 2400) { B[c * 3] = p0[0] + dir[j] * r; B[c * 3 + 1] = p0[1] + dir[j + 1] * r; B[c * 3 + 2] = p0[2] + dir[j + 2] * r; c++; } }
    this.nearN[slot] = c; const q = w ? 5 / Math.sqrt(w * n * 0.12) : 0, f = 1 - Math.exp(-dt / 0.15), p = this.push; p[0] += (x * q - p[0]) * f; p[1] += (y * q - p[1]) * f; p[2] += (z * q - p[2]) * f; const l = Math.hypot(...p); if (l > top) { p[0] *= top / l; p[1] *= top / l; p[2] *= top / l; } // a gentler push where passages are tight, or it could never go through a doorway
  }
  brake(cmd) { // never close on rock faster than it could stop: overrides everything else. It may always creep, or it could never leave a tight corner
    const { pos, vel, near, nearN } = this; let worst = 0, bx = 0, by = 0, bz = 0;
    for (let s = 0; s < 5; s++) { const B = near[s]; for (let i = 0, e = nearN[s] * 3; i < e; i += 3) {
      const x = B[i] - pos[0], y = B[i + 1] - pos[1], z = B[i + 2] - pos[2], d = Math.sqrt(x * x + y * y + z * z) || 0.01, v = (vel[0] * x + vel[1] * y + vel[2] * z) / d; if (v <= 0.15) continue;
      const over = v - Math.max(0.4, Math.sqrt(2 * 3.6 * Math.max(0, d - 0.6 - v * 0.14))); if (over > worst) { worst = over; bx = x / d; by = y / d; bz = z / d; } } }
    this.braking = worst; if (worst > 0) { const into = Math.max(0, cmd[0] * bx + cmd[1] * by + cmd[2] * bz), k = into + Math.min(6, worst * 6); cmd[0] -= bx * k; cmd[1] -= by * k; cmd[2] -= bz * k; } return cmd;
  }
  clear(a, b) { // is the straight line a-b inside space I know is free?
    const { map } = this, c1 = map.cell, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); for (let t = 0.6 * c1; t < L; t += 0.4 * c1) { const q = t / L, i = map.index(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q); if (i < 0 || map.state[i] !== FREE || map.nearRock[i] > (c1 < 1 ? 0 : 1)) return false; } return true;
  }
  steer(t) {
    const { map, path, pos, vel } = this, c1 = map.cell, want = this.want; want[0] = want[1] = want[2] = 0;
    if (this.retreat) { const a = this.retreat.at, x = a[0] - pos[0], y = a[1] - pos[1], z = a[2] - pos[2], d = Math.hypot(x, y, z) || 1, v = Math.min(2.5, d * 1.5 + 0.3); want[0] = x / d * v; want[1] = y / d * v; want[2] = z / d * v; }
    else if (path.length) {
      let k = 0, bd = 1e9; const c = []; for (let i = 0; i < Math.min(path.length, 24 / c1); i++) { map.way(path[i], c); const d = Math.hypot(c[0] - pos[0], c[1] - pos[1], c[2] - pos[2]); if (d <= bd) { bd = d; k = i; } } if (k > 2) { path.splice(0, k - 1); k = 1; }
      let aim = map.way(path[Math.min(path.length - 1, k + 1)]); for (let i = k + 2; i < Math.min(path.length, k + 13 / c1); i++) { const q = map.way(path[i]); if (!this.clear(pos, q)) break; aim = q; } this.aim = aim;
      const dx = aim[0] - pos[0], dy = aim[1] - pos[1], dz = aim[2] - pos[2], d = Math.hypot(dx, dy, dz) || 1, rest = d + (path.length - k) * 0.5 * c1;
      let room = 14; for (let q = c1; q < 14; q += 0.8 * c1) { const i = map.index(pos[0] + dx / d * q, pos[1] + dy / d * q, pos[2] + dz / d * q); if (i < 0 || map.state[i] !== FREE) { room = q; break; } } // never faster than it can stop
      const v = Math.min(6, Math.sqrt(2 * 3.2 * Math.max(0.15, Math.min(room - 0.8, rest))), 1.2 + d * 1.5); want[0] = dx / d * v; want[1] = dy / d * v; want[2] = dz / d * v;
    } else if (this.mode === 'home' || this.mode === 'swap' || this.mode === 'start') { const h = this.home, up = this.mode === 'start' ? 1.6 : 0.5; want[0] = (h[0] - pos[0]) * 0.8; want[1] = (h[1] - pos[1]) * 0.8; want[2] = (h[2] + up - pos[2]) * 0.8; }
    if (this.mode !== 'home' && this.mode !== 'swap') { want[0] += this.push[0]; want[1] += this.push[1]; want[2] += this.push[2]; }
    for (let m = 0; m < this.mates.length; m++) { const o = this.mates[m]; if (!o || o.parked || t - o.t > 0.7) continue; const a = t - o.t, x = pos[0] - o.pos[0] - o.vel[0] * a, y = pos[1] - o.pos[1] - o.vel[1] * a, z = pos[2] - o.pos[2] - o.vel[2] * a, d = Math.hypot(x, y, z) || 1; if (c1 < 1) { if (d < 2.2) { const k = 1.6 * (2.2 / Math.max(d, 0.6) - 1), w = Math.hypot(x, y) || 1; want[0] += (x / d * 0.5 - y / w * 0.6) * k; want[1] += (y / d * 0.5 + x / w * 0.6) * k; want[2] += (z / d * 0.5 + (this.id > m ? 0.8 : -0.8)) * k; } continue; } // tight passage: keep right, and one goes over the other
      if (d > 3) continue; const k = 3 * (3 / Math.max(d, 0.6) - 1); want[0] += (x / d - y / d * 0.5) * k; want[1] += (y / d + x / d * 0.5) * k; want[2] += (z / d + (this.id > m ? 0.3 : -0.3)) * k; }
    return this.brake([(want[0] - vel[0]) * 3.2, (want[1] - vel[1]) * 3.2, (want[2] - vel[2]) * 3.2]);
  }
  // Radio. hello() is the short status shout; reply() answers a teammate's hello with the map pieces it lacks.
  hello(t) { return { id: this.id, t, pos: this.pos.slice(), vel: this.vel.slice(), goal: this.goal && this.goal.at.slice(), kind: !this.goal ? -1 : this.goal.spot ? 1 : this.goal.tell ? 2 : 0, parked: this.mode === 'home' || this.mode === 'swap', charge: this.charge, have: this.map.have.slice(), ver: this.heat.ver.slice(), tired: this.tired, bids: this.bids, told: this.told, toldPeople: this.toldPeople }; }
  reply(h) { return { map: this.map.missing(h.have, 30000), heat: this.heat.missing(h.ver) }; }
  hear(h, r) { this.mates[h.id] = h; if (h.base) { this.lastBase = this.pos.slice(); this.baseAt = h.t; } const know = h.base ? h.have : h.told; for (let s = 0; s < know.length; s++) if (know[s] > this.told[s]) this.told[s] = know[s]; for (const q of h.toldPeople) if (!this.toldPeople.some(p => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 2)) this.toldPeople.push(q.slice()); if (h.tired) for (const q of h.tired) if (!this.tired.some(p => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1.5)) this.tired.push(q.slice()); // a teammate already gave up on deciding this one
    this.map.merge(r.map); this.heat.merge(r.heat); }
}
