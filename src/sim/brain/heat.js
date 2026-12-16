// Finding people. The drone gets a small noisy heat picture, picks out warm blobs, and keeps a running score for each: how likely is this a person?
// The scoring numbers (W) were fitted on practice caves by tools/fit-heat.mjs. None of the caves used to grade the team were among them.
export const CAM = { w: 64, h: 48, px: 0.02454, pitch: -0.49, turn: 1.45, every: 5, noise: 0.35, fade: 30, range: 35, rock: 12 }; // pixels, radians per pixel, tilt, turn between pictures, ticks between pictures, degrees of noise, metres
export function aim(yaw, u, v, o) { const a = yaw + (CAM.w / 2 - u - 0.5) * CAM.px, e = CAM.pitch + (CAM.h / 2 - v - 0.5) * CAM.px, c = Math.cos(e); o[0] = c * Math.cos(a); o[1] = c * Math.sin(a); o[2] = Math.sin(e); return o; }
export const W = { mean: [-1.604,7.38,0.714,2.098,0.798,0.725,0.103,0.817], sd: [1.261,2.984,0.164,1.341,0.57,0.484,0.147,0.305], w: [1.453,2.299,1.875,1.377,0.166,0.187,-0.47,1.843,0.347,0.135,0.421,-0.388,0.023,-0.104,-0.411,-0.372], b: -0.73 };

