// THE TRUE CAVE. Only the referee side (world/) may touch this: never import it from brain/.
// The cave is stored as one number per half-metre cell: distance to the nearest rock (positive in air, negative in rock).
import { rng } from '../rng.js';

export const CELL = 0.5, SIZE = [200, 200, 60];
const NX = SIZE[0] / CELL + 1, NY = SIZE[1] / CELL + 1, NZ = SIZE[2] / CELL + 1, Q = 256; // Q: fixed-point steps per metre
const SY = NX, SZ = NX * NY;

function makeNoise(r) { // smooth 3D noise in -1..1, from a repeating 64^3 table
  const T = new Float32Array(64 * 64 * 64); for (let i = 0; i < T.length; i++) T[i] = r() * 2 - 1;
  return (x, y, z) => {
    const xf = Math.floor(x), yf = Math.floor(y), zf = Math.floor(z); let u = x - xf, v = y - yf, w = z - zf;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const x0 = xf & 63, x1 = (xf + 1) & 63, y0 = (yf & 63) << 6, y1 = ((yf + 1) & 63) << 6, z0 = (zf & 63) << 12, z1 = ((zf + 1) & 63) << 12;
    const a = T[x0 + y0 + z0], b = T[x1 + y0 + z0], c = T[x0 + y1 + z0], d = T[x1 + y1 + z0], e = T[x0 + y0 + z1], f = T[x1 + y0 + z1], g = T[x0 + y1 + z1], h = T[x1 + y1 + z1];
    const p = a + (b - a) * u, q = c + (d - c) * u, s = e + (f - e) * u, t = g + (h - g) * u, m = p + (q - p) * v, n = s + (t - s) * v;
    return m + (n - m) * w;
  };
}
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
const smin = (a, b, k) => -smax(-a, -b, k);

// Layout: chambers joined by winding tunnels, with a few loops and dead ends.
function layout(r) {
  const rooms = [{ x: 14, y: 100 + r.range(-25, 25), z: r.range(26, 36), rx: 8, ry: 8, rz: 5 }];
  rooms.push({ x: r.range(105, 145), y: r.range(70, 130), z: 27, rx: r.range(21, 26), ry: r.range(17, 22), rz: r.range(13, 16), hall: true });
  for (let t = 0; t < 4000 && rooms.length < 13; t++) {
    const rx = r.range(7, 15), c = { x: r.range(20, 180), y: r.range(20, 180), z: r.range(14, 46), rx, ry: rx * r.range(0.65, 1.2), rz: r.range(4.5, 9) };
    if (c.z - c.rz < 6 || c.z + c.rz > 54) continue;
    if (rooms.every(o => Math.hypot(o.x - c.x, o.y - c.y, (o.z - c.z) * 1.2) > 17 + (o.rx + c.rx) * 0.95)) rooms.push(c);
  }
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, 1.8 * (a.z - b.z)), links = [], has = new Set(), key = (i, j) => Math.min(i, j) * 99 + Math.max(i, j);
  const inT = [0], out = rooms.map((_, i) => i).slice(1);
  while (out.length) { // shortest tree that joins every chamber
    let best = [1e9]; for (const i of inT) for (const j of out) { const q = d(rooms[i], rooms[j]) + (i === 0 && inT.length > 2 ? 60 : 0); if (q < best[0]) best = [q, i, j]; }
    links.push([best[1], best[2]]); has.add(key(best[1], best[2])); inT.push(best[2]); out.splice(out.indexOf(best[2]), 1);
  }
  const extra = []; for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) if (!has.has(key(i, j))) extra.push([d(rooms[i], rooms[j]) * r.range(0.8, 1.3), i, j]);
  extra.sort((a, b) => a[0] - b[0]); for (const e of extra.slice(0, 6)) links.push([e[1], e[2]]);
  return { rooms, links };
}

