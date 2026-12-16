import test from 'node:test'; import assert from 'node:assert/strict'; import { Sim } from '../src/sim/sim.js'; import { Tour } from '../src/sim/tour.js';
test('the opening shows what its text says, on its own cave', () => {
  const s = new Sim({ seed: 21 }), T = new Tour(s), go = n => { T.go(n); const t = s.t; while (!T.check()) { assert.ok(s.t - t < 60, `step ${n} took too long`); s.step(); } return T.info(); };
  go(1); const two = go(2); assert.ok(two.list.length > 2 && two.list.some(o => o.pick));
  const three = go(3); assert.ok(!three.linked && three.rock > 2 && three.miss[0] > 1500 && three.miss[1] > 1500); const four = go(4); assert.ok(four.linked && four.gained[0] > 1000 && four.gained[1] > 1000); assert.ok(go(5).targets >= 4);
});
