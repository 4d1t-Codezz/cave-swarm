"""Training by practice (PPO): fly, see whether the team did better or worse than expected, nudge the network. python train.py <name> [minutes] [seed] [start from this .pt]
The learning rate falls to a tenth over the run, and the network that is graded and kept is a running average of the last few hundred updates: single updates are jumpy."""
import sys, time, json, torch, torch.nn.functional as F
from world import *; from policy import *
name, mins, seed = sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 60, int(sys.argv[3]) if len(sys.argv) > 3 else 0
torch.manual_seed(seed); torch.set_num_threads(2); torch.backends.cuda.matmul.allow_tf32 = True; os.makedirs(f'{HERE}/runs/{name}', exist_ok=True); log = open(f'{HERE}/runs/{name}/log.txt', 'a')
def say(*a): s = ' '.join(map(str, a)); print(s, flush=True); log.write(s + '\n'); log.flush()
E, T, GAMMA, LAM = 320, 64, 0.997, 0.95; tr = load([s for s in range(10001, 10441) if os.path.exists(f'{HERE}/data/{s}.bin')]); held = load(range(10441, 10481)); w = World(tr, E, seed); w.vary = 0.3; w.reset(w.e)
net, judge = Net().cuda(), Judge().cuda(); opt = torch.optim.Adam([{'params': net.parameters(), 'lr': 1e-3}, {'params': judge.parameters(), 'lr': 1e-3}], eps=1e-5); t0 = time.time(); it = 0; best = 1e9
ck = f'{HERE}/runs/{name}/last.pt'
if not os.path.exists(ck) and len(sys.argv) > 4: q = torch.load(sys.argv[4]); net.load_state_dict(q['net']); judge.load_state_dict(q['judge']); say('starting from', sys.argv[4])
if os.path.exists(ck): q = torch.load(ck); net.load_state_dict(q['net']); judge.load_state_dict(q['judge']); opt.load_state_dict(q['opt']); it, best = q['it'], q['best']; say('carrying on from', it)
calm = Net().cuda(); calm.load_state_dict(net.state_dict())
def score(choose): q = grade(held, choose, T=330, reps=6, seed=99); b = q.b90.clamp(max=330); return b.mean().item(), q.t90.clamp(max=330).mean().item(), q.bp.sum(1).float().mean().item(), b.view(6, -1).mean(0)
base = score(lambda w, j: w.auction(j, True)); say('auction with a messenger, practice world: base 90%% %.1f  mapped 90%% %.1f  people %.2f' % base[:3])
w.t += torch.rand(E, device='cuda').mul(0)  # all start at zero; resets soon spread them out
while time.time() - t0 < mins * 60:
    B = []; net.eval()
    with torch.no_grad():
        w.sense(); j = w.jobs()
        for _ in range(T):
            x, y = whole(w, j); val = judge(x, y); k, s = decide(w, j, net, False); pb = w.bp.sum(1); w.act(k, j); w.sense()
            bf = w.frac(w.base); r = -0.01 * (0.6 * (bf < 0.9) + 0.4 * (1 - bf / 0.9).clamp(min=0)) - 0.0012 * (5 - w.bp.sum(1)) + 0.06 * (w.bp.sum(1) - pb); over = ((w.mode == 2) | (w.mode == 4)).all(1) | (w.t >= 280) | ((bf >= 0.9) & (w.t > w.b90 + 60)); lost = ((w.mode == 4).any(1) & over).float(); r = r - 0.3 * lost
            s.update(x=x, y=y, v=val, r=r, over=over); B.append(s)
            if over.any(): w.reset(over.nonzero()[:, 0]); w.sense()
            j = w.jobs()
        nextv = judge(*whole(w, j)); adv = torch.zeros(T, E, device='cuda'); a = 0
        for t in reversed(range(T)): live = (~B[t]['over']).float(); d = B[t]['r'] + GAMMA * nextv * live - B[t]['v']; a = d + GAMMA * LAM * live * a; adv[t] = a; nextv = B[t]['v']
        Z = {q: torch.stack([b[q] for b in B]) for q in ('c', 'g', 'm', 'ok', 'a', 'need', 'lp', 'x', 'y', 'v', 'pick')}; ret = adv + Z['v']; A = adv[:, :, None].expand(T, E, D)[Z['need']]; A = (A - A.mean()) / (A.std() + 1e-6); P = {q: Z[q][Z['need']] for q in ('c', 'g', 'm', 'ok', 'a', 'lp')}; X, Y, R = Z['x'].flatten(0, 1), Z['y'].flatten(0, 1), ret.flatten(); agree = (P['a'] == Z['pick'][Z['need']]).float().mean().item()
    net.train(); n = len(A); ent = 0.006 * max(0.15, 1 - (time.time() - t0) / (mins * 60)); kl = 0
    for ep in range(3):
        for i in torch.randperm(n, device='cuda').split(4096):
            L = net(P['c'][i], P['g'][i], P['m'][i], P['ok'][i]); dist = torch.distributions.Categorical(logits=L); lp = dist.log_prob(P['a'][i]); q = (lp - P['lp'][i]); ratio = q.exp(); pl = -torch.min(ratio * A[i], ratio.clamp(0.85, 1.15) * A[i]).mean(); h = dist.entropy().mean(); iv = torch.randint(len(R), (4096,), device='cuda'); vl = F.mse_loss(judge(X[iv], Y[iv]), R[iv]); loss = pl - ent * h + vl; opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(net.parameters(), 0.5); nn.utils.clip_grad_norm_(judge.parameters(), 1.0); opt.step(); kl = (-q).mean().item()
        if kl > 0.03: break
    it += 1; far = min(1, (time.time() - t0) / (mins * 60))
    for gr, lr in zip(opt.param_groups, (1e-3, 1e-3)): gr['lr'] = lr * (1 - 0.9 * far)
    with torch.no_grad():
        for a_, b_ in zip(calm.parameters(), net.parameters()): a_.lerp_(b_, 0.02)
    if it % 10 == 0: say(f'{it} {(time.time()-t0)/60:.1f} min  reward {torch.stack([b["r"] for b in B]).mean().item()*100:.3f}  value error {vl.item():.3f}  entropy {h.item():.2f}  moved {kl:.4f}  same as auction {agree:.2f}  decisions {n}')
    if it % 50 == 0:
        net.eval(); g = score(lambda w, j: decide(w, j, calm)[0]); d = (g[3] - base[3]); say(f'   CHECK on 40 caves it never trained on: base 90% {g[0]:.1f} ({d.mean():+.1f} +- {1.96*d.std()/40**.5:.1f})  mapped {g[1]:.1f}  people {g[2]:.2f}'); q = dict(net=net.state_dict(), judge=judge.state_dict(), opt=opt.state_dict(), it=it, best=min(best, g[0] - 4 * g[2])); torch.save(q, ck); torch.save(calm.state_dict(), f'{HERE}/runs/{name}/{it}.pt')
        if g[0] - 4 * g[2] < best: best = g[0] - 4 * g[2]; torch.save(calm.state_dict(), f'{HERE}/runs/{name}/best.pt')
