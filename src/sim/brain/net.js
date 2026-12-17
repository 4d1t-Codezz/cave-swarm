// The trained network, in plain arithmetic: no libraries, no server. It gives every job on a drone's list a score. train/policy.py is the same thing in PyTorch, and test/trained.test.mjs checks that both give the same answers.
// Sizes: 15 numbers for each job-teammate pair, 13 for each job, 10 for the drone itself.
export const SIZES = { pair: 15, job: 13, me: 10, hidden: 64, mate: 32 };
const LAYERS = [['mate1', 15, 32], ['mate2', 32, 32], ['job1', 55, 64], ['job2', 64, 64], ['out1', 192, 64], ['out2', 64, 1]];
export const COUNT = LAYERS.reduce((a, [, i, o]) => a + i * o + o, 2);
export function unpack(text) { // weights are stored as text: 4 bytes a number
  const raw = atob(text), b = new Uint8Array(raw.length); for (let i = 0; i < b.length; i++) b[i] = raw.charCodeAt(i); const all = new Float32Array(b.buffer); if (all.length !== COUNT) throw Error('wrong number of weights'); let k = 0; const net = {};
  for (const [name, i, o] of LAYERS) { net[name] = { i, o, w: all.subarray(k, k += i * o), b: all.subarray(k, k += o) }; } net.lean = all.subarray(k, k + 2); return net;
}
const layer = (l, x, rect = true) => { const y = new Float64Array(l.o); for (let r = 0; r < l.o; r++) { let s = l.b[r]; const at = r * l.i; for (let c = 0; c < l.i; c++) s += l.w[at + c] * x[c]; y[r] = rect && s < 0 ? 0 : s; } return y; };
// jobs: list of 13 numbers each. me: 10 numbers. pairs: for each job, a list of 11 numbers per teammate it has heard from.
export function score(net, jobs, me, pairs) {
  const rows = jobs.map((c, k) => { const crowd = new Float64Array(32); for (const m of pairs[k]) { const y = layer(net.mate2, layer(net.mate1, [...m, c[0], c[3], c[4], c[5]])); for (let i = 0; i < 32; i++) crowd[i] += y[i]; } return layer(net.job2, layer(net.job1, [...c, ...me, ...crowd])); });
  const mean = new Float64Array(64), top = new Float64Array(64); for (const r of rows) for (let i = 0; i < 64; i++) { mean[i] += r[i] / rows.length; if (r[i] > top[i]) top[i] = r[i]; }
  return rows.map((r, k) => layer(net.out2, layer(net.out1, [...r, ...mean, ...top]), false)[0] - net.lean[0] * jobs[k][9] + net.lean[1] * jobs[k][10]);
}