export function makeCave(seed) {
  const r = rng(seed * 7919 + 13), noise = makeNoise(r), { rooms, links } = layout(r), prims = [], tunnels = [];
  for (const o of rooms) { prims.push({ room: o, lo: [o.x - o.rx, o.y - o.ry, o.z - o.rz], hi: [o.x + o.rx, o.y + o.ry, o.z + o.rz] }); }
  const tube = (a, b, wide, wig) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(3, Math.round(L / 5)), s = r.range(0, 60), pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, e = Math.sin(Math.PI * t) ** 0.7 * wig, q = t * L / 19;
      const p = [a[0] + (b[0] - a[0]) * t + e * noise(q, s, 1.5), a[1] + (b[1] - a[1]) * t + e * noise(q, s, 7.5), a[2] + (b[2] - a[2]) * t + e * 0.45 * noise(q, s, 13.5)];
      p[0] = Math.min(192, Math.max(8, p[0])); p[1] = Math.min(192, Math.max(8, p[1])); p[2] = Math.min(52, Math.max(7, p[2]));
      p[3] = Math.max(1.9, wide * (1 + 0.5 * noise(q * 2.3, s, 20.5))); pts.push(p);
    }
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[i + 1], R = Math.max(p[3], q[3]); prims.push({ a: p, b: q, lo: [0, 1, 2].map(k => Math.min(p[k], q[k]) - R), hi: [0, 1, 2].map(k => Math.max(p[k], q[k]) + R) }); }
    tunnels.push(pts); return pts;
  };
  const foot = o => [o.x, o.y, o.z - 0.25 * o.rz];
  for (const [i, j] of links) tube(foot(rooms[i]), foot(rooms[j]), r.range(2.2, 3.9), r.range(9, 20));
  for (let i = 0; i < 7; i++) { // dead ends
    const T = tunnels[Math.floor(r() * links.length)], p = T[Math.floor(T.length * r.range(0.3, 0.7))], an = r.range(0, 6.283), L = r.range(16, 34);
    const e = [p[0] + Math.cos(an) * L, p[1] + Math.sin(an) * L, p[2] + r.range(-9, 9)]; if (e[0] < 12 || e[0] > 188 || e[1] < 12 || e[1] > 188 || e[2] < 9 || e[2] > 50) continue;
    tube([p[0], p[1], p[2]], e, r.range(2, 2.8), 8); prims.push({ room: { x: e[0], y: e[1], z: e[2], rx: r.range(3, 6), ry: r.range(3, 6), rz: r.range(2.5, 4) }, lo: [e[0] - 6, e[1] - 6, e[2] - 4], hi: [e[0] + 6, e[1] + 6, e[2] + 4] });
  }

  const D = new Int16Array(NX * NY * NZ).fill(-4 * Q), B = 8, PAD = 5; // work in 4 m blocks, skipping solid rock
  for (let bz = 0; bz < NZ; bz += B) for (let by = 0; by < NY; by += B) for (let bx = 0; bx < NX; bx += B) {
    const lo = [bx * CELL, by * CELL, bz * CELL], near = prims.filter(p => p.lo[0] - PAD < lo[0] + 4 && p.hi[0] + PAD > lo[0] && p.lo[1] - PAD < lo[1] + 4 && p.hi[1] + PAD > lo[1] && p.lo[2] - PAD < lo[2] + 4 && p.hi[2] + PAD > lo[2]);
    if (!near.length) continue;
    for (let k = bz; k < Math.min(bz + B, NZ); k++) for (let j = by; j < Math.min(by + B, NY); j++) for (let i = bx; i < Math.min(bx + B, NX); i++) {
      const x = i * CELL, y = j * CELL, z = k * CELL; let d = -50, R = 2, top = -50;
      for (const p of near) {
        let q, rad, fl;
        if (p.room) {
          const o = p.room, ax = (x - o.x) / o.rx, ay = (y - o.y) / o.ry, az = (z - o.z) / o.rz, k0 = Math.hypot(ax, ay, az), k1 = Math.hypot(ax / o.rx, ay / o.ry, az / o.rz);
          q = k1 < 1e-6 ? Math.min(o.rx, o.ry, o.rz) : k0 * (1 - k0) / k1; rad = o.rz; fl = z - (o.z - 0.55 * o.rz);
        } else {
          const { a, b } = p, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], t = Math.min(1, Math.max(0, ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz)));
          const cz = a[2] + uz * t; rad = a[3] + (b[3] - a[3]) * t; q = rad - Math.hypot(x - a[0] - ux * t, y - a[1] - uy * t, z - cz); fl = z - (cz - 0.62 * rad);
        }
        q = smin(q, fl, 1.2); // silted-up floor
        if (q > top) { top = q; R = rad; } d = smax(d, q, 2.2);
      }
      if (d > -3.5) {
        const A = Math.min(1, Math.max(0.3, (R - 1) / 5)), warp = noise(x / 23, y / 23, z / 23 + 9);
        d += A * (2.1 * noise(x / 11, y / 11, z / 9) + 0.95 * noise(x / 4.3 + 7, y / 4.3, z / 3.4)) + (0.25 + 0.2 * A) * noise(x / 1.7, y / 1.7 + 5, z / 1.5);
        const st = z * 0.55 + warp * 2.2, f = st - Math.floor(st); d += 0.45 * A * (Math.abs(f * 2 - 1) - 0.5); // rock layers
      }
      const edge = Math.min(x, y, z, SIZE[0] - x, SIZE[1] - y, SIZE[2] - z) - 2; d = Math.min(d, edge);
      D[i + j * SY + k * SZ] = Math.round(Math.max(-4, Math.min(30, d)) * Q);
    }
  }
  const cave = { seed, D, rooms, links, tunnels, cell: CELL, org: [0, 0, 0], n: [NX, NY, NZ] };
  // Stalactites hang from chamber roofs, stalagmites stand below them, and some have joined into columns.
  const cone = (x, y, z0, z1, rad) => { // thick at z0, thin at z1
    const h = Math.abs(z1 - z0), s = Math.sign(z1 - z0), R = rad + 3, up = Math.max(z0, z1) + 1, dn = Math.min(z0, z1) - 1;
    for (let k = Math.max(0, Math.floor(dn / CELL)); k <= Math.min(NZ - 1, up / CELL); k++) for (let j = Math.max(0, Math.floor((y - R) / CELL)); j <= Math.min(NY - 1, (y + R) / CELL); j++) for (let i = Math.max(0, Math.floor((x - R) / CELL)); i <= Math.min(NX - 1, (x + R) / CELL); i++) {
      const t = (k * CELL - z0) * s / h, w = rad * Math.max(0, 1 - t) ** 0.75 * (1 + 0.18 * Math.sin(k * 1.9 + x)), d = t > 1 ? Math.hypot(Math.hypot(i * CELL - x, j * CELL - y), (t - 1) * h) : Math.hypot(i * CELL - x, j * CELL - y) - w, n = i + j * SY + k * SZ;
      D[n] = Math.round(smin(D[n] / Q, d, 0.5) * Q);
    }
  };
  for (const o of rooms.slice(1)) for (let i = 0, n = Math.round(o.rx * o.ry * (o.hall ? 0.09 : 0.13)); i < n; i++) {
    const a = r.range(0, 6.283), q = Math.sqrt(r()) * 0.9, x = o.x + Math.cos(a) * q * o.rx, y = o.y + Math.sin(a) * q * o.ry; if (dist(cave, x, y, o.z) < 1) continue;
    let top = o.z, bot = o.z; while (top < 58 && dist(cave, x, y, top) > 0) top += 0.25; while (bot > 2 && dist(cave, x, y, bot) > 0) bot -= 0.25;
    const H = top - bot, rad = r.range(0.5, 1.15) * (o.hall ? 1.35 : 1), u = r();
    if (u < 0.12) { cone(x, y, top + 1, bot + H * 0.35, rad * 1.5); cone(x, y, bot - 1, top - H * 0.35, rad * 1.7); }
    else { if (u < 0.85) cone(x, y, top + 1, top - H * r.range(0.15, 0.5), rad); if (u > 0.45) cone(x, y, bot - 1, bot + H * r.range(0.1, 0.35), rad * 1.3); }
  }
  // Launch pad on the entrance chamber's floor.
  const e = rooms[0]; let z = e.z; while (dist(cave, e.x, e.y, z) > 0.6) z -= 0.1; cave.start = [e.x, e.y, z];
  return cave;
}

