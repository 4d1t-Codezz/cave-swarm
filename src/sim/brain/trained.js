// 6. Trained: a small neural network that learned by practice. It gets the auction's opinion as advice, then gives every job its own score.
// It sees only what this drone knows: its own map, its battery, and what teammates said by radio.
import { unpack, score } from './net.js';
import { WEIGHTS } from './weights.js';
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), PER = 0.00103 * 1.12, HOLD = 3; let net = null;
export const use = text => { net = unpack(text); }; // only for testing other weights
const kind = o => o.spot ? 1 : o.tell ? 2 : o.stay ? 3 : 0;
export function shortlist(list, pick) { // the 10 nearest openings at least 9 m apart, the nearest warm spot, the trip back with news, and waiting right here
  const out = []; for (const o of list.filter(o => !kind(o)).sort((p, q) => p.cost - q.cost)) if (out.length < 10 && !out.some(q => gap(q.at, o.at) < 9)) out.push(o); const spot = list.filter(o => o.spot).sort((p, q) => p.cost - q.cost)[0], tell = list.find(o => o.tell), stay = list.find(o => o.stay);
  if (pick && !kind(pick) && !out.includes(pick)) { const i = out.findIndex(o => gap(o.at, pick.at) < 9); if (i >= 0) out[i] = pick; else if (out.length < 10) out.push(pick); else out[9] = pick; } const s = pick && pick.spot ? pick : spot; if (s) out.push(s); if (tell) out.push(tell); if (stay) out.push(stay); return out;
}
export function describe(list, b, t, mine, pick) {
  const N = b.news || { cells: 0, people: 0 }, log = v => Math.log(1 + v), far = (v, m) => Math.min(v, m), news = log(N.cells / 3000) / 3, met = []; b.mates.forEach((m, k) => { if (m && !m.base && k !== b.id) met.push(m); });
  const jobs = list.map(o => { const k = kind(o); return [far(o.cost, 500) / 100, far(o.home, 500) / 100, log((k ? 0 : o.gain || 0) / 100) / 4, +(k === 0), +(k === 1), +(k === 2), +(!!mine && mine.kind === k && gap(o.at, mine.at) < 6), k === 2 ? news : 0, k === 2 ? far(N.people, 3) / 3 : 0, Math.max(-300, Math.min(600, o.v)) / 100, +(o === pick), b.charge - (far(o.cost, 500) + far(o.home, 500)) * PER, 1, +(k === 3)]; });
  const me = [b.charge, t / 300, far(b.back, 500) / 100, news, far(N.people, 3) / 3, far(t - (b.baseAt ?? b.born), 180) / 60, list.length / 10, met.filter(m => t - m.t < 1.6).length / 5, b.map.free / 60000, Math.max(0, b.map.free - N.cells / 2.5) / 60000];
  const pairs = list.map(o => met.map(m => { const has = +(!!m.goal && m.kind >= 0), d = has ? far(gap(o.at, m.goal), 150) / 50 : 3; return [d, far(gap(o.at, m.pos), 150) / 50, has, +(has && m.kind === 0), +(has && m.kind === 1), +(has && m.kind === 2), far(t - m.t, 120) / 60, +(t - m.t < 1.6), m.charge, has ? Math.max(0, 1 - d * 50 / 22) : 0, +(has && m.kind === 3), 1]; }));
  return { jobs, me, pairs };
}
export const trained = auction => (list, b, t, at) => {
  const stay = list.find(o => o.stay), pick = auction(list.filter(o => !o.stay), b, t, at), mine = b.goal && { at: b.goal.at, kind: kind(b.goal) }; if (!pick) return null; if (stay) stay.v = 30; // the auction still runs: its bids are radioed as usual, and its choice is one of the things the network looks at
  if (mine && t - (b.chose ?? -99) < HOLD) { const keep = list.filter(o => kind(o) === mine.kind && (o.stay || gap(o.at, mine.at) < 6)).sort((p, q) => p.cost - q.cost)[0]; if (keep) return keep; } // it sticks with a decision for 3 seconds, unless the job is gone
  net ||= unpack(WEIGHTS); const L = shortlist(list, pick), x = describe(L, b, t, mine, pick); b.seen6 = x; const s = score(net, x.jobs, x.me, x.pairs); let k = 0; for (let i = 1; i < s.length; i++) if (s[i] > s[k]) k = i; b.chose = t;
  b.vote = { t, advice: pick && { kind: kind(pick), at: pick.at }, own: L[k] !== pick }; return L[k];
};
