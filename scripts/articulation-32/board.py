"""Representative Architectural Articulation board: Stepped Amphitheater site rule set.
7407 x 2160 pt, the format of the InDesign SOM board and of the approved app boards. Title and footer follow the
measurements in reference/standards.json. Panel typography follows the approved app board (ArialMT only).
Run after landscape.py and drawings.py:  python -B scripts/articulation-32/board.py"""
import json, re, sys, tempfile, shutil
from pathlib import Path
import numpy as np
import pymupdf as fitz
from shapely.geometry import Polygon, Point, LineString, box
from shapely.ops import unary_union
import design as D, source, fonts
from design import G, T1, T2, LEVEL, RISE, RUN

OUT = source.OUT / 'boards'; ILL = source.OUT / 'illustrations'; OUT.mkdir(parents=True, exist_ok=True)
TMP = Path(tempfile.gettempdir()) / 'interface-stage-a'; TMP.mkdir(exist_ok=True)

def put(tmp, dst):
    """Write in place: the worktree mount allows overwriting but not removing files."""
    shutil.copyfile(tmp, dst); return dst
STD = fonts.STD
W_, L_, ICE, BLUE, MID, CYAN, TEAL, DARK, DEEP, GOLD = '#F7F6F5 #B9BEC6 #9BD5E4 #71BEDA #43A9CF #1293C2 #0E6F92 #095775 #073C52 #D6AD4F'.split()
WHITE, RULE = '#FFFFFF', '#6C6C6B'           # title white and panel rule as on the approved boards
RAMP = [DEEP, DARK, TEAL, CYAN, MID, BLUE, ICE, L_, W_]   # saved floor and banks 1 to 8, palette only
BW, BH = STD['board']['widthPt'], STD['board']['heightPt']
NAME = 'Stepped-Amphitheater-Site-Rule-Set'

def rgb(h): return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))

