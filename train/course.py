"""Turns DARPA's survey of the SubT finals course (a million loose points) into a solid cave the simulator can fly in.
python -I train/course.py   reads data/subt/, writes public/subt-finals.bin and data/subt/plan.png to check by eye.
Source: systems_final.pcd and the prize round object list from https://bitbucket.org/subtchallenge/finals_ground_truth (DARPA Subterranean Challenge). No licence is stated there: do not publish the input or the output until that is settled."""
import csv, gzip, json, struct, sys
import numpy as np
from pathlib import Path
from scipy import ndimage as nd
from PIL import Image
D = Path('data/subt'); h = 0.1            # working voxel, metres
SEAL, DOOR, THICK = 0.25, 0.42, 0.05      # gaps under 2*SEAL are closed; a drone needs DOOR of room; walls are thickened by THICK so that thin ones stay shut
CELL, SHIFT = 0.2, np.array([19.5, 32.3, 6.5])  # grid spacing used by the simulator; where DARPA's origin (the start gate) lands, so that the whole course has positive coordinates
b = (D / 'systems_final.pcd').read_bytes(); P = np.array(b[b.index(b'\n', b.index(b'DATA')) + 1:].split(), dtype=np.float32).reshape(-1, 3); print(f'{len(P):,} points')
lo = np.array([-19., -31.8, -6.]); hi = np.array([83.4, 147.2, 8.8]); P = P[((P > lo + .2) & (P < hi - .2)).all(1)]
n = np.round((hi - lo) / h).astype(int) + 1; at = lambda p: tuple(np.round((np.asarray(p) - lo) / h).astype(int))
ball = lambda r: np.hypot(*np.mgrid[-r:r + 1, -r:r + 1])[:, :, None] <= r + .3
wall = np.zeros(n, bool); wall[tuple(np.round((P - lo) / h).astype(int).T)] = True
near = nd.distance_transform_edt(~wall).astype(np.float32) * h
flat = nd.binary_dilation(wall, ball(3)); roofed = np.maximum.accumulate(flat[:, :, ::-1], axis=2)[:, :, ::-1]; floored = np.maximum.accumulate(flat, axis=2)
air = roofed & floored; del flat, roofed, floored
X, Y, Z = np.ogrid[lo[0]:hi[0] + h / 2:h, lo[1]:hi[1] + h / 2:h, lo[2]:hi[2] + h / 2:h]; X, Y, Z = X[:n[0]], Y[:, :n[1]], Z[:, :, :n[2]]
air &= ~((X < 1.2) & (Y < 18)) | ((X > -6) & (abs(Y) < 3.6) & (Z < 2.6))  # outside the gate, keep only the staging box
air = nd.binary_closing(air, ball(8)) & (near > SEAL)                     # speckle where the scan of a high roof is thin
for a in range(3): e = [slice(None)] * 3; e[a] = [0, 1, -2, -1]; air[tuple(e)] = False
s = at((-3, 0, 1.2)); core = nd.distance_transform_edt(air).astype(np.float32) * h + SEAL > DOOR
lab, _ = nd.label(core); assert lab[s], 'start is not in open air'; main = lab == lab[s]; np.save(D / 'room.npy', (nd.distance_transform_edt(air) * h + SEAL).astype(np.float16)); cnt = np.bincount(lab.ravel()); cnt[0] = 0; print('largest pieces, m3', np.sort(cnt)[-5:][::-1] * h**3, 'start in', cnt[lab[s]] * h**3); del lab, core
out = nd.distance_transform_edt(~main).astype(np.float32) * h; into = nd.distance_transform_edt(main).astype(np.float32) * h
phi = np.where(main, into, -out) + DOOR - THICK   # metres to the nearest wall, negative in rock
m = phi > 0; H = np.where(m.any(2), m.sum(2) * h, 0); img = np.clip(60 + H * 28, 0, 255) * (H > 0); rgb = np.stack([img] * 3, 2).astype(np.uint8)
mid = [int(round((z - lo[2]) / h)) for z in (-2.5, .8)]
rows = [(r[0], *map(float, r[1:4])) for r in csv.reader(open(D / 'prize.csv'), delimiter='\t') if r]
for k, x, y, z in rows:
    i, j, l = at((x, y, z)); d = phi[i, j, l]
    if k in ('survivor', 'vent'): print(k, (x, y, z), 'room around it', round(float(d), 2), 'most within 1 m', round(float(phi[i-10:i+11, j-10:j+11, l-5:l+11].max()), 2)); rgb[i-5:i+6, j-5:j+6] = (255, 60, 60) if k == 'survivor' else (60, 160, 255)
