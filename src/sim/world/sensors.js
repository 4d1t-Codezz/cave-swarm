// What the real world gives a drone: laser returns, motion, and radio contact. Uses the true cave, so brains may not import it.
import { dist, ray } from './cave.js';
import { bodyHit, nearBodies } from './people.js';

export const LIDAR = { beams: 32, steps: 112, fan: 0.82, spin: 5, range: 40, noise: 0.02 }; // beams in the fan, angles per tick, half-fan (rad), turns per second, metres, metres

// A spinning fan of beams on a tilted axis that slowly turns, so the drone also sees above and below itself.
export function scan(cave, p, t, dt, r, out, people = []) {
  const near = nearBodies(people, p, LIDAR.range); out.body.length = 0;
  const { beams, steps, fan, spin, range, noise } = LIDAR, n = beams * steps, d = out.dir, q = out.range;
  const ta = 0.75, tb = t * 2.3 + out.phase, ax = Math.sin(ta) * Math.cos(tb), ay = Math.sin(ta) * Math.sin(tb), az = Math.cos(ta);
  const ux = Math.cos(ta) * Math.cos(tb), uy = Math.cos(ta) * Math.sin(tb), uz = -Math.sin(ta), vx = -Math.sin(tb), vy = Math.cos(tb);
  for (let s = 0, i = 0; s < steps; s++) {
    const a = 6.283185307 * spin * (t + dt * s / steps), ca = Math.cos(a), sa = Math.sin(a), hx = ux * ca + vx * sa, hy = uy * ca + vy * sa, hz = uz * ca;
    for (let b = 0; b < beams; b++, i++) {
      const e = fan * ((b + 0.5) / beams * 2 - 1), ce = Math.cos(e), se = Math.sin(e), x = hx * ce + ax * se, y = hy * ce + ay * se, z = hz * ce + az * se;
      d[i * 3] = x; d[i * 3 + 1] = y; d[i * 3 + 2] = z; let h = ray(cave, p[0], p[1], p[2], x, y, z, range); if (near.length) { const g = bodyHit(near, p, x, y, z, h < 0 ? range : h); if (g) { h = g.t; out.body.push(i); } } q[i] = h < 0 ? -1 : Math.max(0.05, h + noise * (r() + r() - 1) * 1.7);
    }
  }
  out.n = n; return out;
}
export const newScan = phase => ({ dir: new Float32Array(LIDAR.beams * LIDAR.steps * 3), range: new Float32Array(LIDAR.beams * LIDAR.steps), n: 0, phase, body: [] });

// Flight: a drone cannot turn on the spot. It asks for an acceleration, the motors follow with a lag, and drag and inertia do the rest.
export const BODY = { radius: 0.35, maxAcc: 8, lag: 0.12, drag: 0.12 };
export function fly(cave, s, cmd, dt) {
  const was = cave.real && s.pos.slice();
  const l = Math.hypot(...cmd), k = l > BODY.maxAcc ? BODY.maxAcc / l : 1, f = 1 - Math.exp(-dt / BODY.lag), g = [0, 0, 0];
  for (let i = 0; i < 3; i++) { s.acc[i] += (cmd[i] * k - s.acc[i]) * f; s.vel[i] += (s.acc[i] - BODY.drag * s.vel[i]) * dt; s.pos[i] += s.vel[i] * dt; }
  let d = dist(cave, ...s.pos);
  if (d < BODY.radius) { // touched rock: pushed out, and the speed into the wall is lost
    const h = 0.25, p = s.pos; for (let i = 0; i < 3; i++) { const a = p.slice(), b = p.slice(); a[i] += h; b[i] -= h; g[i] = dist(cave, ...a) - dist(cave, ...b); }
    const m = Math.hypot(...g) || 1, into = (s.vel[0] * g[0] + s.vel[1] * g[1] + s.vel[2] * g[2]) / m;
    for (let i = 0; i < 3; i++) { p[i] += g[i] / m * (BODY.radius - d); if (into < 0) s.vel[i] -= 1.2 * into * g[i] / m; }
    if (into < -0.3) { s.bumps++; s.worst = Math.max(s.worst, -into); }
    if (was && (d = dist(cave, ...p)) < BODY.radius - 0.05 && d <= dist(cave, ...was)) { for (let i = 0; i < 3; i++) { p[i] = was[i]; s.vel[i] *= 0.3; } } // a crack too narrow for its body: it cannot go in
  }
}

export function touch(D, cave) { // two drones cannot be in the same place: if they meet they are pushed apart, and lose the speed they had towards each other
  const R = BODY.radius * 2; for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) { const a = D[i], b = D[j], v = a.pos.map((q, k) => q - b.pos[k]), d = Math.hypot(...v); if (d >= R || !d) continue;
    const into = -v.reduce((s, q, k) => s + q / d * (a.vel[k] - b.vel[k]), 0); if (into > 0.3) { a.knocks = (a.knocks || 0) + 1; b.knocks = (b.knocks || 0) + 1; }
    for (const [o, s] of [[a, 1], [b, -1]]) { const p = o.pos.map((q, k) => q + s * v[k] / d * (R - d) / 2); if (dist(cave, ...p) > BODY.radius - 0.05 || dist(cave, ...p) > dist(cave, ...o.pos)) o.pos = p; if (into > 0) for (let k = 0; k < 3; k++) o.vel[k] += s * v[k] / d * into * 0.6; } }
}

// Battery: hovering costs energy, and so do speed and hard turns. It is deliberately small, so it matters in a cave this size.
export const BATTERY = { hover: 1 / 270, speed: 0.011, push: 0.006, swap: 10 }; // share of a full battery per second, extra for speed squared, extra for acceleration squared, seconds to swap
export const drain = (d, dt) => dt * BATTERY.hover * (1 + BATTERY.speed * (d.vel[0] ** 2 + d.vel[1] ** 2 + d.vel[2] ** 2) + BATTERY.push * (d.acc[0] ** 2 + d.acc[1] ** 2 + d.acc[2] ** 2));

// Radio: reaches RADIO.range in the open, but only through RADIO.rock metres of stone.
export const RADIO = { range: 60, rock: 2 };
export function canTalk(cave, a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (L > RADIO.range) return false;
  let rock = 0; for (let t = 0; t < L; t += 0.5) { const q = t / L; if (dist(cave, a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q) < 0 && (rock += 0.5) > RADIO.rock) return false; }
  return true;
}
export function rockBetween(cave, a, b) { // metres of stone on the straight line between two points: display only
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); let rock = 0; for (let t = 0; t < L; t += 0.5) { const q = t / L; if (dist(cave, a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q) < 0) rock += 0.5; } return rock;
}
