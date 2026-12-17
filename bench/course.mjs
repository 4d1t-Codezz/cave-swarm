// Flies every method through the real DARPA course: node bench/course.mjs [workers]. One line per flight in bench/results/course.jsonl.
// This is a demonstration, not a test: there is only one course, and the tight-passage flying was debugged on it (with other seeds, 1 to 3).
import { readFileSync, appendFileSync, existsSync } from 'node:fs'; import { Worker, isMainThread, parentPort } from 'node:worker_threads'; import os from 'node:os';
import { Sim } from '../src/sim/sim.js'; import { loadCave, fresh } from '../src/sim/world/cave.js';
const OUT = new URL('./results/course.jsonl', import.meta.url), WAYS = ['trained', 'messenger', 'auction', 'info', 'nearest', 'solo'], SEEDS = [11, 12, 13, 14], LIMIT = 1200;
if (isMainThread) {
  const done = existsSync(OUT) ? readFileSync(OUT, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [], jobs = SEEDS.flatMap(seed => WAYS.map(method => ({ method, seed }))).filter(j => !done.some(d => d.method === j.method && d.seed === j.seed));
  for (let i = 0; i < Math.min(3, +process.argv[2] || 2); i++) { const w = new Worker(new URL(import.meta.url)); w.on('message', r => { if (r) { appendFileSync(OUT, JSON.stringify(r) + '\n'); console.log(JSON.stringify(r)); } const j = jobs.shift(); j ? w.postMessage(j) : w.terminate(); }); }
} else {
  os.setPriority(19); const course = await loadCave(readFileSync(new URL('../public/subt-finals.bin', import.meta.url)));
  parentPort.on('message', ({ method, seed }) => { const s = new Sim({ cave: fresh(course), seed, method }), at = {}; while (s.t < LIMIT && !s.done()) { s.step(); if (s.tick % 20 === 0) { const c = s.coverage(); for (const q of [50, 80, 85]) if (!at[q] && c >= q / 100) at[q] = +s.t.toFixed(1); } }
    const r = s.score(); parentPort.postMessage({ method, seed, end: +s.t.toFixed(1), home: s.done(), at, mapped: +s.coverage().toFixed(4), found: r.found.map(Number), wrong: r.wrong, lost: s.drones.filter(d => d.down).length, bumps: s.drones.map(d => d.bumps), knocks: s.drones.map(d => d.knocks || 0) }); }); parentPort.postMessage(null);
}
