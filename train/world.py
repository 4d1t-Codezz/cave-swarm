"""The fast training world: many caves at once on the graphics card, one second per step.
A cave is a web of about a thousand spots (see export.mjs). Each drone only has its own set of known spots, shared by radio, as in the real simulation.
Nothing here is used by the demo. It exists so the policy can practise on hundreds of thousands of missions. The grade always comes from the full simulation."""
import glob, os, numpy as np, torch
HERE = os.path.dirname(os.path.abspath(__file__)); K = 13; S = 15  # K: 10 openings, a warm spot, the trip back with news, and waiting here as a radio link
D = 6
PERM, SPARE = 0.00103 * 1.12, 0.06
TUNE = dict(pull=14, near=22, stick=8, spread=70, tell=26, person=50)

def load(seeds, dev='cuda'):
    R = []
    for s in seeds:
        b = open(f'{HERE}/data/{s}.bin', 'rb').read(); h = np.frombuffer(b, np.int32, 19); n = int(h[0]); o = 76
        def take(t, c):
            nonlocal o; v = np.frombuffer(b, t, c, o); o += v.nbytes; return v
        R.append((n, int(h[1]), h[4:19], take(np.float32, n * 3).reshape(n, 3), take(np.float32, n), take(np.int32, n * 20).reshape(n, 20), take(np.uint16, n * n).reshape(n, n), take(np.uint8, n * n).reshape(n, n)))
    C, N = len(R), max(r[0] for r in R) + 1  # the last spot is a dummy: always "known", never anywhere
    P = torch.full((C, N, 3), 1e4); W = torch.zeros(C, N); J = torch.full((C, N, 20), N - 1, dtype=torch.int64); L = torch.full((C, N, N), 30000, dtype=torch.int16); V = torch.zeros(C, N, N, dtype=torch.uint8); spots = torch.full((C, S), N - 1); start = torch.zeros(C, dtype=torch.int64)
    for i, (n, s, sp, p, w, j, d, v) in enumerate(R):
        P[i, :n] = torch.from_numpy(p.copy()); W[i, :n] = torch.from_numpy(w.copy()); J[i, :n] = torch.from_numpy(np.where(j < 0, N - 1, j).astype(np.int64)); L[i, :n, :n] = torch.from_numpy(np.minimum(d, 30000).astype(np.int16)); V[i, :n, :n] = torch.from_numpy(v.copy()); start[i] = s; spots[i] = torch.from_numpy(np.where(sp >= n, N - 1, sp).astype(np.int64))
    return dict(C=C, N=N, seeds=list(seeds), P=P.to(dev), W=W.to(dev), J=J.to(dev), L=L.to(dev), V=V.to(dev), spots=spots.to(dev), start=start.to(dev), total=W.sum(1).to(dev))

