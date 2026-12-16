// Runs the simulation off the main thread and streams what happened to the screen.
import { Sim, DT } from './sim/sim.js';
import { Tour } from './sim/tour.js';
import { normal } from './sim/world/cave.js';

const PER = 6; // keep one displayed laser point per 1/6 m, per drone
let sim, speed = 1, paused = false, clock = 0, last = 0, seen, n, pos, aux, birth, live, ln, nm = [0, 0, 0], gen = 0, tour = null, told = -1;
function begin(seed, guided) {
  sim = new Sim({ seed }); tour = guided ? new Tour(sim) : null; told = -1; clock = 0; last = performance.now(); gen++;
  seen = sim.drones.map(() => ({ at: new Int32Array(200 * 200 * 60), bits: [null] })); pos = new Uint16Array(4 * 262144); aux = new Int8Array(4 * 262144); birth = new Float32Array(262144); live = new Float32Array(4 * 262144); n = ln = 0;
  sim.onScan = (d, t) => {
    const { dir, range, n: N } = d.scan, p = d.pos, S = seen[d.id];
    for (let i = 0; i < N; i++) {
      const r = range[i]; if (r < 0) continue; d.hits = (d.hits || 0) + 1; const x = p[0] + dir[i * 3] * r, y = p[1] + dir[i * 3 + 1] * r, z = p[2] + dir[i * 3 + 2] * r;
      if (ln < 262144) { live[ln * 4] = x; live[ln * 4 + 1] = y; live[ln * 4 + 2] = z; live[ln * 4 + 3] = d.id + i / N * 0.999; ln++; }
      const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); if (X < 0 || Y < 0 || Z < 0 || X > 199 || Y > 199 || Z > 59) continue; const c = X + 200 * (Y + 200 * Z); let b = S.at[c]; if (!b) { b = S.at[c] = S.bits.length; S.bits.push(new Uint8Array(27)); }
      const q = Math.floor((x - X) * PER) + PER * (Math.floor((y - Y) * PER) + PER * Math.floor((z - Z) * PER)), B = S.bits[b]; if (B[q >> 3] & (1 << (q & 7)) || n >= 262144) continue; B[q >> 3] |= 1 << (q & 7);
      normal(sim.cave, x, y, z, nm); pos[n * 4] = x / 200 * 65535; pos[n * 4 + 1] = y / 200 * 65535; pos[n * 4 + 2] = z / 200 * 65535; pos[n * 4 + 3] = d.id * 4096 + Math.floor(Math.random() * 4096);
      aux[n * 4] = nm[0] * 127; aux[n * 4 + 1] = nm[1] * 127; aux[n * 4 + 2] = nm[2] * 127; birth[n] = t + DT * i / N; n++;
    }
  };
  postMessage({ type: 'new', gen, seed, start: sim.start, team: sim.team }); flush();
}
function route(b, map) { // planned route, smoothed for display
  const c = b.path.slice(0, 240).map(i => map.centre(i, [])), out = []; if (!c.length) return out; c[0] = b.pos.slice();
  for (let i = 0; i < c.length; i += i + 2 < c.length || i === c.length - 1 ? 2 : 1) { const w = Math.min(4, i, c.length - 1 - i); let x = 0, y = 0, z = 0; for (let k = -w; k <= w; k++) { x += c[i + k][0]; y += c[i + k][1]; z += c[i + k][2]; } out.push(x / (2 * w + 1), y / (2 * w + 1), z / (2 * w + 1)); } return out;
}
function flush() {
  const D = sim.drones, map = sim.map || (sim.map = D[0].brain.map);
  const m = { type: 'tick', gen, t: sim.t, done: sim.done(), links: sim.links, n, pos: pos.slice(0, n * 4), aux: aux.slice(0, n * 4), birth: birth.slice(0, n), live: live.slice(0, ln * 4), knows: D.map(a => D.map(b => sim.knows(a.id, b.id))),
    drones: D.map(d => { const b = d.brain; return { pos: d.pos.slice(), vel: d.vel.slice(), acc: d.acc.slice(), up: sim.t > d.go, mode: b.mode, goal: b.mode === 'explore' && b.goal ? b.goal.at : null, dist: b.dist || 0, size: b.goal ? b.goal.size : 0, left: b.left, bumps: d.bumps, path: route(b, map) }; }) };
  if (sim.tick % 10 < 4 || m.done) m.cov = sim.coverage();
  if (tour) m.tour = tour.info();
  n = ln = 0; postMessage(m, [m.pos.buffer, m.aux.buffer, m.birth.buffer, m.live.buffer]);
}
setInterval(() => {
  if (!sim) return; const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; if (paused || sim.over) return;
  clock += dt * speed; let k = 0; while (sim.t < clock && performance.now() - now < 60 && !paused) { sim.step(); k++; if (tour && tour.check()) { paused = true; clock = sim.t; } } if (clock - sim.t > 0.2) clock = sim.t; if (k) flush(); if (sim.done()) sim.over = true;
}, 12);
onmessage = e => { const m = e.data; if (m.seed !== undefined) begin(m.seed, m.guided); if (m.speed) speed = m.speed; if (m.paused !== undefined) paused = m.paused; if (m.seed !== undefined && m.guided) paused = true; // time waits while the visitor reads the first screen
  if (m.stage && tour) { while (!tour.hit) { sim.step(); tour.check(); } speed = tour.go(m.stage); paused = false; clock = sim.t; } if (m.skip) { while (sim.t < m.skip && !sim.done()) { sim.step(); if (n > 120000) flush(); } clock = sim.t; flush(); } };
