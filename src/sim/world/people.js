// Who and what is warm in the true cave: the lost people, and patches of rock warmed by underground water that can fool the camera. Brains may not import this.
import { rng } from '../rng.js';
import { dist, normal, ray, SIZE } from './cave.js';
import { CAM, aim } from '../brain/heat.js';

const POSES = { // each body part is a capsule: two ends, a radius, and how many degrees warmer than the cave its surface is
  sit: [[[0, 0, 0.28], [0.06, 0, 0.72], 0.19, 8.5], [[0.1, 0.1, 0.16], [0.75, 0.16, 0.13], 0.1, 6], [[0.1, -0.1, 0.16], [0.7, -0.2, 0.13], 0.1, 6], [[0.06, 0, 0.98], [0.07, 0, 1.04], 0.12, 14]],
  lie: [[[-0.1, 0, 0.2], [0.45, 0, 0.2], 0.19, 8.5], [[-0.15, 0.1, 0.13], [-0.95, 0.18, 0.12], 0.1, 6], [[-0.15, -0.1, 0.13], [-0.9, -0.16, 0.12], 0.1, 6], [[0.74, 0, 0.16], [0.8, 0, 0.16], 0.12, 14]],
};
export function placePeople(cave, seed, count, cells) { // cells: places a drone could reach
  const r = rng(seed * 6151 + 77), [nx, ny] = SIZE, at = () => { const c = cells[Math.floor(r() * cells.length)]; return [c % nx + r(), Math.floor(c % (nx * ny) / nx) + r(), Math.floor(c / (nx * ny)) + 0.5]; }, s = cave.start, people = [], n = [0, 0, 0];
  const add = (p, a, warm, pose) => { const ca = Math.cos(a), sa = Math.sin(a), turn = v => [p[0] + v[0] * ca - v[1] * sa, p[1] + v[0] * sa + v[1] * ca, p[2] + v[2]]; people.push({ pos: p, yaw: a, pose, parts: POSES[pose].map(([u, v, rad, t]) => ({ a: turn(u), b: turn(v), rad, t: t * warm })) }); };
  if (cave.people) { for (const q of cave.people) add(q.at, q.yaw, 1, 'sit'); return { people, seeps: cave.vents.map(pos => ({ pos, r: 0.3, t: 10 })) }; } // the real course: DARPA's sitting, heated mannequins, and its wall vents, specified as at least 10 degrees warmer than the air
  for (let k = 0; k < 6000 && people.length < count; k++) {
    const p = at(); while (p[2] > 1 && dist(cave, ...p) > 0.03) p[2] -= 0.03; const roof = ray(cave, p[0], p[1], p[2] + 0.5, 0, 0, 1, 40); normal(cave, ...p, n);
    if (n[2] < 0.9 || roof < 3 || dist(cave, p[0], p[1], p[2] + 1.1) < 0.85 || Math.hypot(p[0] - s[0], p[1] - s[1], p[2] - s[2]) < 38 || people.some(q => Math.hypot(p[0] - q.pos[0], p[1] - q.pos[1], p[2] - q.pos[2]) < 22)) continue;
    const a = r.range(0, 6.283), warm = r.range(0.55, 1); add(p, a, warm, r() < 0.5 ? 'sit' : 'lie');
  }
  const seeps = []; for (let k = 0; k < 2000 && seeps.length < 10; k++) { // warm patches on any rock surface
    const p = at(), d = dist(cave, ...p); if (d > 2.5 || d < 0.1) continue; normal(cave, ...p, n); for (let i = 0; i < 3; i++) p[i] -= n[i] * d; if (people.some(q => Math.hypot(p[0] - q.pos[0], p[1] - q.pos[1], p[2] - q.pos[2]) < 6)) continue; seeps.push({ pos: p, r: r.range(0.18, 0.6), t: r.range(2.5, 10) });
  }
  return { people, seeps };
}
function capsule(p, d, c) { // distance along a beam to a capsule, or -1
  const { a, b, rad } = c, bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], ox = p[0] - a[0], oy = p[1] - a[1], oz = p[2] - a[2], bb = bx * bx + by * by + bz * bz, bd = bx * d[0] + by * d[1] + bz * d[2], bo = bx * ox + by * oy + bz * oz, rd = d[0] * ox + d[1] * oy + d[2] * oz, oo = ox * ox + oy * oy + oz * oz;
  const A = bb - bd * bd, B = bb * rd - bo * bd, C = bb * oo - bo * bo - rad * rad * bb, h = B * B - A * C; if (h < 0) return -1;
  const t = (-B - Math.sqrt(h)) / A, y = bo + t * bd; if (y > 0 && y < bb) return t; const e = y <= 0 ? a : b, ex = p[0] - e[0], ey = p[1] - e[1], ez = p[2] - e[2], m = d[0] * ex + d[1] * ey + d[2] * ez, q = m * m - (ex * ex + ey * ey + ez * ez - rad * rad); return q > 0 ? -m - Math.sqrt(q) : -1;
}
const D = [0, 0, 0];
export const nearBodies = (bodies, p, max) => bodies.filter(b => Math.hypot(b.pos[0] - p[0], b.pos[1] - p[1], b.pos[2] - p[2]) < max + 1);
export function bodyHit(near, p, x, y, z, max) { // first body part a beam meets before max metres
  let best = null; for (const o of near) { const cx = o.pos[0] - p[0], cy = o.pos[1] - p[1], cz = o.pos[2] + 0.5 - p[2], m = cx * x + cy * y + cz * z; if (m < -1.2 || cx * cx + cy * cy + cz * cz - m * m > 1.4) continue; D[0] = x; D[1] = y; D[2] = z; for (const c of o.parts) { const t = capsule(p, D, c); if (t > 0 && t < max && (!best || t < best.t)) best = { t, heat: c.t }; } } return best;
}
// The heat camera: a small, noisy picture. Each pixel is the temperature of whatever its beam meets, faded by dusty air.
export function photo(cave, warm, p, yaw, r) {
  const { w, h, noise, fade, range, rock } = CAM, temp = new Float32Array(w * h), near = nearBodies(warm.people, p, range), seeps = warm.seeps.filter(s => Math.hypot(s.pos[0] - p[0], s.pos[1] - p[1], s.pos[2] - p[2]) < range + 2), d = [0, 0, 0];
  for (let v = 0, i = 0; v < h; v++) for (let u = 0; u < w; u++, i++) {
    aim(yaw, u, v, d); let t = ray(cave, p[0], p[1], p[2], d[0], d[1], d[2], range), T = 0; const b = near.length && bodyHit(near, p, d[0], d[1], d[2], t < 0 ? range : t);
    if (b) { t = b.t; T = b.heat; } else if (t > 0) { const x = p[0] + d[0] * t, y = p[1] + d[1] * t, z = p[2] + d[2] * t; T = 0.45 * Math.sin(x * 0.7 + 1.3 * Math.sin(y * 0.43)) * Math.cos(z * 0.9 + y * 0.31); for (const s of seeps) { const q = ((x - s.pos[0]) ** 2 + (y - s.pos[1]) ** 2 + (z - s.pos[2]) ** 2) / (s.r * s.r); if (q < 9) T += s.t * Math.exp(-q); } }
    temp[i] = rock + (t > 0 ? T * Math.exp(-t / fade) : 0) + noise * r.gauss();
  }
  return { yaw, temp };
}