class World:
    def __init__(s, data, E, seed=0, speed=5.2, dev='cuda'):
        s.d, s.E, s.dev, s.speed = data, E, dev, speed; s.N = data['N']; s.g = torch.Generator(dev); s.g.manual_seed(seed); s.e = torch.arange(E, device=dev); s.launch = 0.6 + 1.1 * torch.arange(D, device=dev); N = s.N
        z = lambda *a, t=torch.float32, v=0: torch.full((E, *a), v, dtype=t, device=dev)
        s.cave = z(t=torch.int64); s.t = z(); s.known = z(D, N, t=torch.bool); s.told = z(D, N, t=torch.bool); s.base = z(N, t=torch.bool); s.pos = z(D, t=torch.int64); s.left = z(D); s.goal = z(D, t=torch.int64, v=N - 1); s.kind = z(D, t=torch.int64, v=-1); s.charge = z(D, v=1.); s.mode = z(D, t=torch.int64); s.timer = z(D)
        s.ev = z(D, S); s.kp = z(D, S, t=torch.bool); s.tp = z(D, S, t=torch.bool); s.bp = z(S, t=torch.bool); s.lastbase = z(D, t=torch.int64)
        s.hgoal = z(D, D, t=torch.int64, v=N - 1); s.hkind = z(D, D, t=torch.int64, v=-1); s.hpos = z(D, D, t=torch.int64, v=N - 1); s.ht = z(D, D, v=-999.); s.hcharge = z(D, D); s.bids = z(D, 10, t=torch.int64, v=N - 1); s.bidv = z(D, 10, v=1e9); s.flown = z(D); s.look = z(D, t=torch.int64)
        s.t90 = z(v=600.); s.b90 = z(v=600.); s.home = z(v=600.); s.tsince = z(D); s.going = z(D, t=torch.bool); s.fog = z(N, v=1.); s.vary = 0.; s.pace = z(1, v=float(speed)); s.eye = z(1, 1, v=1.); s.last = z(D, v=-99.); s.held = z(D, t=torch.int64, v=-1); s.reset(s.e)
    def reset(s, i, caves=None):
        n = len(i); N = s.N
        if n == 0: return
        c = caves if caves is not None else torch.randint(s.d['C'], (n,), generator=s.g, device=s.dev); s.cave[i] = c; st = s.d['start'][c]
        for q, v in ((s.t, 0), (s.known, False), (s.told, False), (s.base, False), (s.left, 0), (s.goal, N - 1), (s.kind, -1), (s.charge, 1), (s.mode, 3), (s.timer, 0), (s.ev, 0), (s.kp, False), (s.tp, False), (s.bp, False), (s.hgoal, N - 1), (s.hkind, -1), (s.hpos, N - 1), (s.ht, -999), (s.hcharge, 0), (s.bids, N - 1), (s.bidv, 1e9), (s.flown, 0), (s.t90, 600), (s.b90, 600), (s.home, 600), (s.tsince, 0), (s.going, False), (s.last, -99), (s.held, -1)): q[i] = v
        if s.vary: s.fog[i] = torch.exp(s.vary * torch.randn(n, N, generator=s.g, device=s.dev)); s.pace[i] = s.speed * (1 + s.vary * 0.6 * (torch.rand(n, 1, generator=s.g, device=s.dev) - 0.5)); s.eye[i] = torch.exp(s.vary * torch.randn(n, 1, 1, generator=s.g, device=s.dev))  # no two practice worlds behave quite the same, so it cannot lean on quirks of this one
        s.pos[i] = st[:, None].expand(n, D); s.lastbase[i] = st[:, None].expand(n, D); s.known[i, :, N - 1] = True; s.told[i, :, N - 1] = True; s.base[i, N - 1] = True
    # distance by air between spots a [E,...] and b [E,...], in metres
    def air(s, a, b): return s.d['L'][s.cave.view(-1, *[1] * (a.dim() - 1)), a, b].float() / 10
    def xyz(s, a): return s.d['P'][s.cave.view(-1, *[1] * (a.dim() - 1)), a]
    def frac(s, k): return ((k * s.d['W'][s.cave]).sum(-1) / s.d['total'][s.cave])
    def sense(s):
        """See what is in view, trade maps with whoever is in radio contact, notice and check warm spots."""
        E, N, c = s.E, s.N, s.cave; fly = s.mode == 0; s.launched = s.t[:, None] >= s.launch; new = (s.mode == 3) & s.launched; s.mode[new] = 0; fly = fly | new
        row = s.d['V'][c[:, None], s.pos]; s.known |= ((row & 1) > 0) & fly[..., None]; nb = s.d['J'][c[:, None], s.pos]; s.known.scatter_(2, torch.where(fly[..., None], nb, N - 1), True)  # what it can see, and everything it is right next to
       
        sp = s.d['spots'][c]; ds = (s.xyz(s.pos)[:, :, None] - s.xyz(sp)[:, None]).norm(dim=-1); vis = (row.gather(2, sp[:, None].expand(E, D, S)) & 1) > 0; r = torch.rand(E, D, S, generator=s.g, device=s.dev); at = (s.kind == 1)[..., None] & (s.goal[..., None] == sp[:, None])
        s.ev += fly[..., None] * vis * (ds < 22) * r * s.eye * torch.where(at & (ds < 9), 0.15, 0.15 * torch.exp(-ds / 7))
        up = torch.cat([s.launched & (s.mode != 4), torch.ones(E, 1, dtype=torch.bool, device=s.dev)], 1); p = torch.cat([s.pos, s.d['start'][c][:, None]], 1); link = ((s.d['V'][c[:, None, None], p[:, :, None], p[:, None]] & 2) > 0) | (p[:, :, None] == p[:, None]); link = link & up[:, :, None] & up[:, None]; s.link = link
        know = torch.cat([s.known, s.base[:, None]], 1).float(); Lf = link.float() + torch.eye(D + 1, device=s.dev); told = torch.cat([s.told, s.base[:, None]], 1).float(); kp = torch.cat([s.kp | ((s.ev >= 1) & (torch.arange(S, device=s.dev) < 5)), s.bp[:, None]], 1).float(); tp = torch.cat([s.tp, s.bp[:, None]], 1).float(); ev = torch.cat([s.ev, torch.zeros(E, 1, S, device=s.dev)], 1)
        for _ in range(2): know = ((Lf @ know) > 0).float(); kp = ((Lf @ kp) > 0).float(); ev = (ev[:, None] * (Lf > 0)[..., None]).amax(2)
        s.known = know[:, :D] > 0; s.base = know[:, D] > 0; s.kp = kp[:, :D] > 0; s.bp = kp[:, D] > 0; s.ev = ev[:, :D]
        told[:, D] = know[:, D]; tp[:, D] = kp[:, D]
        for _ in range(2): told = ((Lf @ told) > 0).float(); tp = ((Lf @ tp) > 0).float()
        s.told = told[:, :D] > 0; s.tp = tp[:, :D] > 0; tb = link[:, :D, D]; s.lastbase = torch.where(tb, s.pos, s.lastbase); s.tsince = torch.where(tb, 0., s.tsince + 1)
        m = link[:, :D, :D] & ~torch.eye(D, dtype=torch.bool, device=s.dev); s.contact = m; g = lambda a: a[:, None].expand(E, D, D)
        s.hgoal = torch.where(m, g(s.goal), s.hgoal); s.hkind = torch.where(m, g(s.kind), s.hkind); s.hpos = torch.where(m, g(s.pos), s.hpos); s.ht = torch.where(m, s.t[:, None, None].expand(E, D, D), s.ht); s.hcharge = torch.where(m, g(s.charge), s.hcharge)
    def jobs(s):
        """The short list for every drone: up to K openings, nearest first, then warm spots, then the trip home with news. The battery rule is the same as in the demo."""
        E, N, c = s.E, s.N, s.cave; known = s.known; unk = ~known; J = s.d['J'][c]; F = torch.zeros_like(known)
        flat = J.view(E, 1, -1).expand(E, D, N * 20); F = known & unk.gather(2, flat).view(E, D, N, 20).any(-1); F[..., N - 1] = False
        dist = s.d['L'][c[:, None], s.pos].float() / 10; cost = torch.where(F, dist, 1e9); P = s.d['P'][c]; home = s.d['L'][c, s.d['start'][c]].float() / 10; cells, ok = [], []
        for _ in range(10):
            v, i = cost.min(-1); cells.append(i); ok.append(v < 1e8); q = P[s.e[:, None], i]; cost = torch.where((P[:, None] - q[:, :, None]).pow(2).sum(-1) < 81, 1e9, cost)
        # warm spots: noticed, undecided, and no teammate already on it
        sp = s.d['spots'][c]; maybe = (s.ev > 0.12) & (s.ev < 1); on = ((s.hgoal[:, :, :, None] == sp[:, None, None]) & (s.hkind == 1)[..., None] & ((s.t[:, None, None] - s.ht) < 45)[..., None]); idx = torch.arange(D, device=s.dev); lower = (idx[None, :] < idx[:, None])[None, :, :, None]; on = (on & (lower | (s.kind != 1)[:, :, None, None])).any(2)
        sc = torch.where(maybe & ~on, dist.gather(2, sp[:, None].expand(E, D, S)), 1e9); v, i = sc.min(-1); cells.append(sp.gather(1, i)); ok.append(v < 1e8)
        W = s.d['W'][c]; news = 2.5 * ((known & ~s.told) * W[:, None]).sum(-1); people = (s.kp & ~s.tp).sum(-1); st = s.d['start'][c][:, None].expand(E, D); tellc = s.air(s.pos, s.lastbase); far = tellc < 3; tellc = torch.where(far, s.air(s.pos, st), tellc)
        cells.append(st); ok.append(((news >= 1500) | (people > 0)) & (s.pos != st)); cells.append(s.pos); ok.append(torch.stack(ok, -1).any(-1)); cell = torch.stack(cells, -1); ok = torch.stack(ok, -1); kind = torch.zeros(K, dtype=torch.int64, device=s.dev); kind[10] = 1; kind[11] = 2; kind[12] = 3
        cst = dist.gather(2, cell); cst[..., 11] = tellc; cst[..., 12] = 0; back = home.gather(1, cell.view(E, -1)).view(E, D, K); sight = s.d['V'][c[:, None, None], cell]; near = (s.xyz(cell)[:, :, :, None] - P[:, None, None]).pow(2).sum(-1) < 196
        seen = (((sight & 1) > 0) & near & unk[:, :, None]) * W[:, None, None]; gain = seen.sum(-1); edge = (near & F[:, :, None] & ((s.xyz(cell)[:, :, :, None] - P[:, None, None]).pow(2).sum(-1) < 81)).sum(-1); gain = (gain * 0.8 + edge * 90.) * s.fog[s.e[:, None, None], cell]; gain = (gain * (1 + (gain / 620) ** 2.2)).clamp(max=9000); gain[..., 10:] = 0  # the demo's guess also counts blank space that turns out to be rock; this curve makes the spread match it
        h = home.gather(1, s.pos); trip = (cst + back) * PERM + SPARE + 0.02; afford = trip < s.charge[..., None]; out = (ok & ~afford & (kind < 3) & (2 * back * PERM + SPARE + 0.04 < 1)).any(-1)
        s.J = dict(cell=cell, ok=ok & afford, cost=cst, back=back, gain=gain, kind=kind, news=news, people=people, home=h, out=out); return s.J
    def worth(s, j):
        T = TUNE; o = j['cost'] - T['pull'] * torch.log1p(j['gain'] / 100); o[..., 12] = 30; o[..., 10] = j['cost'][..., 10] - 35; o[..., 11] = j['cost'][..., 11] - T['tell'] * torch.log1p(j['news'] / 3000) - T['person'] * j['people'].clamp(max=2); mine = (s.xyz(j['cell']) - s.xyz(s.goal)[:, :, None]).norm(dim=-1) < 6; j['mine'] = mine & (s.kind[..., None] == j['kind']); return torch.where(j['ok'], o - mine * T['stick'], 1e9)
    def auction(s, j, tell=True):
        """The hand-written winner, so both worlds can be compared and so training has something to start from."""
        v = s.worth(j).clone(); v[..., 12 if tell else 11:] = 1e9; E = s.E; top, i = v.topk(10, largest=False); s.bids = j['cell'].gather(2, i); s.bidv = top
        own = torch.eye(D, dtype=torch.bool, device=s.dev); cells = s.bids[:, None].expand(E, D, D, 10).reshape(E * D, D, 10); val = torch.where((s.contact | own)[..., None], s.bidv[:, None].expand(E, D, D, 10), 1e9).reshape(E * D, D, 10).clone(); P = s.xyz(s.bids)[:, None].expand(E, D, D, 10, 3).reshape(E * D, D, 10, 3); me = torch.arange(D, device=s.dev).repeat(E); a = torch.arange(E * D, device=s.dev); pick = torch.full((E * D,), -1, device=s.dev); live = torch.ones(E * D, dtype=torch.bool, device=s.dev); pen = torch.zeros_like(val)
        for _ in range(D):
            m, k = (val + pen).view(E * D, -1).min(-1); who = k // 10; b = k % 10; got = live & (m < 1e8); hit = got & (who == me); pick = torch.where(hit, b, pick); live = got & ~hit; q = P[a, who, b]; d = (P - q[:, None, None]).norm(dim=-1); pen = torch.where(live[:, None, None] & (d < TUNE['near']), pen + TUNE['spread'] * (1 - d / TUNE['near']), pen); val[a, who] = torch.where(live[:, None], 1e9, val[a, who])
        pick = pick.view(E, D); k = i.gather(2, pick.clamp(min=0)[..., None])[..., 0]; return torch.where(pick < 0, -1, k)
    def alone(s, j):
        """Everyone picks for themselves, but keeps away from places a teammate has claimed ("biggest promise" in the demo)."""
        v = s.worth(j)[..., :11].clone(); d = (s.xyz(j['cell'])[:, :, :11, None] - s.xyz(s.hgoal)[:, :, None]).norm(dim=-1); claim = ((d < 22) & (s.hkind >= 0)[:, :, None] & ((s.t[:, None, None] - s.ht) < 25)[:, :, None]) * 60 * (1 - d / 22); v = v + claim.sum(-1); m, k = v.min(-1); return torch.where(m < 1e8, k, -1)
    def act(s, k, j):
        """Take job k (or -1: nothing worth doing). Battery and going home are decided here, not by the policy, as in the demo."""
        N = s.N; fly = s.mode == 0; st = s.d['start'][s.cave][:, None].expand(s.E, D); low = s.charge < j['home'] * PERM + SPARE + 0.015; has = (k >= 0) & ~low & ~s.going; early = (s.t[:, None] < s.launch + 5)
        s.going = (low | s.going) & fly; kk = k.clamp(min=0); cell = j['cell'].gather(2, kk[..., None])[..., 0]; kind = j['kind'][kk]
        idle = fly & ~has & early & ~s.going; s.goal = torch.where(fly & has, cell, torch.where(idle, s.pos, torch.where(fly, st, s.goal))); s.kind = torch.where(fly & has, kind, torch.where(fly, -1, s.kind)); s.wantout = j['out'] & (s.charge < 0.9)
        move = fly & (s.goal != s.pos); s.left = torch.where(move, s.left + s.pace, 0.); L = s.d['L'][s.cave[:, None]]; a = s.d['L'][s.cave[:, None], s.pos].float() / 10; b = s.d['L'][s.cave[:, None], s.goal].float() / 10; tot = s.air(s.pos, s.goal)[..., None]
        ok = (a <= s.left[..., None]) & (a + b <= tot + 0.6); nb = torch.where(ok, b, 1e9); _, n = nb.min(-1); went = a.gather(2, n[..., None])[..., 0]; n = torch.where(move, n, s.pos); went = torch.where(move, went, 0.); s.left = (s.left - went).clamp(min=0, max=12); s.pos = n; s.flown += went
        s.charge = torch.where(fly, s.charge - torch.where(move, 0.0052, 0.0041), s.charge); home = fly & ~has & ~idle & (s.pos == st); swap = home & (s.going | s.wantout); s.mode = torch.where(swap, 1, torch.where(home & ~swap, 2, s.mode)); s.timer = torch.where(swap, 11., s.timer - 1)
        ready = (s.mode == 1) & (s.timer <= 0); s.charge = torch.where(ready, 1., s.charge); s.mode = torch.where(ready, 0, s.mode); s.going = s.going & ~ready & fly; dead = (s.charge <= 0) & (s.mode == 0); s.mode = torch.where(dead, 4, s.mode)
        wake = (s.mode == 2) & (j['ok'][..., :12].any(-1) | (j['out'])); s.mode = torch.where(wake, torch.where(s.charge < 0.9, 1, 0), s.mode); s.timer = torch.where(wake & (s.charge < 0.9), 11., s.timer)
        s.t = s.t + 1; team = s.frac(s.known.any(1)); bf = s.frac(s.base); s.team_f, s.base_f = team, bf; s.t90 = torch.where((team >= 0.9) & (s.t90 > s.t), s.t, s.t90); s.b90 = torch.where((bf >= 0.9) & (s.b90 > s.t), s.t, s.b90); s.home = torch.where(((s.mode == 2) | (s.mode == 4)).all(1) & (s.home > s.t), s.t, s.home)