export function blobs(img) { // warm spots that stand out from the rock around them
  const { w, h } = CAM, T = img.temp, s = []; for (let i = 0; i < T.length; i += 13) s.push(T[i]); s.sort((a, b) => a - b); const base = s[s.length >> 1], seen = new Uint8Array(T.length), out = [], d = [0, 0, 0];
  for (let i = 0; i < T.length; i++) { if (seen[i] || T[i] < base + 1.7) continue; seen[i] = 1; const q = [i]; let top = 0, sum = 0, x = 0, y = 0, z = 0;
    for (let k = 0; k < q.length; k++) { const j = q[k], u = j % w, v = (j - u) / w, t = T[j] - base; top = Math.max(top, t); sum += t; aim(img.yaw, u, v, d); x += d[0] * t; y += d[1] * t; z += d[2] * t; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const U = u + a, V = v + b, n = U + V * w; if (U < 0 || V < 0 || U >= w || V >= h || seen[n] || T[n] < base + 1.4) continue; seen[n] = 1; q.push(n); } }
    if (q.length < 2 && top < 2.3) continue; const l = Math.hypot(x, y, z), m = q.length; let cu = 0, cv = 0, uu = 0, vv = 0, uv = 0, soft = 0; for (const j of q) { cu += j % w; cv += Math.floor(j / w); if (T[j] - base < top * 0.4) soft++; } cu /= m; cv /= m; for (const j of q) { const a = j % w - cu, b = Math.floor(j / w) - cv; uu += a * a; vv += b * b; uv += a * b; } const k = Math.hypot(uu - vv, 2 * uv), long = Math.sqrt((uu + vv + k + m * 0.1) / (uu + vv - k + m * 0.1));
    out.push({ n: m, top, long, soft: soft / m, avg: sum / m, dir: [x / l, y / l, z / l] }); }
  return out;
}
export const features = (b, d) => { const k = Math.exp(d / CAM.fade); return [Math.log(b.n * CAM.px * CAM.px * d * d), b.top * k, b.avg / b.top, Math.log(b.n), d / 10, Math.log(b.long), b.soft, b.floor || 0]; }; // size, warmth, evenness, pixels, distance, how stretched, how blurred its edge is, whether it sits on the ground
export function weigh(f) { // positive: looks like a person. negative: looks like warm rock
  let s = W.b; for (let i = 0; i < 8; i++) { const v = (f[i] - W.mean[i]) / W.sd[i]; s += W.w[i] * v + W.w[i + 8] * v * v; } return Math.max(-4, Math.min(4, s));
}
const PRIOR = -1.2, odds = p => 1 / (1 + Math.exp(-p));
export class Heat { // one drone's (or the base's) notes on warm spots, filed by who saw them, so nothing is counted twice
  constructor(id, team) { this.id = id; this.lists = Array.from({ length: team }, () => []); this.ver = new Int32Array(team); this.spots = []; }
  look(map, pos, img, t) {
    const mine = this.lists[this.id], hit = new Set(); let news = false;
    this.last = blobs(img).map(b => { const d = map.look(pos, b.dir, 32); b.d = d; if (d < 0.5) return b; const at = pos.map((v, i) => v + b.dir[i] * d); b.floor = map.ground(at); const f = features(b, d), e = weigh(f); b.e = e;
      let c = null, bd = 1.2 + d * 0.08; for (const o of mine) { const q = Math.hypot(o.at[0] - at[0], o.at[1] - at[1], o.at[2] - at[2]); if (q < bd) { bd = q; c = o; } }
      if (!c) { if (e < -2.5) return b; c = { at: at.slice(), L: 0, base: 0, sum: 0, m: 0, n: 0, views: 0, w: 0, d: 99, from: null, t }; mine.push(c); } if (hit.has(c)) return b; hit.add(c); news = true;
      const moved = !c.from || Math.hypot(c.from[0] - pos[0], c.from[1] - pos[1], c.from[2] - pos[2]) > 1.5, cap = v => Math.max(-6, Math.min(6, v)); if (moved) { c.from = pos.slice(); c.base = c.L; c.sum = c.m = 0; if (d < 9) c.views++; } c.sum += e; c.m++; c.L = cap(c.base + 0.7 * c.sum / c.m * (1 - Math.exp(-c.m / 2))); // pictures from one place are averaged, so staring cannot make it surer. Only a new angle can
      const g = 1 / (d * d + 1); c.w += g; for (let i = 0; i < 3; i++) c.at[i] += (at[i] - c.at[i]) * g / c.w; c.n++; c.t = t; c.d = Math.min(c.d, d); b.c = c; return b; });
    for (const c of mine) { if (hit.has(c)) continue; const x = c.at[0] - pos[0], y = c.at[1] - pos[1], z = c.at[2] - pos[2], d = Math.hypot(x, y, z); if (d > 18 || d < 1.5) continue; // it should be in this picture but is not: evidence against, and from close up a lot of it
      let a = Math.atan2(y, x) - img.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); const e = Math.asin(z / d) - CAM.pitch; if (Math.abs(a) > CAM.w * CAM.px * 0.45 || Math.abs(e) > CAM.h * CAM.px * 0.45) continue; const s = map.look(pos, [x / d, y / d, z / d], 32); if (s < d - (d < 9 ? 2.2 : 1.2)) continue; const k = d < 9 ? 0.35 : 0.1; c.L = Math.max(-6, c.L - k); c.base = Math.max(-6, c.base - k); news = true; }
    if (news) { this.ver[this.id]++; this.fuse(); }
  }
  fuse() { const S = []; this.lists.forEach((L, src) => { for (const c of L) { let o = S.find(s => Math.hypot(s.at[0] - c.at[0], s.at[1] - c.at[1], s.at[2] - c.at[2]) < 2.6); if (!o) S.push(o = { at: c.at.slice(), w: 0, L: PRIOR, n: 0, views: 0, d: 99, by: src, t: c.t }); const k = c.w / (o.w + c.w); for (let i = 0; i < 3; i++) o.at[i] += (c.at[i] - o.at[i]) * k; o.w += c.w; o.L += c.L; o.n += c.n; o.views += c.views; if (c.d < o.d) { o.d = c.d; o.by = src; } o.t = Math.max(o.t, c.t); } });
    for (const o of S) { o.p = odds(o.L); o.is = o.p > 0.8 && o.d < 12 ? 'person' : o.p < (o.d < 12 ? 0.1 : 0.04) ? 'rock' : 'maybe'; } this.spots = S; }
  missing(ver) { const o = []; this.ver.forEach((v, s) => { if (v > ver[s]) o.push({ src: s, v, list: this.lists[s].map(c => ({ ...c, at: c.at.slice() })) }); }); return o; }
  merge(parts) { let n = 0; for (const p of parts) if (p.src !== this.id && p.v > this.ver[p.src]) { this.ver[p.src] = p.v; this.lists[p.src] = p.list; n++; } if (n) this.fuse(); }
}