class Board:
    def __init__(self):
        self.doc = fitz.open(); self.page = self.doc.new_page(width=BW, height=BH)
        self.page.draw_rect(self.page.rect, color=None, fill=(0, 0, 0))
        self.arial, self.chars, _ = fonts.board_arial(); self.neo = fonts.changeling()
        self.sh = self.page.new_shape(); self.lb = self.page.new_shape(); self.tw = {}; self.unkerned = []; self.images = []
    # ---- text
    def _tw(self, col, mode=0):
        if (col, mode) not in self.tw: self.tw[(col, mode)] = fitz.TextWriter(self.page.rect)
        return self.tw[(col, mode)]
    def width(self, s, size): return self.arial.text_length(s, fontsize=size)
    def text(self, x, y, s, size=28, col=W_, align=0):
        s = str(s); missing = [c for c in s if ord(c) not in self.chars]
        if missing: raise ValueError('BoardArial has no glyph for %r in %r' % (missing, s))
        w = self.width(s, size)
        self._tw(col).append((x - (w if align == 2 else w / 2 if align == 1 else 0), y), s, font=self.arial, fontsize=size)
        return w
    def para(self, x, y, w, s, size=28, col=W_, lead=None):
        lead = lead or size * 1.2; line = ''
        for word in s.split():
            t = (line + ' ' + word).strip()
            if self.width(t, size) > w and line: self.text(x, y, line, size, col); y += lead; line = word
            else: line = t
        if line: self.text(x, y, line, size, col); y += lead
        return y
    def neo_run(self, x, y, runs, size, right=None, mode=0):
        """Changeling Neo, tracking 0, pair kerning from the InDesign specimen. runs = [(text, colour)]."""
        kern = STD['title']['kerningThousandths']; known = set(STD['title']['zeroPairsObserved']) | set(kern)
        glyphs = []; prev = None
        for s, col in runs:
            for c in s:
                f = next((f for f in self.neo if f.has_glyph(ord(c))), None)
                if f is None: raise ValueError('Changeling Neo subset has no glyph for %r' % c)
                if prev and size > 50:
                    k = kern.get(prev + c, 0); x -= k / 1000 * size
                    if prev != ' ' and c != ' ' and prev + c not in known and prev + c not in self.unkerned: self.unkerned.append(prev + c)
                glyphs.append((x, c, f, col)); x += f.glyph_advance(ord(c)) * size; prev = c
        shift = (right - x) if right is not None else 0
        for gx, c, f, col in glyphs: self._tw(col, mode).append((gx + shift, y), c, font=f, fontsize=size)
        return glyphs[0][0] + shift, x + shift
    def label(self, x, y, s, size=23, col=W_, bg='#000000', align=1, pad=5):
        w = self.width(s, size); x0 = x - (w if align == 2 else w / 2 if align == 1 else 0)
        self.lb.draw_rect(fitz.Rect(x0 - pad, y - size * .82 - 2, x0 + w + pad, y + size * .28 + 2)); self.lb.finish(color=None, fill=rgb(bg))
        self.text(x0, y, s, size, col)
    # ---- vector
    def line(self, pts, col=W_, w=1.0, dash=None, close=False, fill=None, shape=None):
        sh = shape or self.sh; pts = [fitz.Point(*p) for p in pts]
        if len(pts) < 2: return
        sh.draw_polyline(pts + ([pts[0]] if close else []))
        sh.finish(color=rgb(col) if col else None, fill=rgb(fill) if fill else None, width=w, dashes=('[%s] 0' % ' '.join(str(v) for v in dash)) if dash else None, closePath=False, lineCap=1, lineJoin=1)
    def rect(self, x, y, w, h, fill, col=None, lw=0):
        self.sh.draw_rect(fitz.Rect(x, y, x + w, y + h)); self.sh.finish(color=rgb(col) if col else None, fill=rgb(fill) if fill else None, width=lw)
    def image(self, name, x, y, w=None, h=None, path=None, crop=None):
        f = path or (ILL / (name + '.png'))
        if crop:   # pixel window of the rendered illustration, no resampling
            from PIL import Image
            Image.MAX_IMAGE_PIXELS = None; t = Path(tempfile.gettempdir()) / 'interface-stage-a' / (name + '-crop.png'); t.parent.mkdir(exist_ok=True)
            Image.open(f).crop(crop).save(t); f = t
        pm = fitz.Pixmap(str(f)); a, b = pm.width, pm.height
        if w is None: w = h * a / b
        if h is None: h = w * b / a
        pm = fitz.Pixmap(fitz.csRGB, fitz.Pixmap(pm, 0) if pm.alpha else pm)
        self.page.insert_image(fitz.Rect(x, y, x + w, y + h), pixmap=pm)   # DeviceRGB, Flate, as in the InDesign export
        self.images.append(dict(file=name + '.png', cropPx=list(crop) if crop else None, px=[a, b], placedIn=[round(w / 72, 3), round(h / 72, 3)], ppi=round(a / (w / 72), 1)))
        return w, h
    def scalebar(self, x, y, k, feet):
        L = feet * k; self.line([(x, y - 9), (x, y), (x + L, y), (x + L, y - 9)], W_, 1.6); self.text(x + L + 18, y + 2, '%d ft' % feet, 25, W_)
    def panel(self, x0, x1, title, label):
        self.text(x0, 375, title, 63, WHITE); self.line([(x0, 418), (x1, 418)], RULE, 1.6); self.text(x0, 469, label, 25, GOLD)
    def table(self, x0, x1, y, head, cols, rows, pitch=43):
        self.text(x0, y, head, 32, GOLD); y += 44
        for (cx, name, al) in cols: self.text(cx, y, name, 25, L_, al)
        self.line([(x0, y + 12), (x1, y + 12)], RULE, 1.6); y += 62
        for r in rows:
            for (cx, _, al), v in zip(cols, r):
                col = W_
                if isinstance(v, tuple): v, col = v
                self.text(cx, y, v, 30 if al == 0 else 29, col, al)
            y += pitch
        return y
    def finish(self):
        self.sh.commit(); self.lb.commit()
        for (col, mode), tw in self.tw.items(): tw.write_text(self.page, color=rgb(col), render_mode=mode)   # mode 1 = outline, default 1 pt line
        for x in self.page.get_contents():   # outline footer: 1 pt line as in the reference (the writer defaults to 5 % of the size)
            raw = self.doc.xref_stream(x)
            if b'\n1 Tr\n' in raw: self.doc.update_stream(x, re.sub(rb'(\n1 Tr\n)[\d.]+ w', rb'\g<1>1 w', raw))
        for im in self.page.get_images(full=True): self.doc.xref_set_key(im[0], 'ColorSpace', '/DeviceRGB')   # untagged RGB, as in the InDesign export

class Plan:
    """World (x, z) to board points: Z to the right (north), X down (bay), as on every project plan."""
    def __init__(self, b, x0, x1, z0, z1, ox, oy, ft_per_in):
        self.b = b; self.x0, self.x1, self.z0, self.z1 = x0, x1, z0, z1; self.k = 72 / ft_per_in; self.ox, self.oy = ox, oy
        self.w, self.h = (z1 - z0) * self.k, (x1 - x0) * self.k; self.win = box(x0, z0, x1, z1)
    def p(self, x, z): return (self.ox + (z - self.z0) * self.k, self.oy + (x - self.x0) * self.k)
    def geom(self, g, col=None, w=.6, fill=None, dash=None, clip=True):
        if g is None or g.is_empty: return
        g = g.intersection(self.win) if clip else g
        for q in getattr(g, 'geoms', [g]):
            if q.is_empty: continue
            if q.geom_type == 'Polygon':
                sh = self.b.sh
                for ring in [q.exterior] + list(q.interiors):
                    pts = [fitz.Point(*self.p(x, z)) for x, z in ring.coords]; sh.draw_polyline(pts)
                sh.finish(color=rgb(col) if col else None, fill=rgb(fill) if fill else None, width=w, even_odd=True, closePath=True, dashes=('[%s] 0' % ' '.join(str(v) for v in dash)) if dash else None, lineJoin=1)
            elif q.geom_type in ('LineString', 'LinearRing'):
                self.b.line([self.p(x, z) for x, z in q.coords], col, w, dash)
    def label(self, x, z, s, **kw):
        a, c = self.p(x, z); self.b.label(a, c, s, **kw)
    def frame(self): self.b.line([self.p(self.x0, self.z0), self.p(self.x0, self.z1), self.p(self.x1, self.z1), self.p(self.x1, self.z0)], RULE, 1.0, close=True)

