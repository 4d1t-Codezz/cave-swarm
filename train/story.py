"""Turns a run's log into the few numbers the opening and the explainer show. python story.py <name> [last step, where the network in use was saved]  -> src/training.json"""
import sys, re, json, os
HERE = os.path.dirname(os.path.abspath(__file__)); name = sys.argv[1]; L = open(f'{HERE}/runs/{name}/log.txt').read().splitlines(); base = float(re.search(r'base 90% ([\d.]+)', L[0])[1]); pts = [[0, base]]; it = 0; mins = 0; stop = int(sys.argv[2]) if len(sys.argv) > 2 else 10**9
for l in L:
    m = re.match(r'(\d+) ([\d.]+) min', l)
    if m and int(m[1]) > stop: break
    if m: it, mins = int(m[1]), float(m[2])
    m = re.search(r'CHECK.*base 90% ([\d.]+)', l)
    if m: pts.append([round(it * 320 * 64 / 86400, 1), float(m[1])])
json.dump(dict(auction=base, days=round(it * 320 * 64 / 86400), minutes=round(mins), caves=440, points=pts), open(f'{HERE}/../src/training.json', 'w')); print('simulated days of flying:', round(it * 320 * 64 / 86400), 'in', mins, 'minutes;', len(pts), 'points; last', pts[-3:])