missing = [r for r in rows if phi[tuple(slice(v - 12, v + 13) for v in at(r[1:]))].max() < .35]; print('objects nowhere near open air:', missing)
Image.fromarray(rgb.transpose(1, 0, 2)[::-1]).save(D / 'plan.png'); print('open volume', round(m.sum() * h**3), 'm3, floor area', round((H > 0).sum() * h * h), 'm2')

# What the simulator needs: the solid on a 0.2 m grid, the real places of the warm things, and narrow spots where a tunnel could fall in.
k = round(CELL / h); G = phi[::k, ::k, ::k]; org = lo + SHIFT
I = np.round(np.clip(G, -1, 12) * 256).astype(np.int16).transpose(2, 1, 0); d = I.copy(); d[:, :, 1:] = I[:, :, 1:] - I[:, :, :-1]
def floor_near(p):  # the closest place with sitting room, then straight down to the floor
    i = at(p); r = 16; box = tuple(slice(v - r, v + r + 1) for v in i); c = np.argwhere(phi[box] > .62) - r; c = c[np.argsort((c ** 2).sum(1))][0] + i; z = c[2]
    while phi[c[0], c[1], z] > 0.02: z -= 1
    q = lo + np.array([c[0], c[1], z]) * h; way = np.array(p[:2]) - q[:2]; return q, np.arctan2(*-way[::-1])
top = (nd.maximum_filter(phi[::2, ::2, ::2], 9) == phi[::2, ::2, ::2]) & (phi[::2, ::2, ::2] > .75) & (phi[::2, ::2, ::2] < 1.5); C = np.argwhere(top) * 2 * h + lo; np.random.default_rng(1).shuffle(C); weak = []
for c in C:
    if np.hypot(*(c[:2] + [3, 0])) > 16 and all(np.linalg.norm(c - w) > 11 for w in weak): weak.append(c)
f = floor_near((-3, 0, 1.2))[0]; people = []
for kind, *p in rows:
    if kind == 'survivor': q, yaw = floor_near(p); print('survivor moved', np.round(q - p, 2)); people.append({'at': (q + SHIFT).round(3).tolist(), 'yaw': round(float(yaw), 3)})
head = {'name': 'DARPA SubT finals course, 2021', 'cell': CELL, 'room': 0.35, 'grid': {'n': [206, 360, 32], 'cell': 0.5}, 'org': org.round(3).tolist(), 'n': list(I.shape[::-1]), 'start': (f + SHIFT + [0, 0, .6]).round(3).tolist(), 'people': people,
        'vents': [(np.array(r[1:]) + SHIFT).round(3).tolist() for r in rows if r[0] == 'vent'], 'weak': [{'at': (w + SHIFT).round(2).tolist(), 'r': round(float(phi[at(w)]) + 1.6, 2)} for w in weak]}
j = json.dumps(head).encode(); j += b' ' * (-len(j) % 4); Path('public').mkdir(exist_ok=True); z = gzip.compress(struct.pack('<I', len(j)) + j + d.tobytes(), 9, mtime=0); Path('public/subt-finals.bin').write_bytes(z); print(head['n'], 'grid', f'{I.size/1e6:.1f}M, file {len(z)/1e6:.2f} MB,', len(weak), 'weak spots, start', head['start'], 'people', people)

# Do any walls leak at this spacing? At every scanned point, the blended grid should say "wall", or very nearly.
v = nd.map_coordinates(np.clip(G, -1, 12), ((P[::5] - lo) / CELL).T, order=1); print('scan points left in open air by more than 10, 15, 20, 30 cm, %:', [round(float((v > t).mean() * 100), 3) for t in (.1, .15, .2, .3)])
