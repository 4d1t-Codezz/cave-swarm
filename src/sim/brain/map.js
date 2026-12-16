// One drone's own map: a 3D grid of 1 m cells, each unknown, free or rock. Built only from its own laser returns and teammates' messages.
export const UNKNOWN = 0, FREE = 1, ROCK = 2, FLOWN = 3;

export class MyMap {
  constructor(grid, id, team) {
    const [nx, ny, nz] = grid.n; this.n = grid.n; this.cell = grid.cell; this.N = nx * ny * nz; this.sy = nx; this.sz = nx * ny; this.id = id;
    this.state = new Uint8Array(this.N); // what I believe
    this.ev = new Uint8Array(this.N); // laser hits seen in each cell. Three hits make it rock, and rock stays rock: beams skimming a floor must not erase it
    this.flown = new Uint8Array(this.N); // cells a drone has physically flown through: proven passable, whatever the laser says
    this.nearRock = new Uint8Array(this.N); // how many of the 6 neighbours are rock
    this.logs = Array.from({ length: team }, () => new Int32Array(4096)); this.have = new Int32Array(team); // every change, filed under who saw it first-hand
    this.edges = new Set(); this.known = 0; // edges: free cells that touch the unknown ("frontiers")
    this.nb = [1, -1, nx, -nx, nx * ny, -nx * ny];
  }
  index(x, y, z) { const c = this.cell, i = Math.floor(x / c), j = Math.floor(y / c), k = Math.floor(z / c), n = this.n; return i < 1 || j < 1 || k < 1 || i >= n[0] - 1 || j >= n[1] - 1 || k >= n[2] - 1 ? -1 : i + this.sy * j + this.sz * k; }
  centre(i, o = []) { const c = this.cell; o[2] = (Math.floor(i / this.sz) + 0.5) * c; o[1] = (Math.floor(i % this.sz / this.sy) + 0.5) * c; o[0] = (i % this.sy + 0.5) * c; return o; }
  note(src, v) { let L = this.logs[src], n = this.have[src]; if (n === L.length) { const M = new Int32Array(n * 2); M.set(L); this.logs[src] = L = M; } L[n] = v; this.have[src] = n + 1; }
  set(i, s) {
    const old = this.state[i]; if (old === s) return; this.state[i] = s; if (!old) this.known++;
    const d = s === ROCK ? 1 : old === ROCK ? -1 : 0; for (const o of this.nb) { if (d) this.nearRock[i + o] += d; if (this.state[i + o] === FREE) this.check(i + o); } this.check(i);
  }
  check(i) { const S = this.state; if (S[i] === FREE && (!S[i + 1] || !S[i - 1] || !S[i + this.sy] || !S[i - this.sy] || !S[i + this.sz] || !S[i - this.sz])) this.edges.add(i); else this.edges.delete(i); }

  addScan(p, scan) {
    const here = this.index(...p); if (here >= 0 && !this.flown[here]) { this.flown[here] = 1; this.set(here, FREE); this.note(this.id, here * 4 + FLOWN); }
    const { dir, range, n } = scan, c = this.cell, S = this.state, E = this.ev, [nx, ny, nz] = this.n, { sy, sz } = this;
    for (let r = 0, q = 0; r < n; r++, q += 3) {
      const hit = range[r] >= 0, L = hit ? range[r] : 40, dx = dir[q], dy = dir[q + 1], dz = dir[q + 2];
      if (hit) { const i = this.index(p[0] + dx * (L + 0.05), p[1] + dy * (L + 0.05), p[2] + dz * (L + 0.05)); if (i >= 0) { if (S[i] !== ROCK && !this.flown[i] && ++E[i] >= 3) { this.set(i, ROCK); this.note(this.id, i * 4 + ROCK); } } }
      if (r & 1) continue; // every second beam is enough to clear the space it passed through
      let x = Math.floor(p[0] / c), y = Math.floor(p[1] / c), z = Math.floor(p[2] / c); const gx = dx > 0 ? 1 : -1, gy = dy > 0 ? 1 : -1, gz = dz > 0 ? 1 : -1, ix = Math.abs(c / dx), iy = Math.abs(c / dy), iz = Math.abs(c / dz);
      let tx = ((dx > 0 ? x + 1 : x) * c - p[0]) / dx, ty = ((dy > 0 ? y + 1 : y) * c - p[1]) / dy, tz = ((dz > 0 ? z + 1 : z) * c - p[2]) / dz; const end = L - (hit ? 0.9 : 0);
      for (let t = 0; t < end;) {
        if (x < 1 || y < 1 || z < 1 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1) break;
        const i = x + sy * y + sz * z; if (!S[i]) { this.set(i, FREE); this.note(this.id, i * 4 + FREE); }
        if (tx < ty && tx < tz) { t = tx; tx += ix; x += gx; } else if (ty < tz) { t = ty; ty += iy; y += gy; } else { t = tz; tz += iz; z += gz; }
      }
    }
  }
  // Messages: send a teammate only the entries it says it lacks.
  missing(have, cap) { const out = []; for (let s = 0; s < this.have.length; s++) if (this.have[s] > have[s]) { const to = Math.min(this.have[s], have[s] + cap); out.push({ src: s, from: have[s], data: this.logs[s].slice(have[s], to) }); } return out; }
  merge(parts) {
    for (const { src, from, data } of parts) { if (src === this.id || from > this.have[src]) continue; for (let k = this.have[src] - from; k < data.length; k++) { const v = data[k], i = v >> 2, s = v & 3; this.note(src, v); if (s === FLOWN) { this.flown[i] = 1; this.set(i, FREE); } else if (this.state[i] < s && !this.flown[i]) this.set(i, s); } }
  }
}