def letter_footprints(rec):
    out = []
    for L in rec['saved']['letters']:
        P = np.array(L['mesh']['positions']).reshape(-1, 3); T = np.array(L['mesh']['indices']).reshape(-1, 3)
        tris = [Polygon(P[t][:, [0, 2]]) for t in T]; g = unary_union([t.buffer(.01) for t in tris if t.area > 1e-5])
        out.append((L['letter'], g, float(P[:, 1].min()), float(P[:, 1].max())))
    return out

def saved_plan(pl, d, letters=True, tags=False):
    for r in (d['S'], d['N']):
        pl.geom(r['zone'], col=RULE, w=1.0)
        for b_ in r['parts']:
            pl.geom(r['parts'][b_], fill=RAMP[0])
            for i in range(1, 9):
                if (b_, i) in r['banks']: pl.geom(r['banks'][(b_, i)][0], col='#000000', w=.25, fill=RAMP[i])
        pl.geom(r['stage'], col='#000000', w=.4, fill=RULE)
        if letters:
            for name, g, y0, y1 in r['letters']: pl.geom(g, fill=GOLD)
        pl.geom(r['territory'], col=GOLD, w=1.4)
        for s in r['perimeter']: pl.geom(s, col=GOLD, w=6 if s in (d['AS'], d['AN']) else 2.4, dash=None if s in (d['AS'], d['AN']) else [5, 5])

