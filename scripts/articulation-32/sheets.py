"""Stage A / Production 3.2 - review sheets (22 x 11 in, black) assembled from the model-derived illustrations.
Vector text and annotation over rendered model views. Run after drawings.py."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase import pdfmetrics as fonts
from reportlab.pdfbase.ttfonts import TTFont
from shapely.geometry import Point
import design as D, source
from design import G, T1, T2, LEVEL

OUT = source.OUT; ILL = OUT / 'illustrations'
W_, L_, ICE, BLUE, MID, CYAN, TEAL, DARK, DEEP, GOLD = '#F7F6F5 #B9BEC6 #9BD5E4 #71BEDA #43A9CF #1293C2 #0E6F92 #095775 #073C52 #D6AD4F'.split()
K = '#000000'
try:
    for n, k in (('A', 'arial'), ('B', 'arialbd')): fonts.registerFont(TTFont(n, 'C:/Windows/Fonts/' + k + '.ttf'))
    FONT = 'Arial'
except Exception:
    A_, B_ = 'Helvetica', 'Helvetica-Bold'; FONT = 'Helvetica (Arial unavailable on this machine)'
else:
    A_, B_ = 'A', 'B'
FA = {'A': A_, 'B': B_}
PW, PH = 22 * 72, 11 * 72

class Sheets:
    def __init__(self, path):
        self.c = canvas.Canvas(str(path), pagesize=(PW, PH), pageCompression=1); self.c.setTitle('The Interface / Miami Innovation Exchange / Production 3.2 Stage A review'); self.n = 0
    def text(self, x, y, t, size=12, col=W_, f='A', align=0):
        self.c.setFillColor(HexColor(col)); self.c.setFont(FA[f], size)
        [self.c.drawString, self.c.drawCentredString, self.c.drawRightString][align](x, PH - y, str(t))
    def area(self, x, y, w, h, col, stroke=None, lw=.6):
        self.c.setFillColor(HexColor(col))
        if stroke: self.c.setStrokeColor(HexColor(stroke)); self.c.setLineWidth(lw)
        self.c.rect(x, PH - y - h, w, h, stroke=int(bool(stroke)), fill=1)
    def path(self, pts, col=W_, lw=.6, fill=None, dash=None, loop=False):
        if len(pts) < 2: return
        p = self.c.beginPath()
        for i, (x, y) in enumerate(pts): (p.lineTo if i else p.moveTo)(x, PH - y)
        if loop: p.close()
        self.c.setLineWidth(lw); self.c.setStrokeColor(HexColor(col)); self.c.setDash(dash or []); self.c.setLineCap(1); self.c.setLineJoin(1)
        if fill: self.c.setFillColor(HexColor(fill))
        self.c.drawPath(p, stroke=int(lw > 0), fill=int(bool(fill))); self.c.setDash([])
    def bar(self, x, y, w, col=DARK): self.path([(x, y), (x + w, y)], col, .7)
    def label(self, x, y, name, col=GOLD, sz=8.5, bg=K, f='B'):
        w = fonts.stringWidth(name, FA[f], sz) + 8; self.area(x - w / 2, y - sz * .82, w, sz + 5, bg); self.text(x, y + sz * .36, name, sz, col, f, 1)
    def para(self, x, y, w, t, sz=11.5, col=L_, lead=None, f='A'):
        for s in simpleSplit(t, FA[f], sz, w):
            self.text(x, y, s, sz, col, f); y += lead or sz * 1.42
        return y
    def head(self, title, side, sub=''):
        if self.n: self.c.showPage()
        self.n += 1; self.area(0, 0, PW, PH, K)
        self.text(40, 33, 'THE  INTERFACE     /     MIAMI  INNOVATION  EXCHANGE      +      03.2  STAGE  A', 10, GOLD, 'B')
        self.text(PW - 40, 33, side, 11, L_, 'B', 2); self.bar(40, 45, PW - 80)
        self.text(40, 87, title, 32, W_, 'B')
        if sub: self.para(42, 111, PW - 120, sub, 12, L_)
        self.bar(40, PH - 41, PW - 80)
        self.text(40, PH - 20, 'ONE HERALD PLAZA     /     ARCHITECTURAL ARTICULATION      •      STAGE A REVIEW, NOT A FINAL BOARD     /     DIMENSIONS IN FEET UNLESS NOTED', 9, L_, 'B')
        self.text(PW - 40, PH - 19, 'A%02d' % self.n, 13, GOLD, 'B', 2)
    def img(self, name, x, y, w=None, h=None):
        f = ILL / (name + '.png'); a, b = Image.open(f).size
        if w is None: w = h * a / b
        if h is None: h = w * b / a
        s = min(w / a, h / b)
        self.c.drawImage(str(f), x, PH - y - b * s, width=a * s, height=b * s); return a * s, b * s
    def scalebar(self, x, y, ft_per_in, total=100, step=20):
        k = 72 / ft_per_in
        for i in range(total // step):
            self.area(x + i * step * k, y, step * k, 4, W_ if i % 2 == 0 else GOLD)
        for v in range(0, total + 1, step): self.text(x + v * k, y + 15, str(v), 8, L_, 'A', 1)
        self.text(x + total * k + 10, y + 6, 'ft', 8, L_)
    def swatch(self, x, y, col, name, kind='fill', w=22):
        if kind == 'fill': self.area(x, y - 7, w, 9, col, stroke='#3a3a3a', lw=.3)
        elif kind == 'line': self.path([(x, y - 2.5), (x + w, y - 2.5)], col, 2.4)
        elif kind == 'dash': self.path([(x, y - 2.5), (x + w, y - 2.5)], col, 1.2, dash=[4, 3])
        elif kind == 'dot': self.path([(x, y - 2.5), (x + w, y - 2.5)], col, 1.6, dash=[.1, 4])
        elif kind == 'door': self.label(x + w / 2, y - 3, 'N1', GOLD, 6.5, bg='#1a1a1a')
        self.text(x + w + 7, y, name, 8.8, L_)

class Plan:
    """World (x, z) to sheet for a plan image placed at true scale."""
    def __init__(self, sh, name, meta, x, y, ft_per_in=None):
        self.sh = sh; self.x0, self.x1, self.z0, self.z1 = meta['window']; fpi = ft_per_in or meta['sheetFtPerInch']
        self.k = 72 / fpi; self.ox, self.oy = x, y; self.w, self.h = (self.z1 - self.z0) * self.k, (self.x1 - self.x0) * self.k
        if name: sh.c.drawImage(str(ILL / (name + '.png')), x, PH - y - self.h, width=self.w, height=self.h)
    def p(self, x, z): return (self.ox + (z - self.z0) * self.k, self.oy + (x - self.x0) * self.k)
    def line(self, pts, **kw): self.sh.path([self.p(x, z) for x, z in pts], **kw)
    def geom(self, g, **kw):
        for p in getattr(g, 'geoms', [g]):
            if p.is_empty: continue
            if p.geom_type == 'Polygon':
                self.line(list(p.exterior.coords), loop=True, **kw)
                for h in p.interiors: self.line(list(h.coords), loop=True, **{**kw, 'fill': None})
            elif p.geom_type in ('LineString', 'LinearRing'): self.line(list(p.coords), **{**kw, 'fill': None})
    def label(self, x, z, t, **kw):
        a, b = self.p(x, z); self.sh.label(a, b, t, **kw)
    def clip(self):
        c = self.sh.c; c.saveState(); p = c.beginPath(); p.rect(self.ox, PH - self.oy - self.h, self.w, self.h); c.clipPath(p, stroke=0, fill=0)
    def unclip(self): self.sh.c.restoreState()

def doors():
    out = []
    for n in ('Southern', 'Northern'):
        for dd in json.load(open(source.V31 / (n + '.json')))['doors']: out.append((dd['id'], dd['target'], dd['outside']))
    return out

def exits(pl, sz=7):
    for id_, t, o in doors():
        if not (pl.x0 < t[0] < pl.x1 and pl.z0 < t[1] < pl.z1): continue
        pl.line([t, o], col=ICE, lw=1.0, dash=[3, 2]); a, b = pl.p(*o); pl.sh.label(a, b, id_, GOLD, sz, bg='#1a1a1a')

def build():
    d = D.build(); rec = json.load(open(OUT / 'Landscape.json')); ill = json.load(open(OUT / 'Illustrations.json'))
    sh = Sheets(OUT / 'Stage-A.pdf'); S, N = d['S'], d['N']; AS, AN = d['AS'], d['AN']
    ps, pn = rec['source']['Southern'], rec['source']['Northern']
    ramp = [DEEP, DARK, TEAL, CYAN, MID, BLUE, ICE, '#C9E8F0', W_]

    # ---------------- A01 source
    sh.head('Stepped Amphitheater recovered', 'A01   /   SOURCE', 'Saved rule id vertical-walls in clusters 9071c4ff (Southern) and 5012c4a1 (Northern). Blue steps show the eight saved 0.96 ft banks. Gold marks where the typology meets the polygon perimeter.')
    meta = dict(window=[1040, 1345, -2530, -1765], sheetFtPerInch=60)
    pl = Plan(sh, None, meta, 44, 150); sh.area(pl.ox, pl.oy, pl.w, pl.h, '#060a0d')
    pl.clip()
    for r in (S, N):
        pl.geom(r['zone'], col='#8a8f96', lw=.8)
        lay = {l['name']: l for l in r['saved']['layers']}
        for b in r['parts']:
            pl.geom(r['parts'][b], col=DEEP, lw=.2, fill=ramp[0])
            for i in range(1, 9):
                if (b, i) in r['banks']: pl.geom(r['banks'][(b, i)][0], col='#04212d', lw=.15, fill=ramp[i])
        pl.geom(r['stage'], col='#222', lw=.3, fill='#5b6068')
        for L in r['saved']['letters']:
            P = np.array(L['mesh']['positions']).reshape(-1, 3); a, b_ = pl.p(P[:, 0].mean(), P[:, 2].mean()); sh.text(a, b_ + 2.2, L['letter'], 6.2, K, 'B', 1)
        pl.geom(r['territory'], col=GOLD, lw=.9)
        for s in r['perimeter']: pl.line(list(s.coords), col=GOLD, lw=4.2 if s in (AS, AN) else 1.6, dash=None if s in (AS, AN) else [3, 3])
    pl.unclip()
    pl.label(1082, -2302, 'SOUTH ATTACHMENT  %.1f ft' % AS.length, sz=8); pl.label(1240, -2052, 'NORTH ATTACHMENT  %.1f ft' % AN.length, sz=8)
    pl.label(1298, -2468, 'south tip %.1f ft, not court facing' % S['perimeter'][1].length, col=L_, sz=7, f='A'); pl.label(1160, -1792, 'north end %.1f ft, not court facing' % [s for s in N['perimeter'] if s is not AN][0].length, col=L_, sz=7, f='A')
    pl.label(1200, -2410, 'SOUTHERN', col=W_, sz=9); pl.label(1130, -1900, 'NORTHERN', col=W_, sz=9); pl.label(1250, -2127, 'OPEN COURT  96.8 ft BETWEEN POLYGONS', col=L_, sz=7.5, f='A')
    yb = pl.oy + pl.h + 18; sh.scalebar(44, yb, 60, 100, 20); sh.text(190, yb + 6, '1 in = 60 ft   /   N \u2192   /   street above, bay below', 9, L_)
    x = 44
    for i in range(9):
        sh.area(x + 430 + i * 30, yb - 1, 30, 9, ramp[i]); sh.text(x + 445 + i * 30, yb + 20, '%.2f' % (ps['worldTopsFeet'][i]), 7, L_, 'A', 1)
    sh.text(x + 430, yb - 6, 'Saved floor and banks 1 to 8, world Y in ft', 8, L_); sh.area(x + 715, yb - 1, 22, 9, '#5b6068'); sh.text(x + 743, yb + 7, 'saved performance platforms with L / U / V', 8, L_)
    iw = 453; y2 = yb + 34
    w1, h1 = sh.img('01-saved-amphitheater-axon', 44, y2, w=iw); w2, h2 = sh.img('02-developed-amphitheater-axon', 44 + iw + 12, y2, w=iw)
    sh.text(44, y2 + h1 + 13, '01  Original saved geometry of both clusters, isolated', 9, L_); sh.text(44 + iw + 12, y2 + h1 + 13, '02  Production 3.1 developed terraces T1 to T4, isolated', 9, L_)
    X = 1010; y = 160; cw = PW - X - 44
    sh.text(X, y, 'Verified in the saved clusters', 15, GOLD, 'B'); y += 22
    rows = [('Rule id / name', 'vertical-walls  /  Stepped Amphitheater'), ('Platform thickness', '%.2f ft' % ps['platformThicknessFeet']), ('Initial stage offset', '0.8 ft (formation record)'),
            ('Bank tread, measured', '%.2f ft South  /  %.2f ft North' % (ps['measuredTreadFeet'], pn['measuredTreadFeet'])), ('Bank rise', '%.2f ft = 0.12 \u00d7 8 ft letter' % ps['bankRiseFeet']),
            ('Banks', '%d, top %.2f ft above datum %.3f' % (ps['banks'], ps['topAboveDatumFeet'], ps['datumFeet'])),
            ('Source letters', 'South %d (L%d U%d V%d)   North %d (L%d U%d V%d)' % (ps['sourceLetters'], *[ps['letterCounts'][k] for k in 'LUV'], pn['sourceLetters'], *[pn['letterCounts'][k] for k in 'LUV'])),
            ('Territory', 'South %s ft\u00b2 (12.5%%)   North %s ft\u00b2 (25%%)' % (format(round(ps['territoryFt2']), ','), format(round(pn['territoryFt2']), ','))),
            ('Developed 3.1 levels', 'T1 3.22   T2 5.14   T3 6.10   T4 9.94 ft')]
    for a, b in rows:
        sh.text(X, y, a, 9.5, L_); sh.text(X + 150, y, b, 9.5, W_); y += 15
    y += 10; sh.text(X, y, 'Five things kept apart', 15, GOLD, 'B'); y += 20
    for t in ['1  Building boundary: the white polygon outline.', '2  Typology territory: the gold outline. It touches the perimeter only at the four gold segments.',
              '3  Generated terraces: eight saved banks rising away from the letter platforms.', '4  Developed surfaces: Production 3.1 regrouped the banks into T1 to T4. Crown walks stop 27 to 28 ft short of both court-facing boundaries.',
              '5  Other typologies: no geometry above 12 ft overhangs either attachment. The Vertical Void Lobby and S3 landing beside the south tip are not used.']:
        y = sh.para(X, y, cw, t, 10.2, L_) + 4
    y += 8; sh.text(X, y, 'Observation', 15, GOLD, 'B'); y += 20
    sh.para(X, y, cw, 'The two court-facing boundaries do not face each other. The southern one looks at the street and ends in a point. They sit %.0f ft apart, so the link has to bend. Both arrive at T1 and T2, not at the crown.' % S['territory'].distance(N['territory']), 10.8, W_)

    # ---------------- A02 attachments
    sh.head('Where the extension attaches', 'A02   /   ATTACHMENT BOUNDARIES', 'Each plan is the model seen from above. Gold is the Stepped Amphitheater perimeter. Levels left of the tag are developed Production 3.1; levels in the strip are new.')
    for name, key, x, lv, runs, seg, flush in (('07s-attachment-south', 'Southern', 44, d['levelsS'], d['runsS'], AS, rec['attachment']['Southern']), ('07n-attachment-north', 'Northern', 44 + 600, d['levelsN'], d['runsN'], AN, rec['attachment']['Northern'])):
        pl = Plan(sh, name, ill[name], x, 150); pl.clip()
        r = S if key == 'Southern' else N
        pl.geom(r['territory'], col=GOLD, lw=.8); pl.line(list(seg.coords), col=GOLD, lw=4)
        for k, g in d['regions'].items():
            for p in getattr(g, 'geoms', [g]):
                if p.area > 60 and pl.x0 + 3 < p.representative_point().x < pl.x1 - 3 and pl.z0 + 3 < p.representative_point().y < pl.z1 - 3:
                    q = p.representative_point(); pl.label(q.x, q.y, '+%.2f' % LEVEL(k), col=W_, sz=7.5)
        for rr in runs:
            m = rr['line'].interpolate(.5, normalized=True); a = rr['line'].interpolate(.4, normalized=True); b = rr['line'].interpolate(.6, normalized=True)
            t = np.array([b.x - a.x, b.y - a.y]); t /= np.linalg.norm(t); n = np.array([-t[1], t[0]])
            if not r['territory'].contains(Point(m.x + n[0] * 3, m.y + n[1] * 3)): n = -n
            if rr['b'] - rr['a'] >= 3: pl.label(m.x + n[0] * 4.5, m.y + n[1] * 4.5, '%.2f' % LEVEL(rr['k']), col=GOLD, sz=7.5)
        exits(pl); pl.unclip()
        sh.text(x, 150 + pl.h + 16, '%s attachment   /   1 in = 10 ft   /   N \u2192' % key, 10, W_, 'B'); sh.scalebar(x + 300, 150 + pl.h + 8, 10, 30, 10)
    X = 44 + 1200 + 22; y = 162; cw = PW - X - 44
    for key, seg in (('Southern', AS), ('Northern', AN)):
        a = rec['attachment'][key]; sh.text(X, y, key + '  /  %.1f ft of perimeter' % a['lengthFt'], 14, GOLD, 'B'); y += 20
        sh.text(X, y, 'along boundary', 8.5, L_); sh.text(X + 92, y, 'developed', 8.5, L_); sh.text(X + 160, y, 'extension meets it at', 8.5, L_); y += 13
        for r_ in a['developed']:
            ext = '  '.join('%.2f (%.0f ft)' % (LEVEL(int(k)), v) for k, v in sorted(r_['extensionBanksFt'].items()))
            sh.text(X, y, '%4.1f \u2013 %4.1f ft' % (r_['fromFt'], r_['toFt']), 9, W_); sh.text(X + 92, y, '%.2f' % r_['developedLevelFt'], 9, W_); sh.text(X + 160, y, ext[:44], 9, GOLD if r_['flushFt'] > 0 else L_); y += 13
        y += 12
    c = rec['checks']
    y = sh.para(X, y, cw, 'Flush, level joints: %.0f ft south and %.0f ft north. Elsewhere the strip is lower than the building terrace and the existing terrace edge stays exposed as a riser.' % (c['flush']['southFt'], c['flush']['northFt']), 10.5, W_) + 8
    y = sh.para(X, y, cw, 'The strip touches the polygons for %.1f ft in total, all of it on Stepped Amphitheater perimeter (%.1f ft south, %.1f ft north). It overlaps neither polygon. No lobby, gallery or plate edge is used.' % (c['contact']['totalFt'], c['contact']['southFt'], c['contact']['northFt']), 10.5, L_) + 8
    y = sh.para(X, y, cw, 'The northern notch keeps the saved amphitheater floor at 1.40 ft. The strip steps down to it as a compact bowl of 3.5 ft banks. S3 and N4 are untouched.', 10.5, L_)

    # ---------------- A03 axonometric
    sh.head('One terraced strip between two buildings', 'A03   /   COMBINED SITE AXONOMETRIC', 'Production 3.1 buildings and Miami context with the Production 3.2 landscape, drive and court. Gold marks the two attachment boundaries.')
    w, h = sh.img('03-site-axon-street', 44, 138, w=1000); sh.text(44, 138 + h + 14, '03  From the street side, looking toward the bay', 9.5, L_)
    w2, h2 = sh.img('05-court-axon', 1056, 138, w=PW - 1056 - 44); sh.text(1056, 138 + h2 + 14, '05  Exchange court, crossing and both noses', 9.5, L_)
    w3, h3 = sh.img('04-site-axon-bay', 1056, 138 + h2 + 30, w=PW - 1056 - 44); sh.text(1056, 138 + h2 + 30 + h3 + 14, '04  From the bay side: hammerhead and arrival crossing', 9.5, L_)

    # ---------------- A04 site plan
    sh.head('Overall site plan', 'A04   /   SITE PLAN', 'Model seen from above at 1 in = 50 ft. The street is above, Biscayne Bay below, north to the right, as on the Production 3.1 sheets.')
    m = ill['06-site-plan']; pl = Plan(sh, '06-site-plan', m, 44, 140); pl.clip()
    pl.line(list(AS.coords), col=GOLD, lw=2.6); pl.line(list(AN.coords), col=GOLD, lw=2.6)
    pl.geom(d['clear'], col=GOLD, lw=.6, dash=[3, 2])
    for name, (xa, xb, za, zb) in {'S015': (1136, 1294, -2516, -2424), 'N072': (1224, 1314, -2044, -1938), 'N008': (1194, 1279, -1938, -1848)}.items():
        pl.line([(xa, za), (xa, zb), (xb, zb), (xb, za)], col=GOLD, lw=1.3, loop=True); pl.label(xa - 7, za + 16, name, sz=8)
    exits(pl)
    for t, x, z in (('STREET', 1022, -2140), ('BISCAYNE BAY', 1397, -2140), ('SOUTHERN', 1205, -2380), ('NORTHERN', 1150, -1900), ('26 ft FIRE + SERVICE DRIVE', 1245, -2126), ('HAMMERHEAD 120 ft', 1344, -2126), ('TERRACED STRIP', 1120, -2222), ('FLUSH CROSSING', 1150, -2100), ('SERVICE BAY', 1221, -2160)):
        pl.label(x, z, t, col=W_ if t in ('SOUTHERN', 'NORTHERN', 'STREET', 'BISCAYNE BAY') else GOLD, sz=7.5)
    pl.unclip()
    yb = 140 + pl.h + 16; sh.scalebar(44, yb, 50, 100, 20); sh.text(210, yb + 6, '1 in = 50 ft  (1:600)   /   N \u2192', 9, L_)
    X = 44 + pl.w + 24; y = 152
    sh.text(X, y, 'Legend', 14, GOLD, 'B'); y += 20
    for col, name, kind in [(GOLD, 'Stepped Amphitheater attachment boundary', 'line'), ('#cfc5b0', 'Terraces and walks (new)', 'fill'), ('#a39d92', 'Shared court ground +1.30', 'fill'), ('#4a4c50', 'Fire and service drive, turnaround', 'fill'),
                            (GOLD, 'Clear vehicle envelope 26 ft + 2 ft shy', 'dash'), ('#c4b89c', 'Flush pedestrian crossing', 'fill'), ('#6f8f3e', 'Planted garden and rain garden', 'fill'), ('#8b8b89', 'Street sidewalk at street level', 'fill'),
                            ('#F1EFEC', 'Buildings, Production 3.1 unchanged', 'fill'), (ICE, 'Exit route to exterior landing (3.1)', 'dash'), (GOLD, 'Proposed fire exit door (3.1, pending)', 'door'), (GOLD, 'Detailed study locator', 'line')]:
        sh.swatch(X, y, col, name, kind); y += 15
    y += 10
    v = rec['vehicle']
    y = sh.para(X, y, PW - X - 44, 'Drive: %.0f ft from kerb to turnaround, %.0f ft clear, on axis Z %.0f. The street model sits about %.1f ft above the court, so the first %.0f ft falls at %.1f%%.' % (v['lengthFt'], v['clearWidthFt'], v['axisZ'], v['apron']['fromFt'] - v['apron']['toFt'], v['apron']['lengthFt'], v['apron']['gradePercent']), 10, L_) + 6
    sh.para(X, y, PW - X - 44, 'The turnaround sits on the bay side of the neck, away from the terraces. Vehicle geometry is schematic and not reviewed by a fire department.', 10, L_)

    # ---------------- A05 court plan
    sh.head('Exchange court plan', 'A05   /   ENLARGED PLAN', 'Model seen from above at 1 in = 30 ft. Tags give terrace levels in feet. The upper terrace carries the walk; lower terraces carry seats, platforms and gardens.')
    m = ill['07-court-plan']; pl = Plan(sh, '07-court-plan', m, 44, 128); pl.clip()
    pl.line(list(AS.coords), col=GOLD, lw=3.2); pl.line(list(AN.coords), col=GOLD, lw=3.2)
    pl.geom(d['clear'], col=GOLD, lw=.7, dash=[4, 3])
    for k, g in d['regions'].items():
        for p in getattr(g, 'geoms', [g]):
            pl.geom(p, col='#2b2620', lw=.35)
            if p.area > 190:
                q = p.representative_point(); pl.label(q.x, q.y, ('T2 ' if k == 4 else 'T1 ' if k == 2 else '') + '+%.2f' % LEVEL(k), col=W_ if k in (2, 4) else L_, sz=7.5)
    for g in d['half'].values(): pl.geom(g, col='#2b2620', lw=.3)
    pl.line(list(d['walk'].coords), col=GOLD, lw=1.0, dash=[6, 4])
    for l in d['lanes']:
        q = l['pts'][len(l['pts']) // 2]; pl.label(q[0], q[1], 'RAMP 1:12.5', sz=6.5)
    c0 = d['pts'][d['ic']]; pl.label(c0[0], c0[1], 'FLUSH CROSSING +1.30', sz=7.5); pl.label(1206, -2120, '26 ft CLEAR, 13.5 ft HIGH', sz=7); pl.label(1221, -2158, 'SERVICE BAY 12 \u00d7 50', sz=7)
    pl.label(1288, -2126, 'ARRIVAL CROSSING', sz=7); pl.label(1069, -2126, 'APRON 8%', sz=7); pl.label(1160, -2238, 'INNER COURT +1.30', col=L_, sz=7.5, f='A'); pl.label(1090, -2070, 'STREET FORECOURT +1.30', col=L_, sz=7.5, f='A')
    for pk in d['pockets']:
        q = pk['ring'].centroid; pl.label(q.x + 7, q.y, 'GARDEN' if pk['kind'] == 'garden' else 'PLATFORM', col=L_, sz=6.3, f='A')
    for g in d['rain']: pl.label(g.centroid.x + 9, g.centroid.y, 'RAIN GARDEN', col=L_, sz=6.3, f='A')
    exits(pl); pl.unclip()
    X = 44 + pl.w + 26; y = 140; cw = PW - X - 44
    sh.scalebar(X + 330, 131, 30, 100, 20); sh.text(X + 600, 137, '1 in = 30 ft  (1:360)   /   N \u2192', 9, L_)
    sh.text(X, y, 'Legend', 14, GOLD, 'B'); y += 20
    colA = [(GOLD, 'Attachment boundary', 'line'), ('#cfc5b0', 'Walkable terrace', 'fill'), ('#e2d8c2', 'Seat bank, 0.96 ft rise, 3.5 ft tread', 'fill'), ('#bdb39f', 'Garden half riser, 0.48 ft', 'fill'), ('#d9d0bd', 'Ramp lane 1:12.5, 5 ft', 'fill'),
            ('#9a6238', 'Timber seat edge, platform, bench', 'fill'), ('#6f8f3e', 'Polygonal garden, hedge, rain garden', 'fill'), (GOLD, 'Primary walk on the upper terrace', 'dash')]
    colB = [('#a39d92', 'Court ground', 'fill'), ('#4a4c50', 'Fire and service drive', 'fill'), (GOLD, 'Clear vehicle envelope', 'dash'), ('#c4b89c', 'Flush crossing', 'fill'), (GOLD, 'Detectable warning strip', 'fill'),
            ('#6a6f72', 'Bollard outside the envelope', 'fill'), (ICE, 'Exit route to landing (3.1)', 'dash'), (GOLD, 'Proposed fire exit door (3.1)', 'door')]
    yy = y
    for col, name, kind in colA: sh.swatch(X, yy, col, name, kind); yy += 15
    yy = y
    for col, name, kind in colB: sh.swatch(X + 250, yy, col, name, kind); yy += 15
    y += 15 * 8 + 12
    st = rec['strip']
    sh.text(X, y, 'How the rule continues', 14, GOLD, 'B'); y += 19
    y = sh.para(X, y, cw, 'Banks rise away from a low stage, 0.96 ft for every 3.5 ft, exactly as saved. The stages here are the crossing, the inner court edge and the terraces that already reach the two boundaries. Saved platform outlines return as three gardens and two timber platforms.', 10.2, L_) + 8
    rows = [('Strip', '%s ft\u00b2, %.0f ft long, min. radius %.0f ft' % (format(round(st['areaFt2']), ','), st['centrelineFt'], st['minRadiusFt'])), ('Upper terrace T2 +5.14', '%s ft\u00b2' % format(round(st['areasFt2']['k4']), ',')),
            ('Terrace T1 +3.22', '%s ft\u00b2' % format(round(st['areasFt2']['k2']), ',')), ('Seat banks +4.18 / +2.26', '%s ft\u00b2' % format(round(st['areasFt2']['k3'] + st['areasFt2']['k1']), ',')), ('Court crossing +1.30', '%s ft\u00b2' % format(round(st['areasFt2']['k0']), ',')),
            ('Walk', '%.0f ft, largest riser %.2f ft, %d risers' % (c['walk']['lengthFt'], c['walk']['maxRiserFt'], c['walk']['risers'])), ('Raised geometry in envelope', '%d vertices' % c['vehicleEnvelope']['raisedVerticesInside'])]
    for a, b in rows:
        sh.text(X, y, a, 9.5, L_); sh.text(X + 170, y, b, 9.5, W_); y += 14.5
    w5, h5 = sh.img('05-court-axon', X, y + 8, h=PH - 62 - (y + 8) - 16); sh.text(X + w5 + 12, y + 20, 'Same model, from above the street', 9.5, L_)

    # ---------------- A06 sections
    from shapely.geometry import LineString as LS
    def section(name, x, y, tags, fpi=None):
        m = ill[name]; k = 72 / (fpi or m['sheetFtPerInch']); a, b = np.array(m['a']), np.array(m['b']); Lg = np.linalg.norm(b - a); y0, y1 = m['y']
        w, h = Lg * k, (y1 - y0) * k
        sh.c.drawImage(str(ILL / (name + '.png')), x, PH - y - h, width=w, height=h)
        Y = lambda v: y + (y1 - v) * k; u = (b - a) / Lg
        Sx = lambda px, pz: x + ((px - a[0]) * u[0] + (pz - a[1]) * u[1]) * k
        sh.area(x, Y(D.SITE), w, Y(y0) - Y(D.SITE), '#17181a'); sh.text(x + 6, Y(D.SITE) + 11, 'inherited site slab +0.65', 7, '#6d7278')
        for lv, t in tags:
            sh.path([(x, Y(lv)), (x + w, Y(lv))], col=DARK, lw=.4, dash=[2, 4]); sh.text(x + w + 6, Y(lv) + 3, t, 8, L_)
        return dict(x=x, y=y, w=w, h=h, Y=Y, Sx=Sx, a=a, b=b, u=u, k=k, m=m)
    sh.head('Sections through the strip and the drive', 'A06   /   SECTIONS', 'Cut solids are white. Geometry beyond the cut is shown in elevation. Both cuts look toward the bay, so south is left as in plan.')
    q = section('09-section-longitudinal', 44, 148, [(D.T4, 'T4 +9.94 existing crown'), (T2, 'T2 +5.14'), (T1, 'T1 +3.22'), (G, 'COURT +1.30')])
    ln = AN.intersection(LS([q['a'], q['b']]))
    if not ln.is_empty:
        sx = q['Sx'](ln.centroid.x, ln.centroid.y); sh.path([(sx, q['Y'](14)), (sx, q['Y'](D.SITE))], col=GOLD, lw=1.6); sh.label(sx - 46, q['Y'](16), 'NORTH ATTACHMENT', sz=7.5)
    sh.label(q['x'] + 150, q['Y'](30), 'SOUTHERN STEPPED AMPHITHEATER BEYOND, BOUNDARY RUNS ALONGSIDE THE CUT', col=L_, sz=7, f='A')
    t0 = (D.DRIVE_Z - 13 - q['a'][1]) / q['u'][1]; t1 = (D.DRIVE_Z + 13 - q['a'][1]) / q['u'][1]; k = q['k']
    sh.path([(q['x'] + t0 * k, q['Y'](G)), (q['x'] + t0 * k, q['Y'](G + 13.5)), (q['x'] + t1 * k, q['Y'](G + 13.5)), (q['x'] + t1 * k, q['Y'](G))], col=GOLD, lw=.9, dash=[4, 3]); sh.label(q['x'] + (t0 + t1) / 2 * k, q['Y'](G + 16), 'DRIVE ENVELOPE', sz=7)
    sh.text(44, q['y'] + q['h'] + 15, 'A   Longitudinal section along the strip to the northern attachment   /   1 in = 16 ft', 10, W_, 'B'); sh.scalebar(44 + 640, q['y'] + q['h'] + 7, 16, 60, 10)
    q = section('10-section-drive', 44, 372, [(T2, 'T2 +5.14'), (T1, 'T1 +3.22'), (G, 'COURT +1.30')])
    xa, xb = q['Sx'](1150, D.DRIVE_Z - 13), q['Sx'](1150, D.DRIVE_Z + 13); Y = q['Y']
    sh.path([(xa, Y(G)), (xa, Y(G + 13.5)), (xb, Y(G + 13.5)), (xb, Y(G))], col=GOLD, lw=1.1, dash=[5, 3]); sh.label((xa + xb) / 2, Y(G + 15.2), '26 ft CLEAR WIDTH   /   13.5 ft CLEAR HEIGHT', sz=8)
    for qq in (q['Sx'](1150, D.DRIVE_Z - 15), q['Sx'](1150, D.DRIVE_Z + 15)): sh.path([(qq, Y(G + 13.5)), (qq, Y(G))], col=GOLD, lw=.4, dash=[1, 3])
    mid = (xa + xb) / 2; kk = q['k']
    sh.path([(mid - 4.25 * kk, Y(G)), (mid - 4.25 * kk, Y(G + 10)), (mid + 4.25 * kk, Y(G + 10)), (mid + 4.25 * kk, Y(G))], col=L_, lw=.6); sh.label(mid, Y(G + 5), 'apparatus outline 8.5 \u00d7 10 ft, illustrative', col=L_, sz=7, f='A')
    sh.text(44, q['y'] + q['h'] + 15, 'B   Cross section through the drive at X 1150, perpendicular to the drive   /   1 in = 8 ft', 10, W_, 'B'); sh.scalebar(44 + 640, q['y'] + q['h'] + 7, 8, 30, 10)
    sh.para(44 + 960, q['y'] + q['h'] + 8, 500, 'Section A is one straight cut that stays inside the strip. It is oblique to the drive, so the drive reads wider than 26 ft there. B is true.', 9.5, L_)

    # ---------------- A07 attachment sections
    sh.head('Level with the existing terraces', 'A07   /   ATTACHMENT SECTIONS', 'Each cut runs square through the longest T1 joint. The gold line is the polygon perimeter: existing building terrace on one side, new strip on the other.')
    for name, x, key, seg in (('10s-section-south-attachment', 44, 'Southern', AS), ('10n-section-north-attachment', 44 + 760, 'Northern', AN)):
        q = section(name, x, 170, [(D.T4, 'T4 +9.94'), (T2, 'T2 +5.14'), (T1, 'T1 +3.22'), (G, '+1.30')])
        sx = q['x'] + 34.0 * q['k']; sh.path([(sx, q['Y'](19)), (sx, q['Y'](D.SITE))], col=GOLD, lw=1.8); sh.label(sx, q['Y'](21), key.upper() + ' ATTACHMENT BOUNDARY', sz=8)
        inside_right = True
        sh.label(sx + 17 * q['k'], q['Y'](24.5), 'EXISTING STEPPED AMPHITHEATER, PRODUCTION 3.1', col=L_, sz=7.5, f='A'); sh.label(sx - 17 * q['k'], q['Y'](24.5), 'NEW STRIP, PRODUCTION 3.2', col=L_, sz=7.5, f='A')
        sh.text(x, q['y'] + q['h'] + 16, '%s   %s attachment   /   1 in = 8 ft' % ('C' if key == 'Southern' else 'D', key), 10, W_, 'B'); sh.scalebar(x + 300, q['y'] + q['h'] + 8, 8, 30, 10)
        f = rec['attachment'][key]; yy = q['y'] + q['h'] + 46
        yy = sh.para(x, yy, 660, '%s: %.1f ft of perimeter. T1 at +3.22 ft continues level across the boundary for %.0f ft here. Flush joints total %.0f ft.' % (key, f['lengthFt'], max(r['flushFt'] for r in f['developed'] if r['developedBank'] == 2), sum(r['flushFt'] for r in f['developed'])), 11, W_) + 6
    y = 170 + q['h'] + 104
    sh.text(44, y, 'Reading the joints', 15, GOLD, 'B'); y += 22
    for t in ['The existing T1 topping and the new T1 terrace share one level, so the joint is a line in the paving and not a step. The new solids stop at the polygon line. They do not enter either building.',
              'Where the building terrace is higher than the strip, its existing edge remains as the riser. Where it is the saved amphitheater floor at 1.40 ft (north notch), the strip steps down to it in 3.5 ft banks.',
              'From each joint the existing garden half risers and crown steps lead up to the crown walk at +9.94 ft. Those belong to Production 3.1 and are unchanged.']:
        y = sh.para(44, y, PW - 88, '\u2022  ' + t, 11.5, L_) + 4

    # ---------------- A07 perspectives
    sh.head('At eye level', 'A08   /   MODEL VIEWS', 'Camera 5.3 ft above the standing surface, 66\u00b0 lens. These are shaded model views for review, not final renderings.')
    names = [('11-view-upper-terrace-north', 'Upper terrace T2, looking north to the crossing'), ('12-view-crossing-north', 'South edge of the flush crossing, looking north'), ('13-view-court-to-terraces', 'Inner court, looking west to seats and gardens'),
             ('14-view-north-limb-south', 'North limb T2, looking south across the drive'), ('15-view-from-southern-terrace', 'Existing southern T2 landing, looking along the strip'), ('16-view-drive-from-street', 'Drive apron from the street, toward the bay')]
    iw = (PW - 88 - 2 * 14) / 3
    for i, (n, t) in enumerate(names):
        x = 44 + (i % 3) * (iw + 14); y = 138 + (i // 3) * 292
        w, h = sh.img(n, x, y, w=iw); sh.text(x, y + h + 14, '%02d  %s' % (i + 11, t), 9.5, L_)

    # ---------------- A09 comparisons
    sh.head('From drawing to geometry', 'A09   /   MATCHED COMPARISONS', 'Panels 1, 2, 4 and 5 share one plan window (730 \u00d7 280 ft, north to the right). Panel 3 is the archived drawing of the rejected option, which never existed as geometry.')
    panels = [('08a-compare-saved', '1  Original saved Stepped Amphitheater', 'Saved solids and letters of both clusters, nothing else.'), ('08b-compare-31', '2  Attachment boundaries on Production 3.1', 'Court-facing Stepped Amphitheater perimeter in gold.'),
              ('08d-compare-extension', '4  New three-dimensional extension alone', 'Production 3.2 landscape, drive and court meshes.'), ('08e-compare-combined', '5  Combined site', 'Buildings, context and the new landscape together.')]
    iw = 596
    for i, (n, t, s_) in enumerate(panels):
        x = 44 + (i % 2) * (iw + 14); y = 150 + (i // 2) * 285; w, h = sh.img(n, x, y, w=iw)
        m = ill[n]; k = iw / (m['window'][3] - m['window'][2]); P_ = lambda px, pz: (x + (pz - m['window'][2]) * k, y + (px - m['window'][0]) * k)
        for seg in (AS, AN): sh.path([P_(px, pz) for px, pz in seg.coords], col=GOLD, lw=2.6)
        sh.text(x, y + h + 15, t, 10.5, W_, 'B'); sh.text(x + 300, y + h + 15, s_, 9.5, L_)
    X = 44 + 2 * (iw + 14) + 6; w, h = sh.img('08c-compare-rejected', X, 150, w=PW - X - 44)
    sh.text(X, 150 + h + 15, '3  Rejected drawing-only proposal', 10.5, W_, 'B'); sh.para(X, 150 + h + 30, PW - X - 44, 'Leaf banks from the S3 lobby door and a 104 ft loop. Archive only.', 9.5, L_)
    y = 150 + h + 76; sh.text(X, y, 'What changed', 14, GOLD, 'B'); y += 20
    for t in ['Both ends now start on Stepped Amphitheater perimeter and touch nothing else.', 'Every contour is an offset of a stage at the saved 3.5 ft tread and 0.96 ft rise. No leaf islands.',
              'A straight 26 ft drive with a hammerhead beyond the neck replaces the loop in the court.', 'Sheets A03 to A08 are views of the meshes in Landscape.glb, Landscape.3dm and Miami-site.glb.']:
        y = sh.para(X, y, PW - X - 44, '\u2022  ' + t, 10, L_) + 3

    # ---------------- A09 limits
    sh.head('Observations and open items', 'A10   /   REVIEW', 'Stage A covers the inter-cluster landscape only. Everything in Section 8 of the brief remains outstanding.')
    colw = (PW - 88 - 2 * 30) / 3
    blocks = [('Observations', [
        'The typology reaches the court at two short boundaries only: %.1f ft south and %.1f ft north. Both sit at T1 and T2. The crown walks end 27 to 28 ft inside.' % (AS.length, AN.length),
        'So the strip is the lower half of one cascade: existing crown, T3, then T2 and T1 outside, down to a shared court at +1.30 and up again.',
        'All levels fall on one 0.96 ft lattice from the court: 1.30, 2.26, 3.22, 4.18, 5.14, and inside the buildings 6.10 and 9.94.',
        'The upper terrace is the walk for the whole length. It is 14 to 25 ft wide with a planted seat wall toward the street.',
        'Flush joints total %.0f ft south and %.0f ft north. The walk never meets a riser above %.2f ft.' % (c['flush']['southFt'], c['flush']['northFt'], c['walk']['maxRiserFt']),
        'Plans on these sheets and on Production 3.1 are mirror images of the 3D views (Z right, X down). True north should be confirmed before final boards.']),
        ('Vehicle access, schematic', [
            '26 ft clear width, 2 ft shy zone and 13.5 ft clear height are kept free of every raised element in the model.',
            'Reference only: the Florida Fire Prevention Code (NFPA 1, chapter 18) asks for 20 ft unobstructed width, 13 ft 6 in clearance and a turnaround on dead ends over 150 ft. This dead end is %.0f ft.' % v['lengthFt'],
            'The 26 ft width and the 120 ft hammerhead with 20 ft legs and 28 ft radii follow the model code figure for aerial access (IFC Appendix D). Miami-Dade guidance lists a 50 ft outside-radius cul-de-sac; a hammerhead needs the fire official\u2019s acceptance.',
            'Not verified: City of Miami Fire-Rescue review, apparatus turning at the street, pavement loading over the court, drainage, hydrants.',
            'The 12 \u00d7 50 ft service bay is off the clear width. Two flush crossings have bollards outside the envelope.']),
        ('Still unverified or open', [
            'Site grades. The context street sits 2 to 3 ft above the inherited site slab at 0.65 ft. The 8% apron and the raised sidewalk are placeholders until grades are surveyed.',
            'Accessibility. Ramp lanes are drawn at 1:12.5 with 6 ft landings but without handrails, edge protection or cross-slope checks.',
            'Guards. The upper terrace stands 3.84 ft above the street forecourt. The planter and hedge are not a code guard.',
            'Structure and soil for planters, trees and retaining edges; planting species; lighting.',
            'The court deck, rain garden and canopy of Production 3.1 are left out of the 3.2 site model. Production 3.1 files are unchanged.',
            'Stage B and C items: ground-floor organization, egress, cores, glazing, roofs, illustration defects, studies, boards.'])]
    for i, (t, items) in enumerate(blocks):
        x = 44 + i * (colw + 30); y = 150; sh.text(x, y, t, 16, GOLD, 'B'); y += 24
        for it in items: y = sh.para(x, y, colw, it, 12.6, L_) + 9
    y = PH - 190; sh.bar(44, y - 16, PW - 88); sh.text(44, y, 'Files, all under public/architectural-articulation/production-3.2/v1', 14, GOLD, 'B'); y += 22
    files = [('Landscape.glb', 'New landscape, drive and court. %d objects on %d layers, %s triangles. World feet, GLB root in metres.' % (c['solids']['objects'], len(rec['layers']), format(c['solids']['triangles'], ','))),
             ('Landscape.3dm', 'Same objects for Rhino in feet, Z up, on layers 70 to 83. Opens over Northern.3dm and Southern.3dm at the same coordinates.'),
             ('Miami-site.glb', 'Production 3.1 combined site with the earlier court deck left out and this landscape added.'),
             ('Landscape.json  /  Illustrations.json', 'Source parameters, boundaries, levels, areas, checks and the camera of every illustration.'),
             ('illustrations/*.png  /  Stage-A.pdf', 'Individual model views without text, and these ten sheets with vector text.')]
    for a, b in files:
        sh.text(44, y, a, 10.5, W_, 'B'); sh.text(330, y, b, 10.5, L_); y += 16
    sh.text(44, PH - 56, 'Text set in ' + FONT + '. Final boards follow the InDesign standards in Stage C.', 8.5, DARK)
    sh.c.save(); print('sheets', sh.n)

if __name__ == '__main__':
    build()
