// Routes through the drone's own map, and the list of openings it could go to. choose.js picks one.
import { FREE, ROCK } from './map.js';

const W = 512; let scratch = null; // working memory, wiped before each use
// Cheapest flight cost from one cell to every cell the drone knows is free. Flying next to rock costs extra.
export function flood(map, start, avoid, squeeze = false) { // squeeze: also try narrow gaps that look like rock but let light through, at a high price
  if (!scratch || scratch.cost.length !== map.N) { const nb = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) if (a || b || c) nb.push([a + b * map.sy + c * map.sz, [0, 10, 14, 17][Math.abs(a) + Math.abs(b) + Math.abs(c)], a, b * map.sy, c * map.sz]); scratch = { cost: new Int32Array(map.N), from: new Int32Array(map.N), nb: Int32Array.from(nb.flat()), q: Array.from({ length: W }, () => new Int32Array(1024)), len: new Int32Array(W) }; }
  const { cost, from, q, len, nb } = scratch, { state, nearRock, flown } = map, fine = map.cell < 1; cost.fill(1e9); len.fill(0);
  cost[start] = 0; from[start] = -1; q[0][0] = start; len[0] = 1; let left = 1;
  for (let d = 0; left > 0; d++) { const s = d % W; while (len[s]) { const i = q[s][--len[s]]; left--; if (cost[i] !== d) continue; const fi = flown[i];
    for (let k = 0; k < 130; k += 5) { const j = i + nb[k], w = nb[k + 1]; let extra = 0; if (state[j] !== FREE) { if (!squeeze || !map.tight(j)) continue; extra = fine ? 120 : 40; } const r = fine && flown[j] ? 0 : nearRock[j], e = d + w + (r ? w * (r < 3 ? r : 3) : 0) + avoid[j] + extra; if (e >= cost[j]) continue;
      if (w > 10 && !squeeze && !(fi && flown[j])) { const a = nb[k + 2], b = nb[k + 3], c = nb[k + 4]; if ((a && state[i + a] === ROCK) || (b && state[i + b] === ROCK) || (c && state[i + c] === ROCK)) continue; } // no squeezing diagonally past a corner
      cost[j] = e; from[j] = i; const h = e % W; let B = q[h]; if (len[h] === B.length) { const M = new Int32Array(B.length * 2); M.set(B); q[h] = B = M; } B[len[h]++] = j; left++; } } }
  return scratch;
}
export function pathTo(s, goal) { const p = []; for (let i = goal; i >= 0 && p.length < 4000; i = s.from[i]) p.push(i); return p.reverse(); }

// Group touching frontier cells into openings, and drop specks too small to fly to.
export function openings(map, s, givenUp) {
  const m1 = map.cell, min = 5 / m1, seen = new Set(), out = []; const { sy, sz, edges } = map;
  for (const e of edges) {
    if (seen.has(e) || s.cost[e] >= 1e9) continue; seen.add(e); const c = [e]; let best = e, sum = [0, 0, 0], tired = 0;
    for (let k = 0; k < c.length; k++) { const i = c[k]; if (givenUp[i]) tired++; const p = map.centre(i); sum[0] += p[0]; sum[1] += p[1]; sum[2] += p[2];
      if (c.length < 400 / m1) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) { const j = i + a + b * sy + d * sz; if (!seen.has(j) && edges.has(j) && s.cost[j] < 1e9) { seen.add(j); c.push(j); } } }
    if (c.length - tired < min) continue;
    const m = sum.map(v => v / c.length); let bd = 1e9; for (const i of c) { if (givenUp[i]) continue; const p = map.centre(i), q = Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]) + map.nearRock[i] * 1.5; if (q < bd) { bd = q; best = i; } }
    out.push({ cell: best, size: c.length * m1 * m1, cost: s.cost[best] / 10 * m1, at: map.centre(best) });
  }
  return out;
}
// A place to hover for a good look at a warm spot: close, reachable, with a clear line to it, and not somewhere it has already looked from.
export function lookout(map, s, at, views) {
  const c = map.cell, R = Math.round(6 / c), o = [0, 0, 0], d = [0, 0, 0]; let best = null, low = 1e9;
  for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let e = -Math.round(1 / c); e <= 5 / c; e++) { const i = map.index(at[0] + a * c, at[1] + b * c, at[2] + e * c); if (i < 0 || s.cost[i] >= 1e9 || map.nearRock[i]) continue;
    map.centre(i, o); const L = Math.hypot(o[0] - at[0], o[1] - at[1], o[2] - at[2]); if (L < 2.5 || L > 7 || o[2] - at[2] > L * 0.8) continue; const v = s.cost[i] / 10 * c + Math.abs(L - 4) * 2; if (v >= low) continue; if (views.some(q => Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]) < 2.5)) continue;
    for (let k = 0; k < 3; k++) d[k] = (at[k] - o[k]) / L; const seen = map.look(o, d, 32); if (seen < L - 1.4) continue; low = v; best = { cell: i, size: 1, cost: s.cost[i] / 10 * c, at: map.centre(i), spot: at.slice() }; }
  return best;
}