// A cave made from a real survey (see train/course.py): the same kind of grid, read from a file.
export async function loadCave(bytes) {
  const b = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), L = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, L))), D = new Int16Array(b, 4 + L), nx = h.n[0];
  for (let i = 0; i < D.length; i++) if (i % nx) D[i] += D[i - 1]; // stored as differences, which pack smaller
  return { ...h, real: true, D, rooms: [], links: [], tunnels: [] };
}
export const fresh = c => ({ ...c, D: c.D.slice() }); // a copy to fly in, because tunnels can be brought down

export function dist(c, x, y, z) { // metres to the nearest rock, blended between the 8 surrounding samples
  const { D, cell, org, n: N } = c, SY = N[0], SZ = SY * N[1]; x = (x - org[0]) / cell; y = (y - org[1]) / cell; z = (z - org[2]) / cell; if (!(x > 0 && y > 0 && z > 0 && x < N[0] - 1 && y < N[1] - 1 && z < N[2] - 1)) return -1;
  const i = x | 0, j = y | 0, k = z | 0, u = x - i, v = y - j, w = z - k, n = i + j * SY + k * SZ;
  const a = D[n] + (D[n + 1] - D[n]) * u, b = D[n + SY] + (D[n + SY + 1] - D[n + SY]) * u, e = D[n + SZ] + (D[n + SZ + 1] - D[n + SZ]) * u, f = D[n + SZ + SY] + (D[n + SZ + SY + 1] - D[n + SZ + SY]) * u;
  const p = a + (b - a) * v, q = e + (f - e) * v; return (p + (q - p) * w) / Q;
}
export function normal(c, x, y, z, o) { // direction pointing from the rock into the air
  const h = 0.3, a = dist(c, x + h, y, z) - dist(c, x - h, y, z), b = dist(c, x, y + h, z) - dist(c, x, y - h, z), d = dist(c, x, y, z + h) - dist(c, x, y, z - h), l = Math.hypot(a, b, d) || 1; o[0] = a / l; o[1] = b / l; o[2] = d / l; return o;
}
export function ray(c, x, y, z, dx, dy, dz, max) { // distance along a laser beam to the first rock, or -1 if nothing within max
  const { D, cell, org, n: N } = c, NX = N[0], NY = N[1], NZ = N[2], SY = NX, SZ = NX * NY, x0 = x, y0 = y, z0 = z; let t = 0, d = 0, pt = 0; x = (x - org[0]) / cell; y = (y - org[1]) / cell; z = (z - org[2]) / cell; const ex = dx / cell, ey = dy / cell, ez = dz / cell;
  for (let s = 0; s < 160; s++) {
    const X = x + ex * t, Y = y + ey * t, Z = z + ez * t;
    if (!(X > 0 && Y > 0 && Z > 0 && X < NX - 1 && Y < NY - 1 && Z < NZ - 1)) d = -1;
    else { const i = X | 0, j = Y | 0, k = Z | 0, u = X - i, v = Y - j, w = Z - k, n = i + j * SY + k * SZ, m = n + SZ, a = D[n], b = D[n + SY], e = D[m], f = D[m + SY], p = a + (D[n + 1] - a) * u, q = e + (D[m + 1] - e) * u, P = p + (b + (D[n + SY + 1] - b) * u - p) * v, R = q + (f + (D[m + SY + 1] - f) * u - q) * v; d = (P + (R - P) * w) / Q; }
    if (d < 0.02) { if (d < 0) { x = x0; y = y0; z = z0; let lo = pt, hi = t; for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (dist(c, x + dx * m, y + dy * m, z + dz * m) > 0) lo = m; else hi = m; } t = hi; } return t <= max ? t : -1; }
    pt = t; t += d * 0.75 + 0.02; if (t > max) return -1;
  }
  return t;
}
export function reachable(c, { n, cell }) { // every map cell a drone could ever get to: used only for scoring
  const room = c.room || 0.5, A = new Uint8Array(n[0] * n[1] * n[2]), id = (i, j, k) => i + n[0] * (j + n[1] * k), st = [c.start.map((v, i) => Math.floor((v + (i === 2 ? 1.2 : 0)) / cell))], list = [];
  if (c.real) { // tight passages: follow them on the cave's own finer grid, with room for a drone's body, and count every map cell that has some of that space in it
    const { D, org } = c, [a, b, e] = c.n, N = [1, -1, a, -a, a * b, -a * b], S = new Uint8Array(D.length), q = [Math.round((c.start[0] - org[0]) / c.cell) + a * (Math.round((c.start[1] - org[1]) / c.cell) + b * Math.round((c.start[2] + 1.2 - org[2]) / c.cell))], min = room * Q; S[q[0]] = 1; A.fill(0);
    while (q.length) { const i = q.pop(), g = id(...[i % a, Math.floor(i / a) % b, Math.floor(i / a / b)].map((v, k) => Math.floor((v * c.cell + org[k]) / cell))); if (!A[g]) { A[g] = 1; list.push(g); } for (const o of N) if (!S[i + o] && D[i + o] >= min) { S[i + o] = 1; q.push(i + o); } } return Int32Array.from(list);
  }
  A[id(...st[0])] = 1;
  while (st.length) { const [i, j, k] = st.pop(); list.push(id(i, j, k)); for (const [a, b, d] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const x = i + a, y = j + b, z = k + d; if (x < 0 || y < 0 || z < 0 || x >= n[0] || y >= n[1] || z >= n[2] || A[id(x, y, z)]) continue; if (dist(c, (x + 0.5) * cell, (y + 0.5) * cell, (z + 0.5) * cell) < room) continue; A[id(x, y, z)] = 1; st.push([x, y, z]); } }
  return Int32Array.from(list);
}
// Places where a tunnel could fall in: along each tunnel, away from the chambers.
export function weakSpots(c) { if (c.weak) return c.weak; const out = []; for (const T of c.tunnels) for (let i = 1; i < T.length - 1; i++) for (const u of [0, 0.5]) { const p = T[i].map((v, k) => v + (T[i + 1][k] - v) * u); if (dist(c, p[0], p[1], p[2]) < 0.5 || c.rooms.some(o => Math.hypot((p[0] - o.x) / (o.rx + 3), (p[1] - o.y) / (o.ry + 3), (p[2] - o.z) / (o.rz + 3)) < 1)) continue; if (Math.hypot(p[0] - c.start[0], p[1] - c.start[1]) < 14 || out.some(o => Math.hypot(p[0] - o.at[0], p[1] - o.at[1], p[2] - o.at[2]) < 11)) continue; out.push({ at: p.slice(0, 3), r: p[3] + 2.6 }); } return out; }
export function collapse(c, { at, r }) { // fills a stretch of tunnel with boulders, and returns which bits of it used to be air
  const was = new Set(), { cell: CELL, org, n: [NX, NY, NZ] } = c, SY = NX, SZ = NX * NY;
  const R = r + 1.5, lo = at.map((v, i) => Math.max(0, Math.floor((v - org[i] - R) / CELL))), hi = at.map((v, i) => Math.min([NX, NY, NZ][i] - 1, Math.ceil((v - org[i] + R) / CELL)));
  for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) { const x = org[0] + i * CELL, y = org[1] + j * CELL, z = org[2] + k * CELL, d = Math.hypot(x - at[0], y - at[1], z - at[2]) - r + 0.8 * Math.sin(x * 1.9) * Math.sin(y * 2.1 + 1) * Math.sin(z * 2.3 + 2), n = i + j * SY + k * SZ; if (d * Q * 0.8 < c.D[n]) { if (d < 0 && c.D[n] > 0) was.add(n); c.D[n] = Math.round(Math.max(-4, d * 0.8) * Q); } }
  return (x, y, z) => was.has(Math.round((x - org[0]) / CELL) + Math.round((y - org[1]) / CELL) * SY + Math.round((z - org[2]) / CELL) * SZ);
}
