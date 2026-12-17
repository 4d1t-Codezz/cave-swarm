// The compare screen: how six ways of deciding did on the same caves. Every number comes from bench/summary.json, which bench/report.mjs writes from the raw missions.
import data from '../bench/summary.json';
const $ = q => document.querySelector(q), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
export const WAYS = {
  solo: { name: 'Every drone for itself', text: 'Go to the nearest opening. Ignore where the others are going.' },
  nearest: { name: 'Nearest free opening', text: 'Go to the nearest opening that no teammate has claimed.' },
  info: { name: 'Biggest promise', text: 'Weigh the trip against how much new cave the opening might show.' },
  auction: { name: 'Auction', text: 'Radio those scores as bids. Everyone works through the same bids, so they agree on who goes where.' },
  messenger: { name: 'Auction with a messenger', text: 'The same, but taking the news back to the base is also a job a drone can win.' },
  trained: { name: 'Trained by practice', text: 'A small neural network hears the auction’s advice, then decides for itself. It learned from simulated missions.' },
};
const ASK = {
  base90: { tab: 'News gets home', title: 'Seconds until the base knows 90% of the cave', unit: 's', low: true, better: d => `got the news home ${d} seconds sooner`, worse: d => `got the news home ${d} seconds later` },
  t90: { tab: 'Cave mapped', title: 'Seconds until the drones have mapped 90% between them', unit: 's', low: true, better: d => `mapped the cave ${d} seconds sooner`, worse: d => `mapped the cave ${d} seconds later` },
  people: { tab: 'People found', title: 'People reported to the base, out of 5', unit: '', low: false, digits: 1, max: 5, better: d => `found ${d} more people per cave`, worse: d => `found ${d} fewer people per cave` },
  end: { tab: 'Everyone home', title: 'Seconds until the last drone has landed', unit: 's', low: true, better: d => `finished ${d} seconds sooner`, worse: d => `finished ${d} seconds later` },
};
const keys = Object.keys(WAYS).filter(k => data.methods[k]);
export const WINNER = data.winner; // by the rule written down before the test, see bench/PLAN.md

