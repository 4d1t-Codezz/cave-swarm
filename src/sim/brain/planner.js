// Choosing where to go. Baseline 1: the nearest opening that no teammate has claimed.
import { FREE, ROCK } from './map.js';

const W = 512; let scratch = null; // working memory, wiped before each use
// Cheapest flight cost from one cell to every cell the drone knows is free. Flying next to rock costs extra.
export function flood(map, start, avoid, squeeze = false) { // squeeze: also try narrow gaps that look like rock but let light through, at a high price
  if (!scratch || scratch.cost.length !== map.N) scratch = { cost: new Int32Array(map.N), from: new Int32Array(map.N), q: Array.from({ length: W }, () => []) };
  const { cost, from, q } = scratch, { state, nearRock, flown, sy, sz } = map; cost.fill(1e9); for (const b of q) b.length = 0;
  const nb = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) if (a || b || c) nb.push([a + b * sy + c * sz, [0, 10, 14, 17][Math.abs(a) + Math.abs(b) + Math.abs(c)], a, b * sy, c * sz]);
  cost[start] = 0; from[start] = -1; q[0].push(start); let left = 1;
  for (let d = 0; left > 0; d++) { const B = q[d % W]; while (B.length) { const i = B.pop(); left--; if (cost[i] !== d) continue;
    for (const [o, w, a, b, c] of nb) { const j = i + o; let extra = 0; if (state[j] !== FREE) { if (!squeeze || !map.tight(j)) continue; extra = 40; } if (w > 10 && !squeeze && !(flown[i] && flown[j]) && ((a && state[i + a] === ROCK) || (b && state[i + b] === ROCK) || (c && state[i + c] === ROCK))) continue; // no squeezing diagonally past a corner
      const e = d + w + (nearRock[j] ? w * Math.min(nearRock[j], 3) : 0) + avoid[j] + extra; if (e < cost[j]) { cost[j] = e; from[j] = i; q[e % W].push(j); left++; } } } }
  return scratch;
}
export function pathTo(s, goal) { const p = []; for (let i = goal; i >= 0 && p.length < 4000; i = s.from[i]) p.push(i); return p.reverse(); }

// Group touching frontier cells into openings, and drop specks too small to fly to.
export function openings(map, s, givenUp, min = 5) {
  const seen = new Set(), out = []; const { sy, sz, edges } = map;
  for (const e of edges) {
    if (seen.has(e) || s.cost[e] >= 1e9) continue; seen.add(e); const c = [e]; let best = e, sum = [0, 0, 0], tired = 0;
    for (let k = 0; k < c.length; k++) { const i = c[k]; if (givenUp[i]) tired++; const p = map.centre(i); sum[0] += p[0]; sum[1] += p[1]; sum[2] += p[2];
      if (c.length < 400) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) { const j = i + a + b * sy + d * sz; if (!seen.has(j) && edges.has(j) && s.cost[j] < 1e9) { seen.add(j); c.push(j); } } }
    if (c.length - tired < min) continue;
    const m = sum.map(v => v / c.length); let bd = 1e9; for (const i of c) { if (givenUp[i]) continue; const p = map.centre(i), q = Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]) + map.nearRock[i] * 1.5; if (q < bd) { bd = q; best = i; } }
    out.push({ cell: best, size: c.length, cost: s.cost[best] / 10, at: map.centre(best) });
  }
  return out;
}
export function nearestOpening(list, mates, t, mine) {
  let best = null, low = 1e9;
  for (const o of list) {
    let v = o.spot ? o.cost - 35 : o.cost - 4 * Math.log(o.size); // a possible person comes before new tunnels
    if (mine && Math.hypot(o.at[0] - mine[0], o.at[1] - mine[1], o.at[2] - mine[2]) < 6) v -= 8; // do not dither
    for (const m of mates) if (m && m.goal && t - m.t < 25) { const d = Math.hypot(o.at[0] - m.goal[0], o.at[1] - m.goal[1], o.at[2] - m.goal[2]); if (d < 22) v += 60 * (1 - d / 22); }
    if (v < low) { low = v; best = o; }
  }
  return best;
}
// A place to hover for a good look at a warm spot: close, reachable, with a clear line to it, and not somewhere it has already looked from.
export function lookout(map, s, at, views) {
  const c = map.cell, R = 6, o = [0, 0, 0], d = [0, 0, 0]; let best = null, low = 1e9;
  for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let e = -1; e <= 5; e++) { const i = map.index(at[0] + a * c, at[1] + b * c, at[2] + e * c); if (i < 0 || s.cost[i] >= 1e9 || map.nearRock[i]) continue;
    map.centre(i, o); const L = Math.hypot(o[0] - at[0], o[1] - at[1], o[2] - at[2]); if (L < 2.5 || L > 7 || o[2] - at[2] > L * 0.8) continue; const v = s.cost[i] / 10 + Math.abs(L - 4) * 2; if (v >= low) continue; if (views.some(q => Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]) < 2.5)) continue;
    for (let k = 0; k < 3; k++) d[k] = (at[k] - o[k]) / L; const seen = map.look(o, d, 32); if (seen < L - 1.4) continue; low = v; best = { cell: i, size: 1, cost: s.cost[i] / 10, at: map.centre(i), spot: at.slice() }; }
  return best;
}
