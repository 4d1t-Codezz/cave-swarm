import * as THREE from 'three';
import { Cloud, COLORS, LINEAR } from './view/cloud.js';
import { Ribbons, Glows, droneModel } from './view/marks.js';
import { Post } from './view/post.js';
import { makeGuide } from './guide.js';

const $ = q => document.querySelector(q), N = 6, V = (...a) => new THREE.Vector3(...a), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const R = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: false, powerPreference: 'high-performance' }); R.autoClear = false; R.setClearColor(0, 1);
const scene = new THREE.Scene(), top = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, 0.1, 900), post = new Post(R), cloud = new Cloud(scene), rib = new Ribbons(top), glow = new Glows(top); cam.up.set(0, 0, 1); { const l = new THREE.DirectionalLight(0xffffff, 2.2); l.position.set(0.3, 0.5, 1); scene.add(l, new THREE.AmbientLight(0xffffff, 0.7)); }
const W = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const bone = new THREE.Color('#cfd8d6'), Z = V(0, 0, 1), UP = V();
const S = { gen: 0, speed: 1, paused: false, ride: -1, rt: 0, buf: [], cov: 0, start: [0, 0, 0], done: false, seed: 0 };
const view = { yaw: 2.6, pitch: 0.5, dist: 16, at: V(), zoom: 1, rest: 0, ry: 0, rp: 0.12, rd: 2.6, fov: 50 };
const drones = COLORS.map((c, i) => { const m = droneModel(c); scene.add(m); m.visible = false;
  const b = document.createElement('button'); b.style.setProperty('--c', c); b.innerHTML = `<i></i><b>Drone ${i + 1}</b><span></span>`; b.onclick = () => ride(S.ride === i ? -1 : i); $('#team').append(b);
  const g = document.createElement('button'); g.style.setProperty('--c', c); g.textContent = i + 1; g.setAttribute('aria-label', `Ride with drone ${i + 1}`); g.onclick = () => ride(i); g.style.opacity = 0; $('#tags').append(g);
  return { m, row: b, txt: b.querySelector('span'), tag: g, p: V(), v: V(), a: V(), head: V(1, 0, 0), q: new THREE.Quaternion(), trail: [], said: '' }; });

let quality = 1;
function resize() { const d = Math.min(devicePixelRatio, 2) * quality, w = innerWidth, h = innerHeight; R.setPixelRatio(d); R.setSize(w, h, false); post.size(Math.floor(w * d), Math.floor(h * d)); cam.aspect = w / h; rib.u.size.value.set(w * d, h * d).multiplyScalar(1 / Math.max(1, d * 0.9)); glow.u.dpr.value = d; }
addEventListener('resize', resize); resize();

function newCave(seed, guided = false) { S.seed = seed; if (!guided) guide.close(); W.postMessage({ seed, guided, speed: S.speed, paused: false }); S.paused = false; $('#play').textContent = 'Pause'; }
W.onmessage = ({ data: m }) => {
  if (m.type === 'new') { Object.assign(S, { gen: m.gen, rt: 0, buf: [], cov: 0, start: m.start, done: false }); cloud.clear(); drones.forEach(d => { d.trail = []; d.head.set(1, 0, 0); d.m.visible = false; }); ride(-1); Object.assign(view, { yaw: 2.6, pitch: 0.42, dist: 15, zoom: 1, rest: 0 }); view.at.set(m.start[0], m.start[1], m.start[2] + 2); return; }
  if (m.gen !== S.gen) return; cloud.add(m); S.buf.push(m); if (m.tour) guide.hear(m.tour); if (S.buf.length > 60) S.buf.shift(); if (m.cov !== undefined) S.cov = m.cov; S.done = m.done;
};
function ride(i) { S.ride = i; $('#back').hidden = i < 0; view.ry = 0; view.rp = 0.16; drones.forEach((d, k) => d.row.classList.toggle('on', k === i)); speak(); }
function speak() { $('#say').textContent = S.ride >= 0 ? `Riding with drone ${S.ride + 1}. You see only what it knows: what its own laser has hit, and what teammates have told it by radio.` : S.done ? 'The team found nothing left to explore. All six drones are home.' : 'Six drones are exploring a cave none of them has seen, in total darkness. Every dot is one laser hit.'; }

