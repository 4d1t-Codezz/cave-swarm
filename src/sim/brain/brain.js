// A drone's mind. It is handed its own position, its own laser returns and any radio messages, and nothing else.
// Files in brain/ must not import anything from world/. test/nocheat.test.mjs checks this.
import { MyMap, FREE, ROCK } from './map.js';
import { flood, pathTo, openings, nearestOpening } from './planner.js';

export class Brain {
  constructor({ id, team, grid, home }) {
    this.id = id; this.map = new MyMap(grid, id, team); this.home = home; this.givenUp = new Uint8Array(this.map.N); this.avoid = new Uint8Array(this.map.N); this.best = 1e9; this.since = 0; // avoid: places where it got stuck, so routes through them cost more
    this.mates = new Array(team).fill(null); this.goal = null; this.path = []; this.mode = 'start'; this.next = 0; this.push = [0, 0, 0]; this.still = 0; this.ref = home.slice(); this.left = 0; this.want = [0, 0, 0];
    this.near = Array.from({ length: 5 }, () => new Float32Array(7200)); this.nearN = [0, 0, 0, 0, 0]; this.turn = 0;
  }
  think(t, dt, me) { // me: { pos, vel, scan }
    const { map } = this; this.born ??= t; this.pos = me.pos; this.vel = me.vel; map.addScan(me.pos, me.scan); this.feel(me, dt);
    if (Math.hypot(me.pos[0] - this.ref[0], me.pos[1] - this.ref[1], me.pos[2] - this.ref[2]) > 1) { this.ref = me.pos.slice(); this.still = 0; } else this.still += dt;
    const gone = this.mode === 'explore' && this.goal && !map.edges.has(this.goal.cell);
    if (t >= this.next || (gone && t >= this.next - 0.6)) { this.plan(t); this.next = t + 1; }
    return this.steer(t);
  }
  plan(t) {
    const { map } = this; let s = map.index(...this.pos); if (s < 0) return; 
    if (this.goal && this.mode === 'explore') { // reached it, or stuck, and it is still "unknown": stop trying
      const g = this.goal.at, near = Math.hypot(g[0] - this.pos[0], g[1] - this.pos[1], g[2] - this.pos[2]);
      if ((near < 2 && this.still > 0.8) || this.still > 4) { this.giveUp(this.goal.cell); this.still = 0; }
    }
    if (map.state[s] !== FREE) for (const o of map.nb) if (map.state[s + o] === FREE) { s += o; break; }
    const stuck = this.path.length && t - this.since > 6; // six seconds without getting closer: treat this spot as bad, and route around it or pick something else
    if (stuck) { if (this.goal && this.mode === 'explore') this.giveUp(this.goal.cell); for (const i of this.path.slice(0, 5)) { this.avoid[i] = Math.min(250, this.avoid[i] + 60); for (const o of map.nb) this.avoid[i + o] = Math.min(250, this.avoid[i + o] + 40); } this.since = t; this.best = 1e9; this.stucks = (this.stucks || 0) + 1; }
    const f = flood(map, s, this.avoid), list = openings(map, f, this.givenUp); this.left = list.length; this.list = list;
    const was = this.goal && this.goal.at, mode = this.mode; const pick = nearestOpening(list, this.mates, t, this.goal && this.goal.at);
    if (pick) { this.mode = 'explore'; this.goal = pick; this.path = pathTo(f, pick.cell); this.dist = pick.cost; }
    else {
      if (t < this.born + 5) { this.mode = 'start'; this.goal = null; this.path = []; return; } // just took off: hover and look around first
      let h = map.index(this.home[0], this.home[1], this.home[2] + 1.6); const d = Math.hypot(this.pos[0] - this.home[0], this.pos[1] - this.home[1], this.pos[2] - this.home[2] - 1.6);
      this.goal = null; if (d < 3.5) { this.mode = 'home'; this.path = []; } else { this.mode = 'return'; this.path = f.cost[h] < 1e9 ? pathTo(f, h) : []; this.dist = f.cost[h] / 10; }
    }
    if (this.mode !== mode || (was && this.goal && Math.hypot(was[0] - this.goal.at[0], was[1] - this.goal.at[1], was[2] - this.goal.at[2]) > 4)) { this.best = 1e9; }
    const w = this.path.length; if (!w || w < this.best - 1.5) { this.best = w || 1e9; this.since = t; }
  }
  giveUp(i) { const { map } = this, R = 3; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) { const j = i + a + b * map.sy + c * map.sz; if (j >= 0 && j < map.N) this.givenUp[j] = 1; } }

  feel(me, dt) { // push away from anything the laser measures close by, and remember nearby rock points for braking
    const { dir, range, n } = me.scan, N = this.near, p0 = me.pos; let x = 0, y = 0, z = 0, w = 0, c = 0; const R = 2, slot = this.turn++ % 5, B = N[slot];
    for (let i = 0; i < n; i++) { const r = range[i]; if (r < 0 || r > 7) continue; const j = i * 3;
      if (r < R) { const k = (R / Math.max(r, 0.25) - 1) ** 2; w++; x -= dir[j] * k; y -= dir[j + 1] * k; z -= dir[j + 2] * k; }
      if ((i % 3 === 0 || r < 1.5) && c < 2400) { B[c * 3] = p0[0] + dir[j] * r; B[c * 3 + 1] = p0[1] + dir[j + 1] * r; B[c * 3 + 2] = p0[2] + dir[j + 2] * r; c++; } }
    this.nearN[slot] = c; const q = w ? 5 / Math.sqrt(w * n * 0.12) : 0, f = 1 - Math.exp(-dt / 0.15), p = this.push; p[0] += (x * q - p[0]) * f; p[1] += (y * q - p[1]) * f; p[2] += (z * q - p[2]) * f; const l = Math.hypot(...p); if (l > 1.6) { p[0] *= 1.6 / l; p[1] *= 1.6 / l; p[2] *= 1.6 / l; }
  }
  brake(cmd) { // never close on rock faster than it could stop: overrides everything else
    const { pos, vel, near, nearN } = this; let worst = 0, bx = 0, by = 0, bz = 0;
    for (let s = 0; s < 5; s++) { const B = near[s]; for (let i = 0, e = nearN[s] * 3; i < e; i += 3) {
      const x = B[i] - pos[0], y = B[i + 1] - pos[1], z = B[i + 2] - pos[2], d = Math.sqrt(x * x + y * y + z * z) || 0.01, v = (vel[0] * x + vel[1] * y + vel[2] * z) / d; if (v <= 0.15) continue;
      const over = v - Math.sqrt(2 * 3.6 * Math.max(0, d - 0.6 - v * 0.14)); if (over > worst) { worst = over; bx = x / d; by = y / d; bz = z / d; } } }
    this.braking = worst; if (worst > 0) { const into = Math.max(0, cmd[0] * bx + cmd[1] * by + cmd[2] * bz), k = into + Math.min(8, worst * 9); cmd[0] -= bx * k; cmd[1] -= by * k; cmd[2] -= bz * k; } return cmd;
  }
  clear(a, b) { // is the straight line a-b inside space I know is free?
    const { map } = this, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); for (let t = 0.6; t < L; t += 0.4) { const q = t / L, i = map.index(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q); if (i < 0 || map.state[i] !== FREE || map.nearRock[i] > 1) return false; } return true;
  }
  steer(t) {
    const { map, path, pos, vel } = this, want = this.want; want[0] = want[1] = want[2] = 0;
    if (path.length) {
      let k = 0, bd = 1e9; const c = []; for (let i = 0; i < Math.min(path.length, 24); i++) { map.centre(path[i], c); const d = Math.hypot(c[0] - pos[0], c[1] - pos[1], c[2] - pos[2]); if (d <= bd) { bd = d; k = i; } } if (k > 2) { path.splice(0, k - 1); k = 1; }
      let aim = map.centre(path[Math.min(path.length - 1, k + 1)]); for (let i = k + 2; i < Math.min(path.length, k + 13); i++) { const q = map.centre(path[i]); if (!this.clear(pos, q)) break; aim = q; } this.aim = aim;
      const dx = aim[0] - pos[0], dy = aim[1] - pos[1], dz = aim[2] - pos[2], d = Math.hypot(dx, dy, dz) || 1, rest = d + (path.length - k) * 0.5;
      let room = 14; for (let q = 1; q < 14; q += 0.8) { const i = map.index(pos[0] + dx / d * q, pos[1] + dy / d * q, pos[2] + dz / d * q); if (i < 0 || map.state[i] !== FREE) { room = q; break; } } // never faster than it can stop
      const v = Math.min(6, Math.sqrt(2 * 3.2 * Math.max(0.15, Math.min(room - 0.8, rest))), 1.2 + d * 1.5); want[0] = dx / d * v; want[1] = dy / d * v; want[2] = dz / d * v;
    } else if (this.mode === 'home' || this.mode === 'start') { const h = this.home, up = this.mode === 'start' ? 1.6 : 0.5; want[0] = (h[0] - pos[0]) * 0.8; want[1] = (h[1] - pos[1]) * 0.8; want[2] = (h[2] + up - pos[2]) * 0.8; }
    if (this.mode !== 'home') { want[0] += this.push[0]; want[1] += this.push[1]; want[2] += this.push[2]; }
    for (let m = 0; m < this.mates.length; m++) { const o = this.mates[m]; if (!o || o.parked || t - o.t > 0.7) continue; const a = t - o.t, x = pos[0] - o.pos[0] - o.vel[0] * a, y = pos[1] - o.pos[1] - o.vel[1] * a, z = pos[2] - o.pos[2] - o.vel[2] * a, d = Math.hypot(x, y, z) || 1; if (d > 3) continue; const k = 3 * (3 / Math.max(d, 0.6) - 1); want[0] += (x / d - y / d * 0.5) * k; want[1] += (y / d + x / d * 0.5) * k; want[2] += (z / d + (this.id > m ? 0.3 : -0.3)) * k; }
    return this.brake([(want[0] - vel[0]) * 3.2, (want[1] - vel[1]) * 3.2, (want[2] - vel[2]) * 3.2]);
  }
  // Radio. hello() is the short status shout; reply() answers a teammate's hello with the map pieces it lacks.
  hello(t) { return { id: this.id, t, pos: this.pos.slice(), vel: this.vel.slice(), goal: this.goal && this.goal.at.slice(), parked: this.mode === 'home', have: this.map.have.slice() }; }
  reply(h) { return this.map.missing(h.have, 30000); }
  hear(h, parts) { this.mates[h.id] = h; this.map.merge(parts); }
}