def grade(data, choose, T=400, caves=None, seed=0, reps=1):
    c = torch.arange(data['C'], device='cuda').repeat(reps) if caves is None else caves; w = World(data, len(c), seed); w.reset(w.e, c)
    with torch.no_grad():
        for _ in range(T): w.sense(); j = w.jobs(); w.act(choose(w, j), j)
    return w
if __name__ == '__main__':
    import json, time; seeds = [s for s in range(501, 541)]; d = load(seeds); res = [json.loads(l) for l in open(f'{HERE}/../bench/results/test.jsonl')]; f = lambda a, v: next((i + 1 for i, x in enumerate(a) if x >= v), 600)
    for name in ('auction', 'messenger', 'info'):
        t = time.time(); ch = (lambda w, j: w.auction(j, True)) if name == 'messenger' else (lambda w, j: w.auction(j, False)) if name == 'auction' else (lambda w, j: w.alone(j)); w = grade(d, ch, reps=4); r = {q['seed']: q for q in res if q['name'] == name}; R90 = np.array([f(r[s]['all'], .9) for s in seeds]); B90 = np.array([f(r[s]['base'], .9) for s in seeds]); m = lambda x: x.view(4, -1).mean(0).cpu().numpy()
        print(name, 'mapped 90%: fast', m(w.t90).mean().round(1), 'full', R90.mean().round(1), 'r', np.corrcoef(m(w.t90), R90)[0, 1].round(2), '| base 90%: fast', m(w.b90).mean().round(1), 'full', B90.mean().round(1), 'r', np.corrcoef(m(w.b90), B90)[0, 1].round(2), '| people', w.bp.sum(1).float().mean().item(), 'full', np.mean([sum(v is not None for v in r[s]['told']) for s in seeds]), '| home', w.home.mean().item(), 'full', np.mean([r[s]['end'] for s in seeds]).round(0), '| flown', w.flown.sum(1).mean().item(), 'full', np.mean([r[s]['flown'] for s in seeds]), 'lost', (w.mode == 4).sum().item(), f'{time.time()-t:.0f}s')