def build():
    d = D.build(); rec = json.load(open(source.OUT / 'Landscape.json')); ill = json.load(open(source.OUT / 'Illustrations.json'))
    for r in (d['S'], d['N']): r['letters'] = letter_footprints(r)
    b = Board(); c = rec['checks']; ps = rec['source']['Southern']; pn = rec['source']['Northern']; AS, AN = d['AS'], d['AN']
    # ---- fixed title and footer (reference/standards.json) ------------------------------------------
    t = STD['title']; f = STD['footer']
    title = b.neo_run(t['x'], t['baselineFromTop'], [('STEPPED AMPHITHEATER', t['keywordColor']), (' - SITE RULE SET', t['restColor'])], t['sizePt'])
    b.neo_run(f['left']['x'], f['left']['baselineFromTop'], [(f['left']['text'], f['color'])], f['sizePt'], mode=f['renderMode'])
    b.neo_run(0, f['right']['baselineFromTop'], [(f['right']['text'], f['color'])], f['sizePt'], right=f['right']['rightEdge'], mode=f['renderMode'])
    # ---- panels ---------------------------------------------------------------------------------------
    P = [(150, 1430), (1570, 3150), (3290, 4640), (4770, 6038), (6108, 7280)]
    for x in (1500, 3220, 4705, 6073): b.line([(x, 268), (x, 2056)], L_, 2.0)

    # 1 SAVED RULE
    x0, x1 = P[0]; b.panel(x0, x1, 'SAVED RULE', 'RULE ID VERTICAL-WALLS  /  STEPPED AMPHITHEATER  /  SOUTHERN TIP')
    pl = Plan(b, 1079, 1115, -2334, -2250, x0, 500, 5); saved_plan(pl, d); pl.frame()
    st = max([g for g in getattr(d['S']['stage'], 'geoms', [d['S']['stage']]) if pl.win.contains(g.centroid)], key=lambda g: g.area); cx, cz = st.centroid.x, st.centroid.y
    pl.label(cx, cz - 2.2, 'LETTER PLATFORM', col=GOLD); pl.label(cx + 6.2, cz - 2.2, 'STAGE = LETTER HULL + 0.8 ft', col=W_)
    lay = d['S']['banks']
    for i in (1, 3, 5):
        g = lay.get(('street', i))
        if g is None: continue
        q = g[0].intersection(pl.win).difference(lay[('street', i + 1)][0] if ('street', i + 1) in lay else Polygon())
        q = max(getattr(q, 'geoms', [q]), key=lambda s: s.area).representative_point()
        pl.label(q.x, q.y, '+%.2f' % (g[1] + d['S']['datum']), col=W_)
    m = AS.interpolate(.62, normalized=True); pl.label(m.x - 3.4, m.y - 9, 'PERIMETER, COURT-FACING %.1f ft' % AS.length, col=GOLD)
    b.scalebar(x0, 500 + pl.h + 34, pl.k, 10); b.text(x0 + 10 * pl.k + 120, 500 + pl.h + 36, 'Saved plan, 1 in = 5 ft. North to the right, bay below.', 26, W_)
    # rule section, true scale 1 in = 4 ft: platform slab, stage edge, first tread, eight banks
    k = 72 / 4; sy = 500 + pl.h + 300; sx = x0 + 20; e = 5.6
    Y = lambda v: sy - v * k
    xx = e + RUN; prof = [(0, .75), (xx, .75)]
    for i in range(1, 9): prof += [(xx, .75 + RISE * i), (xx + RUN, .75 + RISE * i)]; xx += RUN
    pts = [(sx + a_ * k, Y(v)) for a_, v in prof]
    b.line(pts + [(pts[-1][0], Y(0)), (sx, Y(0))], col=None, fill=DARK, close=True); b.line(pts, BLUE, 2.2)
    hs = sorted(round(y1 - y0, 2) for _, _, y0, y1 in d['S']['letters'])
    b.rect(sx + .8 * k, Y(hs[-1]), 4 * k, hs[-1] * k, GOLD); b.text(sx + .8 * k, Y(hs[-1]) - 14, 'L / U / V letter, 8 ft', 23, GOLD)
    b.line([(sx + 4.8 * k, Y(0) + 18), (sx + e * k, Y(0) + 18)], GOLD, 1.6); b.line([(sx + e * k, Y(0) + 18), (sx + (e + RUN) * k, Y(0) + 18)], W_, 1.6)
    b.line([(sx + e * k, Y(.75) - 12), (sx + e * k, Y(0) + 26)], GOLD, 1.0)
    b.text(sx + 4.7 * k, Y(0) + 50, 'hull + 0.8', 23, GOLD, 2); b.text(sx + (e + RUN / 2) * k + 8, Y(0) + 50, '3.5 ft to bank 1', 23, W_)
    b.text(sx, Y(0) + 86, 'platform slab 0.75 ft, top +%.2f.  Letters %.1f to %.1f ft high.' % (ps['worldTopsFeet'][0], hs[0], hs[-1]), 23, W_)
    a2 = e + RUN * 4; b.line([(sx + a2 * k, Y(.75 + RISE * 4) - 14), (sx + (a2 + RUN) * k, Y(.75 + RISE * 4) - 14)], W_, 1.2); b.text(sx + (a2 + RUN / 2) * k, Y(.75 + RISE * 4) - 24, 'tread 3.5 ft', 23, W_, 1)
    xe = sx + xx * k + 18; b.line([(xe, Y(.75 + RISE * 7)), (xe, Y(.75 + RISE * 8))], W_, 1.6)
    b.text(xe + 14, Y(.75 + RISE * 8) - 20, 'bank 8  +%.2f' % ps['worldTopsFeet'][-1], 23, W_); b.text(xe + 14, Y(.75 + RISE * 7) + 4, 'rise 0.96 ft = 0.12 × 8 ft', 23, W_)
    b.text(x0, sy + 130, 'Rule section, 1 in = 4 ft. Banks rise away from the letter platform.', 26, W_)
    y = b.table(x0, x1, sy + 206, 'VERIFIED IN BOTH SAVED CLUSTERS', [(x0, 'PARAMETER', 0), (x1, 'SOUTHERN  /  NORTHERN', 2)],
                [('Source letters, 8 ft nominal', '%d  /  %d' % (ps['sourceLetters'], pn['sourceLetters'])), ('Bank tread, measured (ft)', '%.2f  /  %.2f' % (ps['measuredTreadFeet'], pn['measuredTreadFeet'])),
                 ('Bank rise (ft)', '%.2f  /  %.2f' % (ps['bankRiseFeet'], pn['bankRiseFeet'])), ('Banks above the 0.75 ft platform', '%d  /  %d' % (ps['banks'], pn['banks'])),
                 ('Territory (ft²)', '%s  /  %s' % (format(round(ps['territoryFt2']), ','), format(round(pn['territoryFt2']), ',')))])
    b.para(x0, y + 24, x1 - x0, 'Read from the two approved clusters. Cluster geometry, placements, height caps and descriptor formulas are unchanged.', 28, L_, 33.6)

    # 2 SITE APPLICATION
    x0, x1 = P[1]; b.panel(x0, x1, 'SITE APPLICATION', 'BOTH APPROVED CLUSTERS  /  SAVED BANKS  /  PERIMETER IN GOLD')
    pl = Plan(b, 1040, 1345, -2530, -1765, x0, 500, 40); saved_plan(pl, d, letters=True)
    pl.label(1068, -2290, 'SOUTH ATTACHMENT %.1f ft' % AS.length, col=GOLD); pl.label(1246, -2052, 'NORTH ATTACHMENT %.1f ft' % AN.length, col=GOLD)
    pl.label(1205, -2410, 'SOUTHERN  9071c4ff', col=W_); pl.label(1128, -1900, 'NORTHERN  5012c4a1', col=W_); pl.label(1150, -2150, 'OPEN COURT', col=L_)
    yb = 500 + pl.h + 40; b.scalebar(x0, yb, pl.k, 50)
    for i in range(9):
        b.rect(x0 + 330 + i * 112, yb - 22, 112, 22, RAMP[i]); b.text(x0 + 330 + i * 112 + 56, yb + 30, '+%.2f' % ps['worldTopsFeet'][i], 23, W_, 1)
    b.text(x0 + 330 + 9 * 112 + 24, yb, 'saved levels, ft', 25, W_)
    iw = (x1 - x0 - 20) / 2; ya = yb + 80
    w1, h1 = b.image('01-saved-amphitheater-axon', x0, ya, w=iw, crop=(110, 100, 4220, 1480)); b.image('02-developed-amphitheater-axon', x0 + iw + 20, ya, w=iw, crop=(110, 100, 4220, 1480))
    b.text(x0, ya + h1 + 34, 'Saved solids and letters, isolated', 26, W_); b.text(x0 + iw + 20, ya + h1 + 34, 'Production 3.1 terraces T1 to T4, isolated', 26, W_)
    other = [s for s in d['S']['perimeter'] if s is not AS][0], [s for s in d['N']['perimeter'] if s is not AN][0]
    fl = rec['attachment']
    y = b.table(x0, x1, ya + h1 + 110, 'WHERE THE TYPOLOGY MEETS THE PERIMETER', [(x0, 'SEGMENT', 0), (x0 + 700, 'LENGTH (ft)', 2), (x0 + 1120, 'DEVELOPED LEVELS (ft)', 2), (x1, 'LEVEL JOINT (ft)', 2)],
                [('Southern, court-facing', ('%.1f' % AS.length, GOLD), '3.22  /  5.14', ('%.0f' % sum(r['flushFt'] for r in fl['Southern']['developed']), BLUE)),
                 ('Northern, court-facing', ('%.1f' % AN.length, GOLD), '1.40  /  3.22  /  5.14', ('%.0f' % sum(r['flushFt'] for r in fl['Northern']['developed']), BLUE)),
                 ('Southern tip, away from the court', '%.1f' % other[0].length, 'not used', '-'), ('Northern end, away from the court', '%.1f' % other[1].length, 'not used', '-')])
    b.para(x0, y + 24, x1 - x0, 'The two court-facing segments do not face each other and sit %.0f ft apart. Both arrive at T1 and T2. The crown walks at +9.94 ft stop 27 to 28 ft inside, so the extension continues the lower terraces.' % d['S']['territory'].distance(d['N']['territory']), 28, W_)

    # 3 EXTENSION RULE
    x0, x1 = P[2]; b.panel(x0, x1, 'EXTENSION RULE', 'SAME TREAD AND RISE  /  THREE KINDS OF STAGE')
    m7 = ill['07-court-plan']; wx0, wx1, wz0, wz1 = m7['window']
    pl = Plan(b, wx0, wx1, wz0, wz1, x0, 500, 20)
    for r in (d['S'], d['N']):
        pl.geom(r['zone'], col=RULE, w=1.0)
        for b_ in r['parts']:
            pl.geom(r['parts'][b_], fill=RAMP[0])
            for i in range(1, 9):
                if (b_, i) in r['banks']: pl.geom(r['banks'][(b_, i)][0], col='#000000', w=.2, fill=RAMP[i])
        pl.geom(r['territory'], col=GOLD, w=1.2)
    pl.geom(d['vehicle'], col=L_, w=1.0); pl.geom(d['clear'], col=GOLD, w=1.0, dash=[6, 5])
    for kk, g in d['regions'].items(): pl.geom(g, col='#000000', w=.35, fill=RAMP[kk])
    for l in d['lanes']: pl.geom(l['foot'], col='#000000', w=.35, fill=RAMP[2])
    for g in d['half'].values(): pl.geom(g, col='#000000', w=.3)
    for pk in d['pockets']: pl.geom(pk['ring'], col=GOLD, w=1.6)
    pl.geom(d['plaza'].intersection(d['band']), col=GOLD, w=3.0)
    pl.geom(LineString(d['Rp']).intersection(d['band'].buffer(.5)).difference(d['plaza'].buffer(1)), col=GOLD, w=3.0, dash=[10, 6])
    for rr in d['runsS'] + d['runsN']:
        if rr['k'] < 4: pl.geom(rr['line'], col=GOLD, w=6)
    pl.geom(d['walk'].intersection(d['band']), col=W_, w=1.4, dash=[8, 6]); pl.frame()
    c0 = d['pts'][d['ic']]
    pl.label(c0[0], c0[1], 'COURT +1.30', col=W_); pl.label(c0[0] - 46, c0[1], '1  CROSSING', col=GOLD); pl.label(1164, -2240, '2  INNER COURT EDGE', col=GOLD)
    pl.label(1112, -2296, '3  BUILDING TERRACES', col=GOLD, align=0); pl.label(1236, -2070, '3  BUILDING TERRACES', col=GOLD)
    for kk, g in d['regions'].items():
        for q in getattr(g, 'geoms', [g]):
            if q.area > 420 and kk in (2, 4): rp = q.representative_point(); pl.label(rp.x, rp.y, ('T2 ' if kk == 4 else 'T1 ') + '+%.2f' % LEVEL(kk), col=W_)
    lx = x0 + pl.w + 34; ly = 520
    b.text(lx, ly, 'LEVELS (ft)', 25, L_); ly += 44
    for kk, name in ((4, 'T2  5.14  walk'), (3, 'bank  4.18'), (2, 'T1  3.22'), (1, 'bank  2.26'), (0, 'court  1.30')):
        b.rect(lx, ly - 22, 44, 26, RAMP[kk]); b.text(lx + 58, ly, name, 25, W_); ly += 42
    ly += 26; b.text(lx, ly, 'STAGES', 25, L_); ly += 44
    for dash, wdt, name in ((None, 3.0, '1 crossing'), ([10, 6], 3.0, '2 court edge'), (None, 6, '3 terraces at'), (None, 1.6, 'platform outline')):
        b.line([(lx, ly - 8), (lx + 44, ly - 8)], GOLD, wdt, dash); b.text(lx + 58, ly, name, 25, W_); ly += 42
        if name.startswith('3'): b.text(lx + 58, ly - 8, 'the boundary', 25, W_); ly += 34
    b.line([(lx, ly - 8), (lx + 44, ly - 8)], W_, 1.4, [8, 6]); b.text(lx + 58, ly, 'walk on T2', 25, W_); ly += 42
    b.line([(lx, ly - 8), (lx + 44, ly - 8)], GOLD, 1.0, [6, 5]); b.text(lx + 58, ly, 'clear 26 + 2 ft', 25, W_)
    yb = 500 + pl.h + 40; b.scalebar(x0, yb, pl.k, 50); b.text(x0 + 50 * pl.k + 120, yb + 2, 'Rule plan, 1 in = 20 ft. Same window as the model plan.', 26, W_)
    # extension rule section, 1 in = 4 ft
    k = 72 / 4; sy = yb + 300; sx = x0 + 10; Y = lambda v: sy - (v - D.SITE) * k
    seg = [('court', 7.0, G, 0), ('', RUN, LEVEL(1), 1), ('T1 landing 21 ft', 21.0, T1, 2), ('', RUN, LEVEL(3), 3), ('T2 walk', 18.0, T2, 4)]
    xx = 0
    for name, wdt, lv, kk in seg:
        b.line([(sx + xx * k, Y(lv)), (sx + (xx + wdt) * k, Y(lv)), (sx + (xx + wdt) * k, Y(D.SITE)), (sx + xx * k, Y(D.SITE))], col=None, fill=RAMP[kk], close=True)
        if name: b.text(sx + (xx + wdt / 2) * k, Y(lv) - 14, name + ('  +%.2f' % lv), 23, W_, 1)
        xx += wdt
    ex = [(RUN, D.T3, '+6.10'), (RUN, D.T3 + RISE, ''), (RUN, D.T3 + 2 * RISE, ''), (RUN, D.T3 + 3 * RISE, ''), (9.0, D.T4, 'T4 crown +9.94')]
    pts = [(sx + xx * k, Y(T2))]
    for wdt, lv, name in ex:
        pts += [(sx + xx * k, Y(lv)), (sx + (xx + wdt) * k, Y(lv))]
        if name: b.text(sx + (xx + wdt / 2) * k, Y(lv) - 14, name, 23, L_, 1)
        xx += wdt
    b.line(pts + [(pts[-1][0], Y(D.SITE))], L_, 1.4, [6, 5])
    b.text(sx + (seg[0][1] + RUN + 21 + RUN + 18 + 2) * k, Y(D.SITE) + 34, 'existing, inside the buildings', 23, L_)
    b.line([(sx, Y(D.SITE)), (sx + xx * k, Y(D.SITE))], RULE, 1.6)
    b.text(x0, sy + 86, 'Rule section, 1 in = 4 ft. One 0.96 ft lattice from the court to the crown.', 26, W_)
    sA = ill['09-section-longitudinal']; hA = (sA['y'][1] - sA['y'][0]) * 72 / 16
    wA, _ = b.image('09-section-longitudinal', x0, sy + 130, h=hA); b.text(x0, sy + 130 + hA + 34, 'Model section along the strip, 1 in = 16 ft, looking toward the bay', 26, W_)

    # 4 EXCHANGE COURT
    x0, x1 = P[3]; b.panel(x0, x1, 'EXCHANGE COURT', 'MODEL PLAN 1 IN = 20 FT  /  SECTION 1 IN = 8 FT')
    pl = Plan(b, wx0, wx1, wz0, wz1, x0, 500, 20); b.image('07-court-plan', x0, 500, w=pl.w)
    pl.geom(AS, col=GOLD, w=5); pl.geom(AN, col=GOLD, w=5); pl.geom(d['clear'], col=GOLD, w=1.0, dash=[6, 5])
    for kk, g in d['regions'].items():
        for q in getattr(g, 'geoms', [g]):
            if q.area > 420 and kk in (2, 4): rp = q.representative_point(); pl.label(rp.x, rp.y, ('T2 ' if kk == 4 else 'T1 ') + '+%.2f' % LEVEL(kk), col=W_)
    pl.label(c0[0], c0[1], 'FLUSH CROSSING +1.30', col=GOLD); pl.label(1215, -2126, '26 ft FIRE + SERVICE DRIVE', col=GOLD); pl.label(1160, -2238, 'INNER COURT +1.30', col=W_); pl.label(1090, -2072, 'STREET FORECOURT', col=W_)
    lx = x0 + pl.w + 30; ly = 520; b.text(lx, ly, 'MODEL', 25, L_); ly += 44
    for colr, name in (('#cfc5b0', 'terrace'), ('#e2d8c2', 'seat bank'), ('#9a6238', 'timber'), ('#6f8f3e', 'garden'), ('#a39d92', 'court'), ('#4a4c50', 'drive'), ('#c4b89c', 'crossing')):
        b.rect(lx, ly - 22, 44, 26, colr); b.text(lx + 58, ly, name, 25, W_); ly += 42
    b.line([(lx, ly - 8), (lx + 44, ly - 8)], GOLD, 5); b.text(lx + 58, ly, 'attachment', 25, W_)
    yb = 500 + pl.h + 40; b.scalebar(x0, yb, pl.k, 50); b.text(x0 + 50 * pl.k + 120, yb + 2, 'Model seen from above. Natural material colours.', 26, W_)
    sB = ill['10-section-drive']; kB = 72 / 8; hB = (sB['y'][1] - sB['y'][0]) * kB; yB = yb + 74
    wB, _ = b.image('10-section-drive', x0, yB, h=hB)
    YB = lambda v: yB + (sB['y'][1] - v) * kB; XB = lambda z: x0 + (z - sB['a'][1]) * kB
    xa, xb = XB(D.DRIVE_Z - 13), XB(D.DRIVE_Z + 13)
    b.line([(xa, YB(G)), (xa, YB(G + 13.5)), (xb, YB(G + 13.5)), (xb, YB(G))], GOLD, 1.6, [8, 5]); b.label((xa + xb) / 2, YB(G + 15.6), '26 ft CLEAR  /  13.5 ft HIGH', col=GOLD)
    for lv, name in ((T2, 'T2 +5.14'), (T1, 'T1 +3.22'), (G, 'court +1.30')):
        b.line([(x0, YB(lv)), (x0 + wB, YB(lv))], MID, .8, [3, 6])
    b.text(x0, yB + hB + 36, 'Model section through the drive at X 1150, 1 in = 8 ft', 26, W_)
    b.text(x0, yB + hB + 70, 'Dotted levels from below: court +1.30, T1 +3.22, T2 +5.14', 26, W_)
    b.para(x0, yB + hB + 118, x1 - x0, 'Vehicle geometry is schematic. Fire access, grades, loading, accessibility and guards are not verified.', 26, L_, 33)

    # 5 RESULT
    x0, x1 = P[4]; b.panel(x0, x1, 'RESULT', 'ONE MODEL  /  PRODUCTION 3.2 STAGE A')
    w, h = b.image('05-court-axon', x0, 500, w=x1 - x0); b.text(x0, 500 + h + 34, 'Terraced strip, crossing and court from above the street', 26, W_)
    y2 = 500 + h + 74; w, h2 = b.image('11-view-upper-terrace-north', x0, y2, w=x1 - x0); b.text(x0, y2 + h2 + 34, 'On the upper terrace T2, looking north to the crossing', 26, W_)
    b.table(x0, x1, y2 + h2 + 96, 'CHECKS ON THE MODEL', [(x0, 'CHECK', 0), (x1, 'VALUE', 2)],
            [('Contact with the polygons, all on the typology', ('%.1f ft' % c['contact']['totalFt'], GOLD)), ('Overlap with either polygon', '%.0f ft²' % c['contact']['insidePolygonsFt2']),
             ('Largest riser on the %.0f ft walk' % c['walk']['lengthFt'], '%.2f ft' % c['walk']['maxRiserFt']), ('Raised geometry in the vehicle envelope', 'none' if c['vehicleEnvelope']['raisedVerticesInside'] == 0 else str(c['vehicleEnvelope']['raisedVerticesInside']))])
    b.finish()
    pdf = OUT / (NAME + '.pdf'); b.doc.save(str(TMP / pdf.name), deflate=True, garbage=3); put(TMP / pdf.name, pdf)
    return b, pdf, title

