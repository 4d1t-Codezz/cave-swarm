// The opening: short steps, each showing one hard part on the real simulation. Every number on screen is read from it as it runs.
import * as THREE from 'three';
import lesson from './training.json';
import { WINNER } from './compare.js';
const $ = q => document.querySelector(q), num = v => Math.round(v).toLocaleString('en-US'), words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
const white = new THREE.Color(1, 1, 1), red = new THREE.Color('#ff5340'), amber = new THREE.Color('#ffb347'), P = new THREE.Vector3();

const STEPS = [
  { h: 'Six drones. Five missing people. No map.', p: 'The cave is pitch black, the drones have never been here, and nobody is steering them. Before the full run, seven short steps show what that takes. Each one is the real simulation, running live.', next: 'Show me' },
  { h: 'A drone starts out knowing nothing', p: 'Its only way to see is a spinning laser. Every dot is one beam hitting rock, and those dots are all it has to work with.',
    n: i => `${num(i.hits)} hits so far. It knows ${i.part < 0.01 ? 'less than 1' : Math.floor(i.part * 100)}% of this cave.` },
  { h: 'It has to choose where to go', p: 'Each ring is a place where its map runs out. It plans a safe route to every one, weighs the trip against how much new cave it might show, and commits. Then it does that again every second.',
    n: i => { const k = i.list.find(o => o.pick); return k ? `It found ${i.list.length} ways on and picked the one ${Math.round(k.cost)} m away.` : 'Looking for ways on.'; } },
  { h: 'Rock blocks their radio', p: 'A second drone heads off another way. Once there is too much stone between them they cannot talk, so each one builds a map the other knows nothing about.', wait: 'Flying apart',
    n: i => i.hit ? `${num(i.rock)} m of rock between them. Drone 1 is missing ${num(i.miss[0])} cubic metres of cave that drone 2 has found.` : 'Watch the line between them.' },
  { h: 'When they meet, they trade maps', p: 'The moment the radio reaches again, each drone sends only the pieces the other lacks. The part lighting up is what drone 1 just learned without flying there.', wait: 'Until they meet',
    n: i => i.hit ? `Drone 1 gained ${num(i.gained[0])} cubic metres of cave. Drone 2 gained ${num(i.gained[1])}.` : 'Still out of contact. You are seeing only drone 1’s map.' },
  { h: 'A warm spot is not always a person', p: 'Five people are lost in here, and the drones do not know how many or where. All they have is a small, blurry heat camera, and some of the rock is warm too. So a drone flies closer, looks from more than one side, and keeps a running score.', wait: 'Searching',
    n: i => i.hit ? `Drone ${i.who + 1} is ${Math.round(i.sure * 100)}% sure this is a person.${i.rocks ? ` It has also ruled out ${i.rocks === 1 ? 'one warm rock' : i.rocks + ' warm rocks'}.` : ''}` : i.sure ? `Drone ${i.who + 1} sees something warm: ${Math.round(i.sure * 100)}% a person so far.` : 'Nothing warm in view yet.' },
  { h: 'Nobody is in charge', p: 'Now the other four launch. Each drone scores every opening it knows and radios the scores, like bids at an auction. They all work through the same bids, so they agree on who goes where without a boss. Out of radio range, two can still pick the same place.',
    n: i => i.targets ? `Right now the six are heading for ${words[i.targets]} different place${i.targets > 1 ? 's' : ''}.` : 'Launching.' },
];
if (WINNER === 'trained') STEPS.push({ h: 'And they learned by practising', p: `The auction is a rule a person wrote. Each drone also carries a small neural network that hears the auction’s advice and then decides for itself. It learned by flying ${num(lesson.days)} days’ worth of missions in a fast copy of this world, in ${lesson.caves} other caves.`, curve: true,
  n: i => i.votes?.n ? `Since you opened this step, the six have made ${num(i.votes.n)} decisions and gone against the auction in ${num(i.votes.own)}.` : 'Watching them decide.' });
STEPS.at(-1).next = 'Start the full run'; const END = STEPS.length - 1; STEPS[0].p = STEPS[0].p.replace('seven short', `${words[END]} short`);
function curve() { // how practice paid off, from the training log
  const L = lesson.points, W = 420, H = 104, top = 12, lo = Math.min(...L.map(p => p[1])) - 4, hi = Math.max(lesson.auction, ...L.map(p => p[1])) + 4, X = d => d / L.at(-1)[0] * W, Y = v => top + (hi - v) / (hi - lo) * (H - top), y0 = Y(lesson.auction), tail = L.slice(-5).reduce((a, p) => a + p[1], 0) / Math.min(5, L.length);
  return `<figcaption>Seconds until the base knows 90% of a practice cave</figcaption><svg viewBox="0 0 ${W} ${H + 24}" role="img" aria-label="It falls from ${Math.round(lesson.auction)} seconds with the auction rule to about ${Math.round(tail)} after training."><path d="M0 ${y0}H${W}" stroke="#8f8d87" stroke-dasharray="4 5"/><path d="M${L.map(p => X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('L')}" fill="none" stroke="#e9e6df" stroke-width="2" stroke-linejoin="round"/><text x="${W}" y="${y0 + 17}" text-anchor="end">Auction rule: ${Math.round(lesson.auction)} s</text><text x="${W}" y="${Y(tail) - 16}" text-anchor="end" class="on">With practice: ${Math.round(tail)} s</text><text x="0" y="${H + 20}">First day</text><text x="${W}" y="${H + 20}" text-anchor="end">${num(lesson.days)} days of flying</text></svg>`;
}

