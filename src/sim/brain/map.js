// One drone's own map: a 3D grid of small cubes (1 m, or 0.5 m where the passages are tight), each unknown, free or rock. Built only from its own laser returns and teammates' messages.
export const UNKNOWN = 0, FREE = 1, ROCK = 2, FLOWN = 3, BLOCKED = 0; // BLOCKED is only used in messages: "a drone once flew here, but there is rock in the way now"

export class MyMap {
  constructor(grid, id, team) {
    const [nx, ny, nz] = grid.n; this.n = grid.n; this.cell = grid.cell; this.vol = grid.cell ** 3; this.N = nx * ny * nz; this.sy = nx; this.sz = nx * ny; this.id = id;
    this.state = new Uint8Array(this.N); // what I believe
    this.ev = new Uint8Array(this.N); // laser hits seen in each cell. Three hits make it rock, and rock stays rock: beams skimming a floor must not erase it
    this.flown = new Uint8Array(this.N); // cells a drone has physically flown through: proven passable, whatever the laser says
    this.blocked = new Uint8Array(this.N); this.onTrail = new Uint8Array(this.N); this.trail = new Map(); this.lastCell = -1; this.lastFlown = -1; this.caved = 0; this.gaps = new Map(); this.flownAt = new Map(); // trail: the exact lines drones flew, to notice a tunnel that has fallen in
    this.nearRock = new Uint8Array(this.N); // how many of the 6 neighbours are rock
    this.logs = Array.from({ length: team }, () => new Int32Array(4096)); this.have = new Int32Array(team); // every change, filed under who saw it first-hand
    this.edges = new Set(); this.known = 0; this.free = 0; // edges: free cells that touch the unknown ("frontiers")
    this.nb = [1, -1, nx, -nx, nx * ny, -nx * ny];
  }
  index(x, y, z) { const c = this.cell, i = Math.floor(x / c), j = Math.floor(y / c), k = Math.floor(z / c), n = this.n; return i < 1 || j < 1 || k < 1 || i >= n[0] - 1 || j >= n[1] - 1 || k >= n[2] - 1 ? -1 : i + this.sy * j + this.sz * k; }
  centre(i, o = []) { const c = this.cell; o[2] = (Math.floor(i / this.sz) + 0.5) * c; o[1] = (Math.floor(i % this.sz / this.sy) + 0.5) * c; o[0] = (i % this.sy + 0.5) * c; return o; }
  note(src, v) { let L = this.logs[src], n = this.have[src]; if (n === L.length) { const M = new Int32Array(n * 2); M.set(L); this.logs[src] = L = M; } L[n] = v; this.have[src] = n + 1; }
  set(i, s) {
    const old = this.state[i]; if (old === s) return; this.state[i] = s; if (!old) this.known++; if (s === FREE) this.free++; else if (old === FREE) this.free--;
    const d = s === ROCK ? 1 : old === ROCK ? -1 : 0; for (const o of this.nb) { if (d) this.nearRock[i + o] += d; if (this.state[i + o] === FREE) this.check(i + o); } this.check(i);
  }
  check(i) { const S = this.state; if (S[i] === FREE && (!S[i + 1] || !S[i - 1] || !S[i + this.sy] || !S[i - this.sy] || !S[i + this.sz] || !S[i - this.sz])) this.edges.add(i); else this.edges.delete(i); }

