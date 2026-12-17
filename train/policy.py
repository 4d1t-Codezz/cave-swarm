"""What the drone's network sees and how it scores its short list. src/sim/brain/trained.js computes the same numbers in the browser; test/trained.test.mjs checks that both agree.
Everything here is the drone's own knowledge: its map, its battery, and what teammates told it by radio."""
import torch, torch.nn as nn
from world import K, D, TUNE, PERM, SPARE, HERE
NC, NG, NM = 14, 10, 12

def see(w, j, pick):
    """Numbers for each job on the list (c), for the drone itself (g) and for each job-teammate pair (m)."""
    E = w.E; ok = j['ok']; kind = j['kind']; big = lambda a: a.expand(E, D, K); opened, spot, tell, stay = [(kind == i).float() for i in range(4)]; v = w.worth(j).clamp(-300, 600); own = torch.arange(K, device=w.dev)
    c = torch.stack([j['cost'].clamp(max=500) / 100, j['back'].clamp(max=500) / 100, torch.log1p(j['gain'] / 100) / 4, big(opened), big(spot), big(tell), j['mine'].float(), big(tell) * torch.log1p(j['news'] / 3000)[..., None] / 3, big(tell) * j['people'].clamp(max=3)[..., None] / 3, v / 100, (pick[..., None] == own).float(), w.charge[..., None] - (j['cost'].clamp(max=500) + j['back'].clamp(max=500)) * PERM, ok.float(), big(stay)], -1)
    W = w.d['W'][w.cave]; g = torch.stack([w.charge, w.t[:, None].expand(E, D) / 300, j['home'] / 100, torch.log1p(j['news'] / 3000) / 3, j['people'].clamp(max=3) / 3, w.tsince.clamp(max=180) / 60, ok.sum(-1) / 10, w.contact.sum(-1) / 5, (w.known * W[:, None]).sum(-1) / 60000, (w.told * W[:, None]).sum(-1) / 60000], -1)
    P = w.xyz(j['cell'])[:, :, :, None]; age = (w.t[:, None, None] - w.ht); met = (age < 600) & ~torch.eye(D, dtype=torch.bool, device=w.dev); has = met & (w.hkind >= 0); a = (P - w.xyz(w.hgoal)[:, :, None]).norm(dim=-1).clamp(max=150) / 50; b = (P - w.xyz(w.hpos)[:, :, None]).norm(dim=-1).clamp(max=150) / 50; e = lambda q: q[:, :, None].expand(E, D, K, D).float()
    m = torch.stack([torch.where(e(has) > 0, a, 3.), b, e(has), e(has & (w.hkind == 0)), e(has & (w.hkind == 1)), e(has & (w.hkind == 2)), e(age.clamp(max=120) / 60), e(w.contact), e(w.hcharge), torch.relu(1 - a * 50 / 22) * e(has), e(has & (w.hkind == 3)), e(met)], -1) * e(met)[..., None]
    return torch.nan_to_num(c) * ok[..., None], g, m

class Net(nn.Module):
    def __init__(s, h=64):
        super().__init__(); s.mate = nn.Sequential(nn.Linear(NM + 4, 32), nn.ReLU(), nn.Linear(32, 32), nn.ReLU()); s.job = nn.Sequential(nn.Linear(NC + NG + 32, h), nn.ReLU(), nn.Linear(h, h), nn.ReLU()); s.out = nn.Sequential(nn.Linear(h * 3, h), nn.ReLU(), nn.Linear(h, 1)); s.lean = nn.Parameter(torch.tensor([10., 1.5]))  # it starts out agreeing with the auction: how strongly is learned too
        nn.init.zeros_(s.out[2].weight); nn.init.zeros_(s.out[2].bias)
    def forward(s, c, g, m, ok):
        near = c[..., None, [0, 3, 4, 5]].expand(*m.shape[:-1], 4); q = (s.mate(torch.cat([m, near], -1)) * m[..., -1:]).sum(-2); x = s.job(torch.cat([c, g[..., None, :].expand(*c.shape[:-1], NG), q], -1)) * ok[..., None]
        mean = x.sum(-2, keepdim=True) / ok.sum(-1).clamp(min=1)[..., None, None]; top = x.amax(-2, keepdim=True); y = s.out(torch.cat([x, mean.expand_as(x), top.expand_as(x)], -1))[..., 0]
        return torch.where(ok, y - s.lean[0] * c[..., 9] + s.lean[1] * c[..., 10], -1e9)

class Judge(nn.Module):
    """Training only: guesses how a mission will turn out from the whole picture, so the policy can be told whether it did better or worse than expected."""
    def __init__(s, h=128):
        super().__init__(); s.d = nn.Sequential(nn.Linear(14, h), nn.ReLU(), nn.Linear(h, h), nn.ReLU()); s.o = nn.Sequential(nn.Linear(2 * h + 6, h), nn.ReLU(), nn.Linear(h, h), nn.ReLU(), nn.Linear(h, 1))
    def forward(s, x, y): q = s.d(x); return s.o(torch.cat([q.mean(-2), q.amax(-2), y], -1))[..., 0]
def whole(w, j):
    W = w.d['W'][w.cave]; un = ((w.known & ~w.base[:, None]) * W[:, None]).sum(-1) / w.d['total'][w.cave][:, None]; kn = (w.known * W[:, None]).sum(-1) / w.d['total'][w.cave][:, None]; home = w.air(w.pos, w.d['start'][w.cave][:, None].expand(w.E, D)) / 100; togo = w.air(w.pos, w.goal.clamp(max=w.N - 2)).clamp(max=300) / 100 * (w.kind >= 0)
    x = torch.stack([w.charge, kn, un, home, togo, w.tsince.clamp(max=300) / 100, *[(w.kind == i).float() for i in (0, 1, 2, 3)], (w.mode == 0).float(), (w.mode == 1).float(), w.going.float(), (w.kp & ~w.bp[:, None]).sum(-1) / 5], -1); return x, torch.stack([w.t / 300, w.frac(w.known.any(1)), w.frac(w.base), w.bp.sum(1) / 5, w.kp.any(1).sum(1) / 5, w.link[:, :D, D].float().mean(1)], -1)

HOLD = 3
def decide(w, j, net, greedy=True):
    """A drone thinks again every 3 seconds, or at once when its job is gone."""
    pick = w.auction(j, True); ok = j['ok']; mine = ok & j['mine']; mine = torch.where(j['kind'] == 3, ok & (w.kind == 3)[..., None], mine); keep = torch.where(mine, j['cost'], 1e9); m, hk = keep.min(-1); due = (w.t[:, None] - w.last >= HOLD) | (m > 1e8); can = ok.any(-1) & (w.mode == 0); need = due & can
    c, g, M = see(w, j, pick); L = net(c, g, M, ok); dist = torch.distributions.Categorical(logits=torch.where(ok.any(-1, keepdim=True), L, 0.)); a = L.argmax(-1) if greedy else dist.sample(); k = torch.where(need, a, hk); w.last = torch.where(need, w.t[:, None].expand_as(w.last), w.last)
    return torch.where(can, k, -1), dict(c=c, g=g, m=M, ok=ok, a=a, need=need, lp=dist.log_prob(a), pick=pick)
