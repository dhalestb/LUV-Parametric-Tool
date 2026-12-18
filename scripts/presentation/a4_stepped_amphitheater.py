"""Assignment 4 packet sheet, 22 x 11 in: Stepped Amphitheater site rule set (recomposed from the 7407 x 2160 pt board).
Run after scripts/articulation-32/landscape.py and drawings.py:  python -B scripts/presentation/a4_stepped_amphitheater.py"""
import json, sys
from shapely.geometry import LineString, Polygon
import sheet as S
from sheet import W_, L_, GOLD, RULE, RAMP, DARK, BLUE, MID, Plan
import design as D, source, board
from design import G, T1, T2, LEVEL, RISE, RUN

ILL = source.OUT / 'illustrations'

def build():
    d = D.build(); rec = json.load(open(source.OUT / 'Landscape.json')); ill = json.load(open(source.OUT / 'Illustrations.json'))
    for r in (d['S'], d['N']): r['letters'] = board.letter_footprints(r)
    c = rec['checks']; ps, pn = rec['source']['Southern'], rec['source']['Northern']; AS, AN = d['AS'], d['AN']
    s = S.Sheet('packet', 'A4-Stepped-Amphitheater-Site-Rule-Set', 'packet')
    s.title('STEPPED AMPHITHEATER', ' - SITE RULE SET'); s.footer()
    C = [(36, 420), (444, 1000), (1024, 1548)]; top, bot = s.fmt['content']['top'], s.fmt['content']['bottom']
    for x in (432, 1012): s.rule(x, top, x, bot, 'separator')

    # 1 SAVED RULE ------------------------------------------------------------------------------------
    x0, x1 = C[0]; y = s.panel(x0, x1, 'SAVED RULE', 'RULE ID VERTICAL-WALLS  /  BOTH APPROVED CLUSTERS  /  PERIMETER IN GOLD')
    def site(cv):
        pl = Plan(cv, 1040, 1345, -2530, -1765, 0, 0, 150, lw=.3); board.saved_plan(pl, d)
        pl.label(1062, -2290, 'SOUTH ATTACHMENT %.1f ft' % AS.length, col=GOLD, size=6.5); pl.label(1250, -2052, 'NORTH ATTACHMENT %.1f ft' % AN.length, col=GOLD, size=6.5)
        pl.label(1215, -2410, 'SOUTHERN  9071c4ff', size=6.5); pl.label(1120, -1900, 'NORTHERN  5012c4a1', size=6.5); pl.label(1150, -2150, 'OPEN COURT', col=L_, size=6.5)
        yb = pl.h + 14; cv.scalebar(0, yb, pl.k, 100, 6.5)
        for i in range(9):
            cv.rect(96 + i * 30, yb - 7, 30, 7, RAMP[i]); cv.text(96 + i * 30 + 15, yb + 9, '+%.2f' % ps['worldTopsFeet'][i], 6.5, W_, 1)
    s.diagram('saved-banks', x0, y, 384, 172, site)
    s.put_text(x0, y + 186, 'Saved banks and levels (ft), 1 in = 150 ft. North to the right, bay below.', 'Caption')
    y += 200
    def rule(cv):
        k = 72 / 8; e = 5.6; base = 86
        Y = lambda v: base - v * k
        xx = e + RUN; prof = [(0, .75), (xx, .75)]
        for i in range(1, 9): prof += [(xx, .75 + RISE * i), (xx + RUN, .75 + RISE * i)]; xx += RUN
        pts = [(a * k, Y(v)) for a, v in prof]
        cv.line(pts + [(pts[-1][0], Y(0)), (0, Y(0))], col=None, fill=DARK, close=True); cv.line(pts, BLUE, .8)
        hs = sorted(round(y1 - y0, 2) for _, _, y0, y1 in d['S']['letters'])
        cv.rect(.8 * k, Y(hs[-1]), 4 * k, hs[-1] * k, GOLD); cv.text(.8 * k, Y(hs[-1]) - 4, 'L / U / V letter, 8 ft', 6.5, GOLD)
        cv.line([(4.8 * k, Y(0) + 5), (e * k, Y(0) + 5)], GOLD, .6); cv.line([(e * k, Y(0) + 5), ((e + RUN) * k, Y(0) + 5)], W_, .6); cv.line([(e * k, Y(.75) - 4), (e * k, Y(0) + 8)], GOLD, .4)
        cv.text(4.7 * k, Y(0) + 15, 'hull + 0.8', 6.5, GOLD, 2); cv.text((e + RUN / 2) * k + 3, Y(0) + 15, '3.5 ft to bank 1', 6.5, W_)
        a2 = e + RUN * 4; cv.line([(a2 * k, Y(.75 + RISE * 4) - 4), ((a2 + RUN) * k, Y(.75 + RISE * 4) - 4)], W_, .5); cv.text((a2 + RUN / 2) * k, Y(.75 + RISE * 4) - 7, 'tread 3.5 ft', 6.5, W_, 1)
        cv.text(xx * k, Y(.75 + RISE * 8) - 4, 'bank 8  +%.2f' % ps['worldTopsFeet'][-1], 6.5, W_, 2); cv.text((e + RUN) * k + 40, Y(0) + 15, 'platform +%.2f' % ps['worldTopsFeet'][0], 6.5, W_)
    s.diagram('rule-section', x0, y, 384, 104, rule)
    s.put_text(x0, y + 116, 'Rule section, 1 in = 8 ft. Rise 0.96 ft = 0.12 × 8 ft letter. Banks rise away from the letter platform.', 'Caption')
    y += 138
    s.put_text(x0, y, 'VERIFIED IN BOTH SAVED CLUSTERS', 'Gold head'); s.put_text(x0, y + 13, 'PARAMETER', 'Table header'); s.put_text(x1, y + 13, 'SOUTHERN  /  NORTHERN', 'Table header', 2); s.rule(x0, y + 17, x1, y + 17)
    rows = [('Source letters, 8 ft nominal', '%d  /  %d' % (ps['sourceLetters'], pn['sourceLetters'])), ('Bank tread, measured (ft)', '%.2f  /  %.2f' % (ps['measuredTreadFeet'], pn['measuredTreadFeet'])),
            ('Bank rise (ft)', '%.2f  /  %.2f' % (ps['bankRiseFeet'], pn['bankRiseFeet'])), ('Banks above the 0.75 ft platform', '%d  /  %d' % (ps['banks'], pn['banks'])),
            ('Territory (ft²)', '%s  /  %s' % (format(round(ps['territoryFt2']), ','), format(round(pn['territoryFt2']), ',')))]
    s.put_lines(x0, y + 30, [r[0] for r in rows], 'Table', 0, 240); y = s.put_lines(x1, y + 30, [r[1] for r in rows], 'Table', 2, 130)
    y += 12; s.put_text(x0, y, 'CENTRAL FIRE AND SERVICE DRIVE', 'Gold head'); y += 8
    sB = ill['10-section-drive']; kB = 72 / 32; hB = (sB['y'][1] - sB['y'][0]) * kB
    wB, _ = s.image(ILL / '10-section-drive.png', x0, y, h=hB)
    def env(cv):
        YB = lambda v: (sB['y'][1] - v) * kB; XB = lambda z: (z - sB['a'][1]) * kB; xa, xb = XB(D.DRIVE_Z - 13), XB(D.DRIVE_Z + 13)
        cv.line([(xa, YB(G)), (xa, YB(G + 13.5)), (xb, YB(G + 13.5)), (xb, YB(G))], GOLD, .6, [3, 2]); cv.label((xa + xb) / 2, YB(G + 15.2), '26 ft CLEAR  /  13.5 ft HIGH', col=GOLD, size=6.5)
        for lv in (T2, T1, G): cv.line([(0, YB(lv)), (wB, YB(lv))], MID, .3, [1, 2])
    s.diagram('drive-envelope', x0, y, wB, hB, env)
    s.put_text(x0, y + hB + 10, 'Model section through the drive, 1 in = 32 ft. Dotted from below: court +1.30, T1 +3.22, T2 +5.14.', 'Caption')
    s.put_para(x0, y + hB + 21, x1 - x0, 'Vehicle geometry is schematic. Fire access, grades, loading, accessibility and guards are not verified.', 'Note')

    # 2 EXTENSION RULE ---------------------------------------------------------------------------------
    x0, x1 = C[1]; y = s.panel(x0, x1, 'EXTENSION RULE', 'SAME TREAD AND RISE  /  THREE KINDS OF STAGE  /  RULE PLAN 1 IN = 40 FT')
    wx0, wx1, wz0, wz1 = ill['07-court-plan']['window']; c0 = d['pts'][d['ic']]
    def ext(cv):
        pl = Plan(cv, wx0, wx1, wz0, wz1, 0, 0, 40, lw=.5)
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
        pl.label(c0[0], c0[1], 'COURT +1.30'); pl.label(c0[0] - 46, c0[1], '1  CROSSING', col=GOLD); pl.label(1166, -2236, '2  INNER COURT EDGE', col=GOLD)
        pl.label(1114, -2296, '3  BUILDING TERRACES', col=GOLD, align=0); pl.label(1238, -2072, '3  BUILDING TERRACES', col=GOLD); pl.label(1230, -2126, '26 ft DRIVE', col=L_)
        for kk, g in d['regions'].items():
            for q in getattr(g, 'geoms', [g]):
                if q.area > 420 and kk in (2, 4): rp = q.representative_point(); pl.label(rp.x, rp.y, ('T2 ' if kk == 4 else 'T1 ') + '+%.2f' % LEVEL(kk))
        yb = pl.h + 12; cv.scalebar(0, yb, pl.k, 50)
        x = 132
        for kk, name in ((0, 'court 1.30'), (1, 'bank 2.26'), (2, 'T1 3.22'), (3, 'bank 4.18'), (4, 'T2 5.14 walk')):
            cv.rect(x, yb - 7, 12, 8, RAMP[kk]); x += 16; x += cv.text(x, yb, name, 7, W_) + 12
        yb += 13; x = 0
        for dash, wdt, col, name in ((None, 1.5, GOLD, '1 crossing'), ([5, 3], 1.5, GOLD, '2 court edge'), (None, 3, GOLD, '3 terraces at the boundary'), (None, .8, GOLD, 'platform outline'), ([4, 3], .7, W_, 'walk on T2'), ([3, 2.5], .5, GOLD, 'clear 26 + 2 ft')):
            cv.line([(x, yb - 2.5), (x + 16, yb - 2.5)], col, wdt, dash); x += 20; x += cv.text(x, yb, name, 7, W_) + 12
    s.diagram('extension-plan', x0, y, 556, 470, ext)
    y += 482
    def lattice(cv):
        k = 72 / 12; base = 64
        Y = lambda v: base - (v - D.SITE) * k
        xx = 0
        for name, wdt, lv, kk in [('court', 7.0, G, 0), ('', RUN, LEVEL(1), 1), ('T1 landing 21 ft', 21.0, T1, 2), ('', RUN, LEVEL(3), 3), ('T2 walk', 18.0, T2, 4)]:
            cv.line([(xx * k, Y(lv)), ((xx + wdt) * k, Y(lv)), ((xx + wdt) * k, Y(D.SITE)), (xx * k, Y(D.SITE))], col=None, fill=RAMP[kk], close=True)
            if name: cv.text((xx + wdt / 2) * k, Y(lv) - 4, name + '  +%.2f' % lv, 6.5, W_, 1)
            xx += wdt
        pts = [(xx * k, Y(T2))]
        for wdt, lv, name in [(RUN, D.T3, '+6.10'), (RUN, D.T3 + RISE, ''), (RUN, D.T3 + 2 * RISE, ''), (RUN, D.T3 + 3 * RISE, ''), (9.0, D.T4, 'T4 crown +9.94')]:
            pts += [(xx * k, Y(lv)), ((xx + wdt) * k, Y(lv))]
            if name: cv.text((xx + wdt / 2) * k + (0 if wdt > 5 else -2), Y(lv) - 4, name, 6.5, L_, 1)
            xx += wdt
        cv.line(pts + [(pts[-1][0], Y(D.SITE))], L_, .5, [2.5, 2]); cv.line([(0, Y(D.SITE)), (xx * k, Y(D.SITE))], RULE, .5)
        cv.text(xx * k + 8, Y(D.SITE) - 2, 'existing, inside the buildings', 6.5, L_)
    s.diagram('lattice-section', x0, y, 556, 68, lattice)
    s.put_text(x0, y + 80, 'Rule section, 1 in = 12 ft. One 0.96 ft lattice runs from the court to the crown; the extension continues T1 and T2.', 'Caption')

    # 3 RESULT -------------------------------------------------------------------------------------------
    x0, x1 = C[2]; y = s.panel(x0, x1, 'RESULT', 'ONE MODEL  /  PRODUCTION 3.2 STAGE A  /  AWAITING REVIEW')
    w, h = s.image(ILL / '05-court-axon.png', x0, y, w=x1 - x0); s.put_text(x0, y + h + 10, 'Terraced strip, flush crossing and court from above the street', 'Caption')
    y += h + 20; w, h = s.image(ILL / '11-view-upper-terrace-north.png', x0, y, w=x1 - x0); s.put_text(x0, y + h + 10, 'On the upper terrace T2, looking north to the crossing', 'Caption')
    y += h + 26; s.put_text(x0, y, 'CHECKS ON THE MODEL', 'Gold head'); s.rule(x0, y + 4, x1, y + 4)
    rows = [('Contact with the polygons, all on the typology', '%.1f ft' % c['contact']['totalFt'], GOLD), ('Overlap with either polygon', '%.0f ft²' % c['contact']['insidePolygonsFt2'], None),
            ('Largest riser on the %.0f ft walk' % c['walk']['lengthFt'], '%.2f ft' % c['walk']['maxRiserFt'], None), ('Raised geometry in the vehicle envelope', 'none' if c['vehicleEnvelope']['raisedVerticesInside'] == 0 else str(c['vehicleEnvelope']['raisedVerticesInside']), None)]
    s.put_lines(x0, y + 16, [r[0] for r in rows], 'Table', 0, 300); s.put_lines(x1, y + 16, [r[1] for r in rows], 'Table', 2, 120, cols=[r[2] for r in rows])
    return s

if __name__ == '__main__':
    out = build().write(png='nopng' not in sys.argv); r = out['report']
    print(json.dumps({k: r[k] for k in ('pageSizeIn', 'checks', 'rasterPpi', 'exports')}), r['title']['pairsWithoutSpecimenKerning'])
