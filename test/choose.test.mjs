// The ways of deciding, tried on made-up lists of openings.
import test from 'node:test'; import assert from 'node:assert/strict'; import { METHODS, TUNE } from '../src/sim/brain/choose.js'; import { Brain } from '../src/sim/brain/brain.js';
const at = (x, y = 0) => [x, y, 0], open = (x, cost, gain, y) => ({ at: at(x, y), cost, gain, size: 50 }), mind = id => ({ id, tune: TUNE, mates: [null, null, null], mode: 'explore' });
const shout = (from, to, t) => to.forEach(b => { if (b !== from) b.mates[from.id] = { t, bids: from.bids, goal: from.goal }; });
test('drones in radio contact agree who goes where, without a boss', () => {
  const D = [mind(0), mind(1), mind(2)], lists = () => [[open(100, 10, 2000), open(0, 50, 2000), open(50, 40, 2000, 90)], [open(100, 12, 2000), open(0, 30, 2000), open(50, 45, 2000, 90)], [open(100, 14, 2000), open(0, 60, 2000), open(50, 41, 2000, 90)]];
  let picks; for (let t = 0; t < 3; t++) { const L = lists(); picks = D.map((b, i) => METHODS.auction(L[i], b, t, null)); D.forEach(b => shout(b, D, t + 0.5)); } assert.deepEqual(picks.map(p => p.at[0]), [100, 0, 50]);
});
test('out of contact, two drones can both want the same opening', () => { const D = [mind(0), mind(1)]; assert.deepEqual(D.map(b => METHODS.auction([open(100, 10, 2000), open(0, 50, 2000)], b, 0, null).at[0]), [100, 100]); });
test('a bid that is too old no longer counts', () => { const a = mind(0), b = mind(1); METHODS.auction([open(100, 5, 2000)], a, 0, null); shout(a, [b], 0); const L = () => [open(100, 10, 2000), open(0, 20, 2000)]; assert.equal(METHODS.auction(L(), b, 0.5, null).at[0], 0); assert.equal(METHODS.auction(L(), b, 9, null).at[0], 100); });
test('a bigger promise is worth a longer trip, but only for the methods that weigh it', () => { const L = () => [open(10, 10, 60), open(90, 30, 6000)]; assert.equal(METHODS.nearest(L(), mind(0), 0, null).at[0], 10); assert.equal(METHODS.info(L(), mind(0), 0, null).at[0], 90); });
test('news of a person makes a drone volunteer as messenger, until the base is known to have it', () => {
  const b = new Brain({ id: 0, team: 2, grid: { n: [40, 40, 20], cell: 1 }, home: [5, 5, 5], method: 'messenger' }), f = { cost: new Int32Array(b.map.N).fill(400) }, h = b.map.index(5, 5, 6); b.pos = [30, 30, 5]; assert.equal(b.errand(b.map, f, h), null);
  b.heat.spots = [{ is: 'person', at: [30, 30, 2] }]; const e = b.errand(b.map, f, h); assert.ok(e.tell && e.people === 1); assert.equal(METHODS.messenger([open(60, 30, 800), e], b, 0, null), e);
  b.toldPeople.push([30, 30, 2]); assert.equal(b.errand(b.map, f, h), null); // a teammate passed on that the base already knows
});