def verify(b, pdf, title):
    """Measure the written board against the recovered standards."""
    d = fitz.open(str(pdf)); p = d[0]; spans = []
    for blk in p.get_text('rawdict')['blocks']:
        if blk['type'] != 0: continue
        for l in blk['lines']:
            for s in l['spans']:
                if s['font'].startswith('Changeling'): spans += [(c['c'], c['origin'][0], c['origin'][1], s['size'], '#%06X' % s['color'], s['bbox'][2], tuple(round(v, 3) for v in l['dir'])) for c in s['chars']]
    tt = [s for s in spans if s[3] > 50]; ft = [s for s in spans if s[3] < 50]
    left = [s for s in ft if s[1] < 3000]; right = [s for s in ft if s[1] > 3000]
    t, f = STD['title'], STD['footer']
    res = dict(file=pdf.name, pageSizePt=[p.rect.width, p.rect.height], pageSizeIn=[round(p.rect.width / 72, 3), p.rect.height / 72], matchesBoardSize=[p.rect.width, p.rect.height] == [BW, BH],
               title=dict(text=''.join(s[0] for s in sorted(tt, key=lambda s: s[1])), font='ChangelingNeo', sizePt=sorted({round(s[3], 2) for s in tt}), x=round(min(s[1] for s in tt), 2), baselineFromTop=sorted({round(s[2], 2) for s in tt}),
                          colours=sorted({s[4] for s in tt}), direction=sorted({s[6] for s in tt}), reference=dict(sizePt=t['sizePt'], x=t['x'], baselineFromTop=t['baselineFromTop'], colours=[t['keywordColor'], t['restColor']], direction=[1.0, 0.0]),
                          kerningAppliedFromSpecimen=[k for k in STD['title']['kerningThousandths'] if k in 'STEPPED AMPHITHEATER - SITE RULE SET'], pairsWithoutSpecimenValue=b.unkerned, endsAtX=round(title[1], 1)),
               footer=dict(left=dict(text=''.join(s[0] for s in sorted(left, key=lambda s: s[1])), x=round(min(s[1] for s in left), 2), baselineFromTop=round(left[0][2], 2), sizePt=round(left[0][3], 2), colour=left[0][4], reference=f['left']),
                           right=dict(text=''.join(s[0] for s in sorted(right, key=lambda s: s[1])), x=round(min(s[1] for s in right), 2), baselineFromTop=round(right[0][2], 2), sizePt=round(right[0][3], 2), colour=right[0][4], reference=f['right'])),
               fonts=[dict(name=x[3], type=x[2], embedded=bool(x[1])) for x in p.get_fonts(full=True)], images=b.images,
               imageEncoding=sorted({(('Flate' if '/FlateDecode' in d.xref_object(im[0]) else 'other') + ' ' + im[5]) for im in p.get_images(full=True)}),
               effectivePpi=dict(min=min(i['ppi'] for i in b.images), max=max(i['ppi'] for i in b.images), referenceInDesign=STD['board']['imagePpi'], referenceAppBoard=STD['appBoard']['imagePpi']))
    dev = lambda a, r: round(abs(a - r), 3)
    tr = [t for t in p.get_texttrace() if 'Changeling' in t['font']]
    res['footer']['rendering'] = sorted({('outline' if t['type'] == 1 else 'fill', t.get('linewidth')) for t in tr if t['size'] < 50}); res['footer']['referenceRendering'] = ['outline', f['strokeWidthPt']]
    res['title']['rendering'] = sorted({('outline' if t['type'] == 1 else 'fill') for t in tr if t['size'] > 50})
    res['deviationsPt'] = dict(titleX=dev(res['title']['x'], t['x']), titleBaseline=dev(res['title']['baselineFromTop'][0], t['baselineFromTop']), footerLeftX=dev(res['footer']['left']['x'], f['left']['x']),
                               footerLeftBaseline=dev(res['footer']['left']['baselineFromTop'], f['left']['baselineFromTop']), footerRightX=dev(res['footer']['right']['x'], f['right']['x']), footerRightBaseline=dev(res['footer']['right']['baselineFromTop'], f['right']['baselineFromTop']))
    cols = set()
    for g in p.get_drawings():
        for key in ('fill', 'color'):
            if g.get(key): cols.add('#%02X%02X%02X' % tuple(int(round(v * 255)) for v in g[key]))
    res['vectorColours'] = sorted(cols)
    json.dump(res, open(OUT / (NAME + '.json'), 'w'), indent=1)
    return res

if __name__ == '__main__':
    b, pdf, title = build(); res = verify(b, pdf, title)
    p = fitz.open(str(pdf))[0]
    for tag, dpi in [('-7407x2160', 72)] + ([('-200ppi', 200)] if 'print' in sys.argv else []):
        p.get_pixmap(dpi=dpi).save(str(TMP / (NAME + tag + '.png'))); put(TMP / (NAME + tag + '.png'), OUT / (NAME + tag + '.png'))
    print(json.dumps({k: res[k] for k in ('pageSizeIn', 'imageEncoding', 'deviationsPt')}), res['footer']['rendering'], res['title']['rendering'])