  // Distance along a straight line to the first cell this map believes is rock. Negative if it runs into unknown space first.
  look(p, d, max) {
    const S = this.state, c = this.cell; let x = Math.floor(p[0] / c), y = Math.floor(p[1] / c), z = Math.floor(p[2] / c), t = 0; const gx = d[0] > 0 ? 1 : -1, gy = d[1] > 0 ? 1 : -1, gz = d[2] > 0 ? 1 : -1, ix = Math.abs(c / d[0]), iy = Math.abs(c / d[1]), iz = Math.abs(c / d[2]); let tx = ((d[0] > 0 ? x + 1 : x) * c - p[0]) / d[0], ty = ((d[1] > 0 ? y + 1 : y) * c - p[1]) / d[1], tz = ((d[2] > 0 ? z + 1 : z) * c - p[2]) / d[2];
    while (t < max) { const i = this.index((x + 0.5) * c, (y + 0.5) * c, (z + 0.5) * c); if (i < 0 || !S[i]) return -1; if (S[i] === ROCK) return Math.min(tx, ty, tz) * 0.5 + t * 0.5; if (tx < ty && tx < tz) { t = tx; tx += ix; x += gx; } else if (ty < tz) { t = ty; ty += iy; y += gy; } else { t = tz; tz += iz; z += gz; } }
    return max;
  }
  // Where to aim inside a cell: through the exact spot a drone flew, or where laser beams got through a partly blocked cell, or else its middle.
  way(i, o = []) { const q = this.nearRock[i] && this.flownAt.get(i); if (q) { o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; return o; } if (this.state[i] === ROCK) { const g = this.gaps.get(i); if (g) { o[0] = g[0] / g[3]; o[1] = g[1] / g[3]; o[2] = g[2] / g[3]; return o; } } return this.centre(i, o); }
  tight(i) { if (this.state[i] !== ROCK || this.blocked[i]) return false; const g = this.gaps.get(i); return !!g && g[3] > 12; } // marked rock, yet plenty of beams pass through: maybe a gap wide enough to squeeze through
  ground(p) { const i = this.index(...p), S = this.state, { sy, sz } = this; if (i < 0) return 0; const R = Math.round(1 / this.cell); let n = 0; for (const o of [1, -1, sy, -sy, 0]) { const a = i + (o + sz) * R, b = a + sz * R; if (S[a] === FREE || S[b] === FREE) n++; } return n / 5; } // how open it is just above this spot: 1 on a floor, low on a wall or roof
  // Flown cells carry the exact spot (to 25 cm) the drone passed through. Two in a row in a drone's log are joined by a line it really flew.
  spot(v) { const i = (v >>> 2) & 0x3fffff, s = v >>> 24, o = this.centre(i), q = this.cell / 4; o[0] += ((s & 3) - 1.5) * q; o[1] += ((s >> 2 & 3) - 1.5) * q; o[2] += ((s >> 4 & 3) - 1.5) * q; return o; }
  join(u, v) { const i = (u >>> 2) & 0x3fffff, j = (v >>> 2) & 0x3fffff, a = this.spot(u), b = this.spot(v); if (i === j || Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])) > 2 * this.cell) return; const s = { a, b, i, j, bad: 0 }; for (let t = 0; t <= 1; t += 0.2) { const c = this.index(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t); if (c < 0) continue; let L = this.trail.get(c); if (!L) this.trail.set(c, L = []); if (!L.includes(s)) L.push(s); this.onTrail[c] = 1; } }
  passed(i, p) { const c = this.cell, q = v => Math.min(3, Math.floor((v / c - Math.floor(v / c)) * 4)); return (FLOWN | i << 2 | (q(p[0]) | q(p[1]) << 2 | q(p[2]) << 4) << 24) >> 0; }
  block(i) { if (this.blocked[i]) return; this.blocked[i] = 1; this.flown[i] = 0; this.caved++; this.set(i, ROCK); }
  hitTrail(c, x, y, z) { // a laser hit right on a line that a drone flew along: rock has fallen there since
    for (const s of this.trail.get(c)) { if (s.bad > 2) continue; const { a, b } = s, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz || 1))); if (Math.hypot(a[0] + ux * t - x, a[1] + uy * t - y, a[2] + uz * t - z) < 0.16 && ++s.bad > 2) for (const i of [s.i, s.j]) if (!this.blocked[i]) { this.block(i); this.note(this.id, i * 4 + BLOCKED); } }
  }

  addScan(p, scan) {
    const here = this.index(...p); if (here >= 0 && here !== this.lastCell) { this.lastCell = here; const v = this.passed(here, p); if (!this.flown[here]) { this.flown[here] = 1; this.flownAt.set(here, p.slice()); this.blocked[here] = 0; this.set(here, FREE); if (this.lastFlown !== -1) { this.note(this.id, this.lastFlown); this.join(this.lastFlown, v); } this.note(this.id, v); } this.lastFlown = v; }
    const { dir, range, n } = scan, c = this.cell, S = this.state, E = this.ev, [nx, ny, nz] = this.n, { sy, sz } = this;
    for (let r = 0, q = 0; r < n; r++, q += 3) {
      const hit = range[r] >= 0, L = hit ? range[r] : 40, dx = dir[q], dy = dir[q + 1], dz = dir[q + 2];
      if (hit) { const X = p[0] + dx * (L + 0.05), Y = p[1] + dy * (L + 0.05), Z = p[2] + dz * (L + 0.05), i = this.index(X, Y, Z); if (i >= 0) { if (this.onTrail[i]) this.hitTrail(i, X, Y, Z); if (S[i] !== ROCK && !this.flown[i] && ++E[i] >= 3) { this.set(i, ROCK); this.note(this.id, i * 4 + ROCK); } } }
      if (r & 1) continue; // every second beam is enough to clear the space it passed through
      let x = Math.floor(p[0] / c), y = Math.floor(p[1] / c), z = Math.floor(p[2] / c); const gx = dx > 0 ? 1 : -1, gy = dy > 0 ? 1 : -1, gz = dz > 0 ? 1 : -1, ix = Math.abs(c / dx), iy = Math.abs(c / dy), iz = Math.abs(c / dz);
      let tx = ((dx > 0 ? x + 1 : x) * c - p[0]) / dx, ty = ((dy > 0 ? y + 1 : y) * c - p[1]) / dy, tz = ((dz > 0 ? z + 1 : z) * c - p[2]) / dz; const end = L - (hit ? 0.9 * c : 0);
      for (let t = 0; t < end;) {
        if (x < 1 || y < 1 || z < 1 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1) break;
        const i = x + sy * y + sz * z; if (!S[i]) { this.set(i, FREE); this.note(this.id, i * 4 + FREE); } else if (S[i] === ROCK && (r & 7) === 0) { const a = t, b = Math.min(tx, ty, tz); if (b < end && b - a > 0.3 * c) { let g = this.gaps.get(i); if (!g) this.gaps.set(i, g = [0, 0, 0, 0]); const m = (a + b) / 2; g[0] += p[0] + dx * m; g[1] += p[1] + dy * m; g[2] += p[2] + dz * m; g[3]++; } }
        if (tx < ty && tx < tz) { t = tx; tx += ix; x += gx; } else if (ty < tz) { t = ty; ty += iy; y += gy; } else { t = tz; tz += iz; z += gz; }
      }
    }
  }
  // Messages: send a teammate only the entries it says it lacks.
  missing(have, cap) { const out = []; for (let s = 0; s < this.have.length; s++) if (this.have[s] > have[s]) { const to = Math.min(this.have[s], have[s] + cap); out.push({ src: s, from: have[s], data: this.logs[s].slice(have[s], to) }); } return out; }
  merge(parts) {
    for (const { src, from, data } of parts) { if (src === this.id || from > this.have[src]) continue; for (let k = this.have[src] - from; k < data.length; k++) { const v = data[k], i = (v >>> 2) & 0x3fffff, s = v & 3, u = this.have[src] ? this.logs[src][this.have[src] - 1] : 0; this.note(src, v); if (s === BLOCKED) this.block(i); else if (s === FLOWN) { if ((u & 3) === FLOWN) this.join(u, v); if (this.blocked[i]) continue; this.flown[i] = 1; if (!this.flownAt.has(i)) this.flownAt.set(i, this.spot(v)); this.set(i, FREE); } else if (this.state[i] < s && !this.flown[i]) this.set(i, s); } }
  }
}