export function makeGuide({ S, LINEAR, rib, glow, cam, drones, start, stage, leave }) {
  const notes = document.createElement('div'); notes.id = 'notes'; document.body.append(notes); const pool = []; let used = 0, auto = null;
  $('#steps').innerHTML = '<li></li>'.repeat(END); $('#curve').innerHTML = curve();
  const note = (x, y, z, text, color, dx = 14, dy = -9) => { // text pinned to a point in the cave
    P.set(x, y, z).project(cam); if (P.z > 1) return; let e = pool[used]; if (!e) { e = document.createElement('span'); notes.append(e); pool.push(e); } used++; e.hidden = false; if (e.textContent !== text) e.textContent = text; e.style.color = color;
    const X = (P.x * 0.5 + 0.5) * innerWidth + dx, Y = (0.5 - P.y * 0.5) * innerHeight + dy; e.style.transform = `translate(${Math.min(X, innerWidth - e.offsetWidth - 10)}px,${Y}px)`;
  };
  const G = { on: false, stage: 0, lens: -1, known: [1e9, 1e9, 1e9, 1e9, 1e9, 1e9], info: null,
    open() { G.on = true; G.info = null; document.body.classList.add('guided'); start(); G.show(0); },
    close() { G.on = false; G.heat = false; document.body.classList.remove('hot'); G.lens = -1; clearInterval(auto); notes.hidden = true; document.body.classList.remove('guided'); },
    show(n) {
      const s = STEPS[n]; G.stage = n; G.info = null; G.lit = false; clearInterval(auto); G.look(n === 4 ? 0 : -1); $('#guide h2').textContent = s.h; $('#gtext').textContent = s.p; $('#gnum').textContent = ''; $('#maps').hidden = true; $('#next').disabled = !!s.wait; $('#next').textContent = s.wait || s.next || 'Next'; $('#skip').hidden = n === END; $('#curve').hidden = !s.curve; notes.hidden = false; G.heat = n >= 5; document.body.classList.toggle('hot', n === 5); $('#heat').hidden = n !== 5;
      [...$('#steps').children].forEach((e, i) => e.classList.toggle('on', i < n)); $('#steps').style.visibility = n ? 'visible' : 'hidden'; if (n) stage(n);
    },
    look(m) { G.lens = m; G.fresh = true; for (const b of $('#maps').children) b.classList.toggle('on', +b.dataset.m === m); },
    hear(i) { // news from the running simulation
      if (i.stage !== G.stage || !G.stage) return; const s = STEPS[G.stage], was = G.info?.hit; G.info = i; const t = s.n(i); if ($('#gnum').textContent !== t) $('#gnum').textContent = t;
      if (i.hit && !was) { $('#next').disabled = false; $('#next').textContent = s.next || 'Next'; if (G.stage === 3) { $('#maps').hidden = false; G.look(0); auto = setInterval(() => G.look(G.lens === 0 ? 1 : 0), 2600); } }
    },
    draw(b, t, dt) {
      used = 0; const i = G.info, [p, q] = drones.map(d => d.p), u = window.app.cloud.u;
      if (G.lens >= 0) { const K = b.knows[G.lens]; let gap = 0; for (let j = 0; j < 6; j++) { const to = j === G.lens ? t : K[j]; if (G.fresh || to < G.known[j]) G.known[j] = to; else if (j !== G.lens && to - G.known[j] > 2 && !G.lit) { G.lit = true; u.was.value = [...G.known]; } else { const d = to - G.known[j]; if (j !== G.lens) gap = Math.max(gap, d); G.known[j] += j === G.lens ? d : Math.min(d, dt * Math.max(2.5, d * 0.9)); } } u.wave.value += ((G.lit && G.stage === 4 ? (gap > 0.3 ? 1 : 0.34) : 0) - u.wave.value) * Math.min(1, dt * (gap > 0.3 ? 8 : 1)); G.fresh = false; } else u.wave.value = 0;
      if (i && G.stage === 2) for (const o of i.list.slice(0, 12)) { if (!o.pick) glow.dot(o.at, 15, white, -0.55); note(...o.at, `${Math.round(o.cost)} m`, o.pick ? '#ffb79f' : '#c9c6be'); }
      if (i && (G.stage === 3 || G.stage === 4)) { const c = i.linked ? white : red; rib.seg(p.x, p.y, p.z, q.x, q.y, q.z, c, i.linked ? 0.9 : 0.8, i.linked ? 1.8 : -1.8, 0); note((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2, i.linked ? 'In radio contact' : i.rock > 2 ? `No radio: ${num(i.rock)} m of rock` : `No radio: ${num(i.gap)} m apart`, i.linked ? '#ffffff' : '#ff9a8c', -50, -34); }
      if (G.stage === 7) { let k = 0; b.drones.forEach(d => { if (!d.advice || k > 1) return; k++; glow.dot(d.advice.at, 20, amber, -0.7); note(...d.advice.at, 'The auction said here', '#ffc67a'); }); }
      for (let k = used; k < pool.length; k++) pool[k].hidden = true;
    } };
  $('#next').onclick = () => { if ($('#next').disabled) return; if (G.stage === END) leave(); else G.show(G.stage + 1); }; $('#skip').onclick = leave;
  $('#maps').onclick = e => { if (e.target.dataset.m === undefined) return; clearInterval(auto); G.look(+e.target.dataset.m); };
  return G;
}
