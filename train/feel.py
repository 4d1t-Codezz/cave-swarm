"""The same averages as tools/dev/feel.mjs, from the practice world."""
import sys; from policy import *; from world import *
net = Net().cuda(); net.load_state_dict(torch.load(sys.argv[1])); d = load(range(301, 313)); w = World(d, 48, 1); w.reset(w.e, torch.arange(12, device='cuda').repeat(4)); A = dict(jobs=[], self=[], pairs=[])
with torch.no_grad():
    for t in range(130): w.sense(); j = w.jobs(); k, s = decide(w, j, net); n = s['need'] & (w.b90[:, None] > w.t[:, None] - 30); A['jobs'].append(s['c'][n][s['ok'][n]]); A['self'].append(s['g'][n]); m = s['m'][n][s['ok'][n]]; A['pairs'].append(m[m[..., -1] > 0]); w.act(k, j)
for k, v in A.items(): v = torch.cat(v); print(k, len(v), ' '.join(f'{a:.2f}/{b:.2f}' for a, b in zip(v.mean(0).tolist(), v.std(0).tolist())))
