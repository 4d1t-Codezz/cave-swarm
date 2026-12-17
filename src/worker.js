// Runs the simulation off the main thread and streams what happened to the screen.
import { Sim, DT } from './sim/sim.js';
import { Tour } from './sim/tour.js';
import { normal, loadCave, fresh } from './sim/world/cave.js';
import { News } from './news.js';

const PER = 6; // keep one displayed laser point per 1/6 m, per drone
let sim, speed = 1, paused = false, clock = 0, last = 0, seen, n, pos, aux, birth, live, ln, nm = [0, 0, 0], gen = 0, tour = null, news, slow = 0, fine;
function put(x, y, z, id, a, b, c, t) { pos[n * 4] = x / 200 * 65535; pos[n * 4 + 1] = y / 200 * 65535; pos[n * 4 + 2] = z / 200 * 65535; pos[n * 4 + 3] = id * 4096 + Math.floor(Math.random() * 4096); aux[n * 4] = a; aux[n * 4 + 1] = b; aux[n * 4 + 2] = c; birth[n] = t; n++; }
let course = null, asked = 0; // DARPA's real course, loaded the first time somebody asks for it
function begin(seed, guided, method, real) {
  sim = new Sim({ seed, method, cave: real ? fresh(course) : undefined }); tour = guided ? new Tour(sim) : null; news = new News(sim); fine = new Set(); clock = 0; last = performance.now(); gen++;
  seen = sim.drones.map(() => ({ at: new Int32Array(200 * 200 * 60), bits: [null] })); pos = new Uint16Array(4 * 262144); aux = new Int8Array(4 * 262144); birth = new Float32Array(262144); live = new Float32Array(4 * 262144); n = ln = 0;
  sim.onScan = (d, t) => {
    const { dir, range, n: N } = d.scan, p = d.pos, S = seen[d.id];
    const body = new Set(d.scan.body);
    for (let i = 0; i < N; i++) {
      const r = range[i]; if (r < 0) continue; d.hits = (d.hits || 0) + 1; const x = p[0] + dir[i * 3] * r, y = p[1] + dir[i * 3 + 1] * r, z = p[2] + dir[i * 3 + 2] * r;
      if (ln < 262144) { live[ln * 4] = x; live[ln * 4 + 1] = y; live[ln * 4 + 2] = z; live[ln * 4 + 3] = d.id + i / N * 0.999; ln++; }
      if (body.has(i)) { const k = Math.floor(x * 22) + 4400 * (Math.floor(y * 22) + 4400 * Math.floor(z * 22)); if (fine.has(k) || n >= 262144) continue; fine.add(k); put(x, y, z, d.id, -dir[i * 3] * 127, -dir[i * 3 + 1] * 127, -dir[i * 3 + 2] * 127, t + DT * i / N); continue; } // finer dots on a body
      const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); if (X < 0 || Y < 0 || Z < 0 || X > 199 || Y > 199 || Z > 59) continue; const c = X + 200 * (Y + 200 * Z); let b = S.at[c]; if (!b) { b = S.at[c] = S.bits.length; S.bits.push(new Uint8Array(27)); }
      const q = Math.floor((x - X) * PER) + PER * (Math.floor((y - Y) * PER) + PER * Math.floor((z - Z) * PER)), B = S.bits[b]; if (B[q >> 3] & (1 << (q & 7)) || n >= 262144) continue; B[q >> 3] |= 1 << (q & 7);
      normal(sim.cave, x, y, z, nm); put(x, y, z, d.id, nm[0] * 127, nm[1] * 127, nm[2] * 127, t + DT * i / N);
    }
  };
  postMessage({ type: 'new', gen, seed, real: !!real, start: sim.start, team: sim.team, missing: sim.warm.people.length, weak: sim.weak }); flush();
}
function route(b, map) { // planned route, smoothed for display
  const c = b.path.slice(0, 240).map(i => map.centre(i, [])), out = []; if (!c.length) return out; c[0] = b.pos.slice();
  for (let i = 0; i < c.length; i += i + 2 < c.length || i === c.length - 1 ? 2 : 1) { const w = Math.min(4, i, c.length - 1 - i); let x = 0, y = 0, z = 0; for (let k = -w; k <= w; k++) { x += c[i + k][0]; y += c[i + k][1]; z += c[i + k][2]; } out.push(x / (2 * w + 1), y / (2 * w + 1), z / (2 * w + 1)); } return out;
}
function options(d) { // the drone's own short list: what it is weighing up right now
  const b = d.brain; if (d.down || !b.ok || !b.goal || b.goal.tell) return []; const g = b.goal.cell, L = b.ok.filter(o => !o.spot && !o.tell && o.cell !== g).sort((p, q) => (p.v ?? p.cost) - (q.v ?? q.cost)).slice(0, 5); if (b.mode === 'explore') L.unshift(b.goal);
  return L.map(o => { let by = -1; b.mates.forEach((m, k) => { if (m && k < sim.team && m.goal && sim.t - m.t < 25 && Math.hypot(m.goal[0] - o.at[0], m.goal[1] - o.at[1], m.goal[2] - o.at[2]) < 8) by = k; }); return { at: o.at, cost: o.cost, gain: o.gain, pick: o.cell === g, by }; });
}
function flush() {
  const D = sim.drones, map = sim.map || (sim.map = D[0].brain.map);
  const m = { type: 'tick', gen, t: sim.t, done: sim.done(), links: sim.links, fallen: sim.fallen.map(({ rubble, ...f }) => f), n, pos: pos.slice(0, n * 4), aux: aux.slice(0, n * 4), birth: birth.slice(0, n), live: live.slice(0, ln * 4), knows: D.map(a => D.map(b => sim.knows(a.id, b.id))),
    drones: D.map(d => { const b = d.brain; return { pos: d.pos.slice(), vel: d.vel.slice(), acc: d.acc.slice(), up: sim.t > d.go, mode: b.mode, charge: d.charge, down: d.down && d.down.why, back: b.back || 0, cut: !!b.cut, p: b.goal && b.goal.spot ? (b.heat.spots.find(s => Math.hypot(s.at[0] - b.goal.spot[0], s.at[1] - b.goal.spot[1], s.at[2] - b.goal.spot[2]) < 2.7) || {}).p : undefined, goal: b.goal ? b.goal.at : null, opts: options(d), advice: b.vote && b.vote.own && !d.down && ['explore', 'check', 'tell'].includes(b.mode) && sim.t - b.vote.t < 6 ? b.vote.advice : null, dist: b.dist || 0, size: b.goal ? b.goal.size : 0, left: b.left, bumps: d.bumps, path: route(b, map) }; }) };
  news.check(); m.news = news.take(); for (const d of D) if (d.photo && d.photo !== d.sent) { d.sent = d.photo; m.photos ??= {}; m.photos[d.id] = news.picture(d); }
  if (performance.now() - slow > 300 || m.done || m.news.length) { slow = performance.now(); m.cov = sim.coverage(); const s = sim.score(); m.found = s.found.filter(Boolean).length; m.wrong = s.wrong; m.seen = sim.warm.people.filter(p => news.said.some(q => Math.hypot(q[0] - p.pos[0], q[1] - p.pos[1], q[2] - p.pos[2]) < 3)).length; m.spots = [news.spots(news.all), ...D.map(d => news.spots(d.brain.heat))]; m.open = sim.weak.map(w => !sim.fallen.some(f => Math.hypot(f.at[0] - w.at[0], f.at[1] - w.at[1], f.at[2] - w.at[2]) < 12) && D.some(d => d.brain.map.state[map.index(...w.at)] === 1)); m.people = sim.warm.people.filter((p, i) => m.done || news.said.some(q => Math.hypot(q[0] - p.pos[0], q[1] - p.pos[1], q[2] - p.pos[2]) < 4)).map(p => ({ pos: p.pos, parts: p.parts, got: s.found[sim.warm.people.indexOf(p)] })); }
  if (tour) m.tour = tour.info();
  n = ln = 0; postMessage(m, [m.pos.buffer, m.aux.buffer, m.birth.buffer, m.live.buffer]);
}
setInterval(() => {
  if (!sim) return; const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; if (paused || sim.over) return;
  clock += dt * speed; let k = 0; while (sim.t < clock && performance.now() - now < 60 && !paused) { sim.step(); k++; if (tour && tour.check()) { paused = true; clock = sim.t; } } if (clock - sim.t > 0.2) clock = sim.t; if (k) flush(); if (sim.done()) sim.over = true;
}, 12);
onmessage = async e => {
  const m = e.data; if (m.seed !== undefined) { const me = ++asked; if (m.real && !course) { sim = null; try { const r = await fetch(m.real); if (!r.ok) throw 0; course = await loadCave(await r.arrayBuffer()); } catch { if (me === asked) postMessage({ type: 'nocourse' }); return; } if (me !== asked) return; } begin(m.seed, m.guided, m.method, m.real); }
  if (!sim) { if (m.speed) speed = m.speed; return; }
   if (m.kill !== undefined) { news.kill(m.kill); flush(); } if (m.cave !== undefined) { sim.cave_in(m.cave); sim.over = false; flush(); } if (m.speed) speed = m.speed; if (m.paused !== undefined) paused = m.paused; if (m.seed !== undefined && m.guided) paused = true; // time waits while the visitor reads the first screen
  if (m.stage && tour) { while (!tour.hit && tour.stage !== 6) { sim.step(); tour.check(); } speed = tour.go(m.stage); paused = false; clock = sim.t; } if (m.skip) { while (sim.t < m.skip && !sim.done()) { sim.step(); if (n > 120000) flush(); } clock = sim.t; flush(); } };
