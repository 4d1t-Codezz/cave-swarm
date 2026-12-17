// How a drone decides which opening to take. The only part that differs between the methods in the benchmark: flying, mapping, battery and person checks are shared.
// Every method gets the same list: openings (and warm spots to check) that the battery can afford. Scores are in "metres": lower is better.
import { trained } from './trained.js';
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const claim = (o, mates, t, K) => { let v = 0; for (const m of mates) if (m && m.goal && t - m.t < 25) { const d = gap(o.at, m.goal); if (d < 22) v += K * (1 - d / 22); } return v; }; // a teammate said it is going there
const lowest = (list, f) => { let best = null, low = 1e9; for (const o of list) { const v = f(o); if (v < low) { low = v; best = o; } } return best; };

// 1. Everyone for themselves: nearest opening, and no attention to where teammates say they are going (maps are still traded).
const solo = (list, b, t, mine) => lowest(list, o => (o.spot ? o.cost - 35 + claim(o, b.mates, t, 60) : o.cost - 4 * Math.log(o.size)) - (mine && gap(o.at, mine) < 6 ? 8 : 0));
// 2. Nearest opening that no teammate has claimed.
const nearest = (list, b, t, mine) => lowest(list, o => { let v = o.spot ? o.cost - 35 : o.cost - 4 * Math.log(o.size); if (mine && gap(o.at, mine) < 6) v -= 8; for (const m of b.mates) if (m && m.goal && t - m.t < 25) { const d = gap(o.at, m.goal); if (d < 22) v += 60 * (1 - d / 22); } return v; });

export const TUNE = { pull: 14, near: 22, stick: 8, fresh: 1.6, spread: 70, tell: 26, person: 50 }; // chosen on practice caves 301 to 312
const DIRS = Array.from({ length: 120 }, (_, i) => { const z = 1 - (2 * i + 1) / 120, a = i * 2.399963, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; });
// How much unknown space might be seen from an opening: look out from it in 120 directions and add up the blank space before any known rock.
export function gain(map, at, R = 14) {
  let sum = 0; for (const d of DIRS) { let blank = 0, v = 0; for (let r = 1; r <= R; r++) { const i = map.index(at[0] + d[0] * r, at[1] + d[1] * r, at[2] + d[2] * r); if (i < 0 || map.state[i] === 2) break; if (!map.state[i]) { blank++; v += r * r; } } if (blank > 2) sum += v; }
  return sum * 4 * Math.PI / DIRS.length; // cubic metres
}
const worth = (o, b) => { const K = b.tune; if (o.tell) return o.cost - K.tell * Math.log(1 + o.cells / 3000) - K.person * Math.min(2, o.people); if (o.gain === undefined) o.gain = o.spot ? 0 : Math.min(gain(b.map, o.at), o.size * 40); return o.spot ? o.cost - 35 : o.cost - K.pull * Math.log(1 + o.gain / 100); };
// 3. Information gain: weigh how much new cave an opening promises against the cost of getting there. Teammates' claims as in method 2.
const info = (list, b, t, mine) => lowest(list, o => worth(o, b) + claim(o, b.mates, t, 60) - (mine && gap(o.at, mine) < 6 ? b.tune.stick : 0));
// 4. Auction: drones in contact radio their scores ("bids") for each opening. Each works through the same bids, best first, so they agree on who takes what without a boss.
const auction = (list, b, t, mine) => {
  const K = b.tune, all = []; for (const o of list) { const v = worth(o, b) - (mine && gap(o.at, mine) < 6 ? K.stick : 0); o.v = v; all.push({ by: b.id, at: o.at, v, o }); }
  b.bids = list.slice().sort((p, q) => p.v - q.v).slice(0, 10).map(o => ({ at: o.at.slice(), v: o.v }));
  b.mates.forEach((m, k) => { if (m && m.bids && k !== b.id && t - m.t < K.fresh) for (const q of m.bids) all.push({ by: k, at: q.at, v: q.v }); });
  const busy = new Set(), taken = [];
  for (;;) { let best = null, low = 1e9; for (const q of all) { if (busy.has(q.by)) continue; let v = q.v; for (const p of taken) { const d = gap(p, q.at); if (d < K.near) v += K.spread * (1 - d / K.near); } if (v < low - 1e-9 || (v < low + 1e-9 && best && q.by < best.by)) { low = v; best = q; } }
    if (!best) return null; if (best.o) return best.o; busy.add(best.by); taken.push(best.at); }
};
// 5. Messenger: the same auction with one more job on the list, taking news back into radio range of the base (errand() in brain.js).
// 6. Trained: a neural network that takes the auction's choice as advice (trained.js).
export const METHODS = { solo, nearest, info, auction, messenger: auction, trained: trained(auction) };
export const BEST = 'messenger'; // the default: won the comparison on caves 501 to 540, by the rule written down in bench/PLAN.md