export function makeCompare({ watch, current, pause }) {
  const box = $('#compare'); let ask = 'base90';
  const draw = () => {
    const A = ASK[ask], dg = A.digits ?? 0, all = keys.flatMap(k => data.methods[k].each[ask]), top = A.max || Math.ceil(Math.max(...all) / 50) * 50, x = v => v / top * 100 + '%', best = keys.reduce((a, b) => (A.low ? 1 : -1) * (data.methods[b].is[ask].mean - data.methods[a].is[ask].mean) < 0 ? b : a);
    for (const b of $('#asks').children) b.setAttribute('aria-pressed', b.dataset.k === ask); $('#ctitle').textContent = A.title;
    $('#rows').replaceChildren(...keys.map(k => { const m = data.methods[k], s = m.is[ask], row = el('div', 'row' + (k === WINNER ? ' best' : '')), name = el('div', 'name'), plot = el('div', 'plot'), go = el('button', '', k === current() ? 'Watching' : 'Watch'); name.append(el('b', '', WAYS[k].name), el('span', '', WAYS[k].text)); go.disabled = k === current(); go.setAttribute('aria-label', `Watch: ${WAYS[k].name}`); go.onclick = () => { G.close(); watch(k); };
      m.each[ask].forEach((v, i) => { const d = el('i'); d.style.left = x(v); d.style.top = 50 + ((i * 37) % 29 - 14) * 1.7 + '%'; plot.append(d); }); const bar = el('u'), dot = el('em'); bar.style.left = x(s.lo); bar.style.width = (s.hi - s.lo) / top * 100 + '%'; dot.style.left = x(s.mean); plot.append(bar, dot, el('small', '', `Average ${s.mean.toFixed(dg)}${A.unit && ' seconds'}. The true average is probably between ${s.lo.toFixed(dg)} and ${s.hi.toFixed(dg)}. Small dots are single caves.`)); plot.tabIndex = 0;
      const val = el('strong', '', s.mean.toFixed(dg) + (A.unit && ' ' + A.unit)); row.append(name, plot, val, go); return row; }));
    const step = A.max ? 1 : top > 400 ? 200 : top > 200 ? 100 : 50, ax = $('#axis'); ax.replaceChildren(); for (let v = 0; v <= top; v += step) { const t = el('span', '', String(v)); t.style.left = x(v); ax.append(t); }
    // Only the first tab decides the winner. The others are extra looks at the same flights, so they are worded as hints.
    const W = data.methods[WINNER], far = p => [Math.abs(p.mean).toFixed(dg), Math.min(Math.abs(p.lo), Math.abs(p.hi)).toFixed(dg), Math.max(Math.abs(p.lo), Math.abs(p.hi)).toFixed(dg)], sure = p => p.lo > 0 || p.hi < 0, good = A.low ? W.vs[ask].mean < 0 : W.vs[ask].mean > 0, [size, lo, hi] = far(W.vs[ask]);
    const main = sure(W.vs[ask]) ? `“${WAYS[WINNER].name}” ${good ? A.better(size) : A.worse(size)} than “${WAYS.nearest.name}” on average, flying the same caves. The likely range is ${lo} to ${hi}.` : `The difference between “${WAYS[WINNER].name}” and “${WAYS.nearest.name}” here is small enough to be luck.`;
    const top1 = best !== WINNER && sure(data.methods[best].gap[ask]) ? ` “${WAYS[best].name}” did better still, by ${far(data.methods[best].gap[ask])[0]}${A.unit && ' seconds'}.` : '';
    const hand = data.methods.messenger.gap[ask], [hs, hl, hh] = far(hand), up = A.low ? hand.mean > 0 : hand.mean < 0, rule = WINNER !== 'trained' ? '' : sure(hand) ? ` Against the best hand-written method, “${WAYS.messenger.name}”, it ${up ? A.better(hs) : A.worse(hs)} (likely range ${hl} to ${hh}).` : ` Its lead over the best hand-written method, “${WAYS.messenger.name}”, is small enough to be luck.`; // messenger minus winner, cave by cave
    $('#verdict').textContent = ask === 'base90' ? `This is the number that picks the winner, chosen before any of these caves were flown. ${main}${rule}` : `${main}${top1}${sure(W.vs[ask]) || top1 ? ' This was not the deciding number, so treat it as a hint.' : ''}`;
  };
  $('#asks').replaceChildren(...Object.entries(ASK).map(([k, a]) => { const b = el('button', '', a.tab); b.dataset.k = k; b.onclick = () => { ask = k; draw(); }; return b; }));
  $('#cintro').textContent = `Same drones, same batteries, same radios. The only thing that changes is how each one picks its next job. Every method flew the same ${data.n} caves, and none of those caves were used to tune anything.`;
  const M = data.methods, f = (p, d = 0) => `${p.mean.toFixed(d)} (${p.lo.toFixed(d)} to ${p.hi.toFixed(d)})`, head = ['Method', 'Base knows 90%, s', '90% mapped, s', 'All home, s', 'People reported', 'False alarms', 'Drones lost', 'Mapped twice'], T = $('#numbers table'), tr = (c, tag) => { const r = el('tr'); c.forEach((v, i) => r.append(el(i ? tag : 'th', '', v))); return r; };
  T.replaceChildren(tr(head, 'th'), ...keys.map(k => tr([WAYS[k].name, f(M[k].is.base90), f(M[k].is.t90), f(M[k].is.end), `${M[k].sum.people} of ${data.n * 5}`, String(M[k].sum.wrong), `${M[k].sum.lost} of ${data.n * 6}`, f(M[k].is.twice).replace(' (', '% (')], 'td')));
  const G = { on: false, open() { G.on = true; box.hidden = false; document.body.classList.add('comparing'); draw(); pause(true); $('#cclose').focus(); }, close() { G.on = false; box.hidden = true; document.body.classList.remove('comparing'); pause(false); } };
  $('#cclose').onclick = G.close; return G;
}