// Pointer: drag turns the view, wheel or pinch zooms.
const C = $('#c'), P = new Map(); C.onpointerdown = e => { C.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); };
C.onpointermove = e => { const o = P.get(e.pointerId); if (!o) return; if (P.size === 2) { const [a, b] = [...P.keys()], d0 = Math.hypot(P.get(a)[0] - P.get(b)[0], P.get(a)[1] - P.get(b)[1]); P.set(e.pointerId, [e.clientX, e.clientY]); zoom(d0 / Math.hypot(P.get(a)[0] - P.get(b)[0], P.get(a)[1] - P.get(b)[1])); return; }
  const dx = (e.clientX - o[0]) / innerHeight, dy = (e.clientY - o[1]) / innerHeight; P.set(e.pointerId, [e.clientX, e.clientY]); if (S.ride >= 0) { view.ry -= dx * 3; view.rp = clamp(view.rp + dy * 3, -1.2, 1.2); } else { view.yaw -= dx * 3.4; view.pitch = clamp(view.pitch + dy * 2.6, -1.4, 1.5); view.rest = 6; } };
C.onpointerup = C.onpointercancel = e => P.delete(e.pointerId); const zoom = k => { if (S.ride >= 0) view.rd = clamp(view.rd * k, 0.02, 9); else view.zoom = clamp(view.zoom * k, 0.08, 2.5); }; C.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0011)); }, { passive: false });
$('#back').onclick = () => ride(-1); $('#fresh').onclick = () => newCave(1 + Math.floor(Math.random() * 9999)); $('#play').onclick = () => { S.paused = !S.paused; W.postMessage({ paused: S.paused }); $('#play').textContent = S.paused ? 'Play' : 'Pause'; };
$('#speeds').onclick = e => { const s = +e.target.dataset.s; if (!s) return; S.speed = s; W.postMessage({ speed: s }); for (const b of $('#speeds').children) b.classList.toggle('on', b === e.target); };
$('#paint').onclick = e => e.target.setAttribute('aria-pressed', String(!(S.paint = !S.paint)) === 'false');
addEventListener('keydown', e => { if (guide.on) { if (e.key === 'ArrowRight') $('#next').click(); else if (e.key === 'Escape') $('#skip').click(); return; } if (e.key === 'Escape') ride(-1); else if (e.key >= '1' && e.key <= '6') ride(+e.key - 1); else if (e.key === ' ' && e.target === document.body) $('#play').click(); });

