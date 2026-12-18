"""B2.1 camera study for sheet 03: small shifts around the B2 camera, horizontal field 65-80 degrees.
Scores each candidate on what the reader must see: the client meeting (consultation room + its occupants) unblocked by monitors,
the stair, the mezzanine edge and the bay. Writes b2-1/View-study.json."""
import sys, json, itertools
import numpy as np
import b2draw as D, model as Mo, pilot
from model import *

def build(skip_screen=False):
    sc = Scene(); P, T, col, src = D.saved(region=(1150, 1345, -2120, -1880))
    meta = Mo.northern()[3]; mats = np.array([m['material'] for m in meta])
    if skip_screen: k = mats[src] != 'screen'; T, col, src = T[k], col[k], src[k]
    sc.add(P, T, col, 'saved', group=src); D.context(sc)
    figs = D.people('day'); D.figures(sc, figs); sc.done(); return sc, figs, meta

def groups(meta, figs):
    names = [m['name'] for m in meta]; mats = [m['material'] for m in meta]
    el = [' '.join(e[0] for e in m['elements']) for m in meta]
    def share(i, key): e = meta[i]['elements']; return sum(key in x[0] for x in e) / max(len(e), 1)
    cons = {i for i in range(len(meta)) if share(i, 'Controlled consultation') > .5}
    meet = cons | {900000 + i for i, f in enumerate(figs) if 1266 < f['x'] < 1278 and -1989 < f['z'] < -1978}
    stair = {i for i in range(len(meta)) if share(i, 'N072 / open stair') > .5}
    mezz = {i for i, n in enumerate(names) if n.startswith('N-05') or 'mezzanine' in n.lower()}
    screen = {i for i, m in enumerate(mats) if m == 'screen'}
    return dict(meet=meet, stair=stair, mezz=mezz, screen=screen, bay={800000 + list(D.CONTEXT).index('Water'), 760000})

def counts(sc, cam, G):
    im, info = R.render(sc, cam, edges=False); hit = info['hit']; g = np.where(hit, sc.G[np.maximum(info['tri'], 0)], -1)
    return {k: int(np.isin(g, list(v)).sum()) for k, v in G.items()}, g

def camera(eye, at, hfov, W=480, H=204):
    fov = float(np.degrees(2 * np.arctan(np.tan(np.radians(hfov) / 2) * H / W))); return Camera(eye, at, W, H, fov=fov)

if __name__ == '__main__':
    sA, figs, meta = build(); sB, _, _ = build(True); G = groups(meta, figs)
    e0 = np.array(D.VIEWS['i']['eye']); a0 = np.array(D.VIEWS['i']['at']); rows = []
    d0 = (a0 - e0)[[0, 2]]; d0 /= np.linalg.norm(d0); side = np.array([-d0[1], d0[0]])      # right-hand sideways shift in plan
    hfs = [int(h) for h in sys.argv[1:]] or [65, 72, 80]
    for sft, back, hf, yaw in itertools.product([-3, -1.5, 0, 1.5, 3], [0, 2, 4, 6, 8], hfs, [-10, -5, 0, 5]):
        p = e0[[0, 2]] + side * sft - d0 * back; eye = np.array([p[0], GROUND + 5.4, p[1]]); c, s = np.cos(np.radians(yaw)), np.sin(np.radians(yaw))
        dv = np.array([c * d0[0] - s * d0[1], s * d0[0] + c * d0[1]]) * 50; at = eye + [dv[0], -.5, dv[1]]
        cA, _ = counts(sA, camera(eye, at, hf), G); cB, _ = counts(sB, camera(eye, at, hf), G)
        blocked = 1 - cA['meet'] / max(cB['meet'], 1)
        rows.append(dict(sideways=sft, back=back, eye=eye.round(2).tolist(), at=at.round(2).tolist(), hfov=hf, yaw=yaw, meetPx=cA['meet'], meetBlockedByMonitor=round(blocked, 3),
                         stairPx=cA['stair'], mezzPx=cA['mezz'], bayPx=cA['bay']))
    f = OUT / 'View-study.json'; old = json.loads(f.read_text())['all'] if f.exists() and len(sys.argv) > 1 else []
    old = [r for r in old if r['hfov'] not in hfs and 'sideways' in r]; rows = old + rows
    ok = [r for r in rows if r['meetBlockedByMonitor'] < .02 and r['stairPx'] > 1500 and r['bayPx'] > 1500 and r['meetPx'] > 1500]
    ok.sort(key=lambda r: -(min(r['stairPx'], 6000) + r['meetPx'] + min(r['bayPx'], 6000) + min(r['mezzPx'], 6000)))
    (OUT / 'View-study.json').write_text(json.dumps(dict(original=D.VIEWS['i'], candidates=len(rows), passing=len(ok), best=ok[:12], all=rows), indent=1))
    for r in ok[:8]: print(r)
    print(len(rows), 'candidates,', len(ok), 'pass')
