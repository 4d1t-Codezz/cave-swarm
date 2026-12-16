// What is measured in each mission, and error bars by resampling caves.
import { rng } from '../src/sim/rng.js';
const CAP = 600, first = (a, v) => { const i = a.findIndex(x => x >= v); return i < 0 ? CAP : i + 1; };
export function measures(r) {
  return { t90: first(r.all, 0.9), base90: first(r.base, 0.9), end: r.finished ? r.end : CAP, mapped: r.all.at(-1), basemap: r.base.at(-1), people: r.told.filter(v => v !== null).length,
    early: r.told.reduce((a, v) => a + (v === null ? 0 : Math.max(0, 300 - v) / 300), 0), // average number of people the base knows about over the first five minutes
    wait: r.told.reduce((a, v) => a + (v ?? CAP), 0) / r.told.length, wrong: r.wrong, twice: r.twice * 100, flown: r.flown, swaps: r.swaps, lost: r.down };
}
const q = (a, p) => a[Math.min(a.length - 1, Math.max(0, Math.round(p * (a.length - 1))))], mean = a => a.reduce((x, y) => x + y, 0) / a.length;
// 95% range: pick caves at random with repeats, 10,000 times, and see how much the average moves.
export function paired(v, n = 10000) { const r = rng(12345), m = []; for (let k = 0; k < n; k++) { let s = 0; for (let i = 0; i < v.length; i++) s += v[Math.floor(r() * v.length)]; m.push(s / v.length); } m.sort((a, b) => a - b); return { mean: mean(v), lo: q(m, 0.025), hi: q(m, 0.975) }; }
