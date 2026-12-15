"""B2.1 seawall trace: the promenade-to-seawall gap at Section A2 (Z -1983.5) shown in plan, section and 3D, before and after the proposed connection.
Writes b2-1/evidence/*.png (technical record only; not on the presentation sheets)."""
import numpy as np
from PIL import Image, ImageDraw
import b2draw as D, model as Mo
from model import *
EV = OUT / 'evidence'; EV.mkdir(exist_ok=True)

def scene(proposed):
    sc = Scene(); P, T, col, src = D.saved(region=(1240, 1345, -2060, -1925)); sc.add(P, T, col, 'saved', group=src)
    D.context(sc, region=(1300, 1420, -2070, -1910), proposed=proposed); sc.done(); return sc

def mark(im, cam, pts, col=(214, 173, 79)):
    d = ImageDraw.Draw(im); xy = cam.project(np.array(pts)); d.line([tuple(p) for p in xy], fill=col, width=3); return im

if __name__ == '__main__':
    z = D.SEC['zB']; st, _, _ = Mo.waterfront(); s = st[np.argmin(abs(st[:, 0] - z))]
    import json, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    V = json.loads((OUT / 'Vectors.json').read_text()); wf = V['waterfrontA']
    fig, ax = plt.subplots(1, 2, figsize=(14, 6))
    a = ax[0]; a.fill_betweenx(st[:, 0], st[:, 1], st[:, 3], color='#D6AD4F', alpha=.5, label='gap (proposed connection)')
    a.plot(st[:, 1], st[:, 0], 'k-', lw=1.5, label='promenade edge (context Site, +0.653)'); a.plot(st[:, 3], st[:, 0], '-', color='#555', lw=1.5, label='seawall landward face (Retaining Wall, top +0.712)')
    a.axhline(z, color='#1293C2', ls='--', lw=1); a.text(st[:, 3].max() + .3, z, 'Section A2  Z %.1f: %.2f ft' % (z, s[3] - s[1]), va='center', fontsize=8)
    a.set_xlabel('X (ft, toward the bay)'); a.set_ylabel('Z (ft)'); a.set_title('Plan: gap along the N072 frontage, %d stations, %.2f-%.2f ft' % (len(st), (st[:, 3] - st[:, 1]).min(), (st[:, 3] - st[:, 1]).max()), fontsize=10); a.set_aspect('equal'); a.legend(fontsize=7, loc='lower left')
    a = ax[1]
    for k, c_ in (('Site', 'k'), ('Retaining Wall', '#555'), ('Water', '#1293C2')):
        for x0, y0, x1, y1 in wf.get(k, []): a.plot([x0, x1], [y0, y1], color=c_, lw=1.5)
    a.fill([s[1], s[3], s[3], s[1]], [s[2], s[4], s[4] - 1, s[2] - 1], color='#D6AD4F', label='proposed connection, 1 ft deep')
    a.set_xlim(1355, 1392); a.set_ylim(-6, 4); a.set_aspect('equal'); a.set_xlabel('X (ft)'); a.set_ylabel('Y (ft)'); a.legend(fontsize=7); a.set_title('Section at Z %.1f: site ends X %.2f, wall face X %.2f' % (z, s[1], s[3]), fontsize=10)
    fig.tight_layout(); fig.savefig(EV / 'seawall-plan-section.png', dpi=130)
    for prop in (False, True):
        sc = scene(prop); tag = 'after' if prop else 'before'
        cam = Camera((1364.5, GROUND + 5.0, -1958), (1376, 0, -1990), 1400, 800, fov=50)
        im, _ = R.render(sc, cam, sun=(.6, .7, -.4), ambient=.6, sky=((.56, .72, .88), (.9, .93, .95)), daylight=True); im.convert('RGB').save(EV / ('seawall-3d-%s.png' % tag))
        print(tag, 'done')