function status(d) { if (!d.up) return 'Waiting to launch'; if (d.mode === 'start') return 'Taking off'; if (d.mode === 'home') return 'Home, parked'; if (d.mode === 'return') return `Nothing left to explore. Flying home, ${Math.round(d.dist)} m`; if (!d.goal) return 'Looking around'; return d.dist < 7 ? 'Looking into an unexplored opening' : `Flying to an unexplored opening, ${Math.round(d.dist)} m away`; }
const mix = (a, b, k, o) => o.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k), T1 = V(), T2 = V(), M = new THREE.Matrix4(), tq = new THREE.Quaternion();
// Keeps every mapped point on screen, clear of the text, by measuring where the points land and nudging the camera.
const E0 = V(), E1 = V(), E2 = V();
function frameCave(s, dt) {
  const P = cloud.sample; if (view.zoom < 0.5 || (P.length < 20 && !guide.on)) return; cam.updateMatrixWorld(); cam.matrixWorld.extractBasis(E0, E1, E2); const o = cam.position, H = Math.tan(view.fov * Math.PI / 360), w = H * cam.aspect, wide = innerWidth > 760; if (P.length < 20) { const D = view.dist * view.zoom; view.at.set(...S.start).addScaledVector(E0, wide ? -0.36 * w * D : 0).addScaledVector(E1, wide ? 0 : -0.42 * H * D); return; } let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (const p of P) { const x = p[0] - o.x, y = p[1] - o.y, z = p[2] - o.z, d = -(x * E2.x + y * E2.y + z * E2.z); if (d < 2) continue; const u = (x * E0.x + y * E0.y + z * E0.z) / d / w, v = (x * E1.x + y * E1.y + z * E1.z) / d / H; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
  const G = guide.on, L = !wide ? -0.9 : G ? -1 + 2 * (Math.min(470, innerWidth * 0.36) + 110) / innerWidth : -1 + 720 / innerWidth, r = G ? 0.86 : 0.9, B = wide ? -0.84 : G ? 0.1 : -0.35, T = wide ? 0.88 : G ? 0.9 : 0.62, k = Math.max((x1 - x0) / (r - L), (y1 - y0) / (T - B)) * view.zoom, D = view.dist * view.zoom;
  view.dist = clamp(view.dist * Math.pow(Math.max(0.2, k), Math.min(0.5, dt * (k > 1 ? 1.5 : 0.5))), 13, 420); const m = Math.min(0.5, dt * 1.3);
  view.at.addScaledVector(E0, ((x0 + x1) / 2 - (L + r) / 2) * w * D * m).addScaledVector(E1, ((y0 + y1) / 2 - (B + T) / 2) * H * D * m);
}
let last = performance.now(), slow = 0, fast = 0, said = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000, dt = Math.min(0.1, raw); last = now; const B = S.buf; if (!B.length) { R.setRenderTarget(null); R.clear(); return; }
  if (dt > 1 / 45) slow++; else slow = Math.max(0, slow - 1); if (slow > 50 && quality > 0.5 && !app.lock) { quality *= 0.85; slow = -60; resize(); }
  const end = B[B.length - 1].t, want = end - 0.11 * S.speed; if (!S.paused) S.rt += dt * S.speed; if (!S.done) { S.rt += clamp(want - S.rt, -1, 1) * Math.min(1, dt * 3); if (guide.on && guide.info?.hit) S.rt = Math.min(S.rt, end); if (Math.abs(want - S.rt) > 1.5) S.rt = want; S.rt = clamp(S.rt, 0, end); } const t = S.rt;
  let i = B.length - 1; while (i > 0 && B[i - 1].t > t) i--; const b = B[i], a = B[Math.max(0, i - 1)], k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 1;
  rib.begin(); glow.begin(); const riding = S.ride, alone = guide.on && guide.stage > 0 && guide.stage < 5;
  drones.forEach((d, j) => {
    const A = a.drones[j], D = b.drones[j]; mix(A.pos, D.pos, k, d.p); mix(A.vel, D.vel, k, d.v); d.a.lerp(T1.set(...D.acc), Math.min(1, dt * 8)); d.up = D; const sp = Math.hypot(d.v.x, d.v.y); if (sp > 0.6) { T1.set(d.v.x / sp, d.v.y / sp, 0); d.head.lerp(T1, Math.min(1, dt * S.speed * 2.2)); d.head.z = 0; if (d.head.length() < 0.05) d.head.set(T1.x, T1.y, 0.0); d.head.normalize(); }
    UP.set(d.a.x, d.a.y, 9.8).normalize(); T1.copy(d.head).addScaledVector(UP, -d.head.dot(UP)).normalize(); T2.crossVectors(UP, T1); M.makeBasis(T1, T2, UP); tq.setFromRotationMatrix(M); d.q.slerp(tq, Math.min(1, dt * 10)); d.m.position.copy(d.p); d.m.quaternion.copy(d.q); d.m.visible = !(alone && j > 1) && !(riding === j && view.rd < 0.3); if (D.up && D.mode !== 'home') d.m.rot.forEach(r => { r.rotation.z += dt * 60; });
    const c = LINEAR[j], f = cam.position.distanceTo(d.p), seen = (riding < 0 && !(alone && j > 1)) || riding === j || b.links.some(l => l.includes(riding) && l.includes(j));
    if (D.up && (!d.trail.length || t - d.trail[d.trail.length - 1][3] > 0.2)) { d.trail.push([d.p.x, d.p.y, d.p.z, t]); if (d.trail.length > 130) d.trail.shift(); }
    if (riding < 0) for (let q = 1; q < d.trail.length; q++) { const u = d.trail[q - 1], w = d.trail[q]; rib.seg(u[0], u[1], u[2], w[0], w[1], w[2], c, 0.5 * Math.exp((w[3] - t) / 9), 1.2); }
    if (D.goal && (riding < 0 || riding === j) && !(alone && guide.stage > 2)) { const q = D.path; let s = -t * 1.5; for (let n = riding < 0 ? 3 : 6; n < q.length; n += 3) { const L = Math.hypot(q[n] - q[n - 3], q[n + 1] - q[n - 2], q[n + 2] - q[n - 1]); rib.seg(q[n - 3], q[n - 2], q[n - 1], q[n], q[n + 1], q[n + 2], c, riding < 0 ? 0.5 : 0.28, riding < 0 ? -1.1 : 1.1, s); s += L; } glow.dot(D.goal, 20 + 3 * Math.sin(t * 5 + j), c, -0.9); }
    if (seen && riding !== j) glow.dot([d.p.x, d.p.y, d.p.z], clamp(30 * Math.min(1, f / 14), 5, 30), c, D.up ? 1 : 0.5);
    T1.copy(d.p).project(cam); const vis = riding < 0 && T1.z < 1 && t > 0.3 && !(alone && (j > 1 || guide.stage < 3)); d.tag.style.opacity = vis ? 1 : 0; d.tag.style.pointerEvents = vis ? 'auto' : 'none'; d.tag.style.transform = `translate(${(T1.x * 0.5 + 0.5) * innerWidth + 8}px,${(0.5 - T1.y * 0.5) * innerHeight - 5}px)`;
  });
  for (const [x, y] of b.links) if (!alone && (riding < 0 || riding === x || riding === y)) { const p = drones[x].p, q = drones[y].p; rib.seg(p.x, p.y, p.z, q.x, q.y, q.z, bone, 0.11, 1); }
  if (guide.on) guide.draw(b, t, dt);
  // Camera
  const s = Math.min(1, dt * 1.1);
  if (riding >= 0) { const d = drones[riding], yaw = Math.atan2(d.head.y, d.head.x) + view.ry, cp = Math.cos(view.rp); T1.set(Math.cos(yaw) * cp, Math.sin(yaw) * cp, -Math.sin(view.rp)); cam.position.copy(d.p).addScaledVector(T1, -view.rd); cam.position.z += 0.14 + view.rd * 0.07; cam.lookAt(T2.copy(cam.position).add(T1)); view.fov += (80 - view.fov) * Math.min(1, dt * 5); }
  else { view.rest = Math.max(0, view.rest - dt); if (!view.rest) view.yaw += dt * 0.045; frameCave(s, dt); if (t > 4) view.pitch += (view.rest || view.touched ? 0 : 0.72 - view.pitch) * s * 0.12;
    const D = view.dist * view.zoom, cp = Math.cos(view.pitch); cam.position.set(view.at.x + Math.cos(view.yaw) * cp * D, view.at.y + Math.sin(view.yaw) * cp * D, view.at.z + Math.sin(view.pitch) * D); cam.lookAt(view.at); view.fov += (50 - view.fov) * Math.min(1, dt * 5); }
  cam.fov = view.fov; cam.updateProjectionMatrix(); const u = cloud.u; u.eye.value.copy(cam.position); u.now.value = t; u.px.value = post.h / (2 * Math.tan(view.fov * Math.PI / 360)); u.ride.value = riding; u.known.value = guide.on && guide.lens >= 0 ? guide.known : riding < 0 ? [1e9, 1e9, 1e9, 1e9, 1e9, 1e9] : b.knows[riding].map((v, j) => j === riding ? 1e9 : v); const nr = riding >= 0 ? 1 : clamp((125 - view.dist * view.zoom) / 60, 0, 1); u.near.value += (nr - u.near.value) * Math.min(1, dt * 6); cloud.solid.visible = u.near.value > 0.02; u.paint.value += ((S.paint ? 1 : 0) - u.paint.value) * Math.min(1, dt * 6);
  rib.end(); glow.end(); post.render(scene, top, cam, t);
  if (now - said > 200) { said = now; b.drones.forEach((D, j) => { const w = status(D); if (w !== drones[j].said) drones[j].txt.textContent = drones[j].said = w; }); const p = S.cov * 100; $('#pct').textContent = (p > 99.9 ? 100 : Math.floor(p)) + '%'; $('#clock').textContent = `${Math.floor(Math.min(t, end) / 60)}:${String(Math.floor(Math.min(t, end) % 60)).padStart(2, '0')}`; if (S.done !== S.wasDone) { S.wasDone = S.done; speak(); } }
}
const q = new URLSearchParams(location.search), first = +q.get('seed') || 4;
const guide = makeGuide({ S, LINEAR, rib, glow, cam, drones, start: () => newCave(21, true), stage: n => W.postMessage({ stage: n }), leave: () => { for (const b of $('#speeds').children) if (b.dataset.s === '1') b.click(); newCave(first); } });
$('#how').onclick = () => guide.open();
const app = window.app = { guide,  S, view, cam, cloud, post, R, W, ride, newCave, THREE, skip: t => W.postMessage({ skip: t }) };
if (q.has('skip') || q.has('seed')) newCave(first); else guide.open(); requestAnimationFrame(frame);
