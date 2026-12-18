"""Measure the exported B2 PDFs: text sizes and positions, title/footer against the master, a known dimension, clipping, collisions, raster ppi, export sizes."""
import json, sys, itertools
from pathlib import Path
import numpy as np
import pymupdf as fitz
from PIL import Image
import model as Mo
from model import OUT
EXP = OUT / 'sheets'; Image.MAX_IMAGE_PIXELS = None
MASTER = dict(title=dict(size=30.0, x=36.0, base=52.0), footer=dict(size=9.0, base=772.0, left=36.0, right=1548.0, lw=0.3))
NAMES = ['B2-01-N072-Furnished-Plan', 'B2-02-N072-Occupied-Section', 'B2-03-N072-View-to-the-Bay']

def spans(page):
    out = []
    for b in page.get_text('dict')['blocks']:
        if b['type'] != 0: continue
        for l in b['lines']:
            for s in l['spans']:
                if s['text'].strip(): out.append(dict(text=s['text'], font=s['font'], size=round(s['size'], 2), bbox=[round(v, 1) for v in s['bbox']], origin=[round(v, 2) for v in s['origin']], dir=l['dir']))
    return out

def lines(page, col=None):
    segs = []
    for d in page.get_drawings():
        for it in d['items']:
            if it[0] == 'l':
                p, q = it[1], it[2]; segs.append(dict(p=(p.x, p.y), q=(q.x, q.y), L=float(np.hypot(q.x - p.x, q.y - p.y)), color=d.get('color'), width=d.get('width')))
    return segs

res = {}
for n in NAMES:
    d = fitz.open(str(EXP / (n + '.pdf'))); p = d[0]; sp = spans(p)
    title = [s for s in sp if s['size'] > 20]; foot = [t for t in p.get_texttrace() if 'Changeling' in t['font'] and t['size'] < 20]
    body = [s for s in sp if 'Changeling' not in s['font']]
    sizes = sorted({s['size'] for s in body})
    small = [s for s in body if s['size'] < 9 - 1e-6]
    outside = [s['text'] for s in sp if s['bbox'][0] < 0 or s['bbox'][1] < 0 or s['bbox'][2] > p.rect.width or s['bbox'][3] > p.rect.height]
    margin = [s['text'] for s in body if s['bbox'][0] < 35.5 or s['bbox'][2] > 1548.5]
    # collisions between text boxes (labels on black plates may touch lines but must not overlap other text)
    boxes = [(fitz.Rect(s['bbox']), s['text']) for s in body]
    coll = []
    for (a, ta), (b, tb) in itertools.combinations(boxes, 2):
        r = a & b
        if not r.is_empty and r.width > 1.0 and r.height > 2.0 and ta != tb: coll.append([ta, tb, round(r.width, 1), round(r.height, 1)])
    imgs = [dict(bbox=[round(v, 1) for v in i['bbox']], px=[i['width'], i['height']], ppi=round(i['width'] / (i['bbox'][2] - i['bbox'][0]) * 72, 1)) for i in p.get_image_info() if i['bbox'][2] - i['bbox'][0] > 20]
    png = Image.open(EXP / (n + '.png')); webp = Image.open(EXP / (n + '.webp'))
    res[n] = dict(pageIn=[p.rect.width / 72, p.rect.height / 72], title=dict(text=''.join(s['text'] for s in title), size=sorted({s['size'] for s in title}), x=min(s['origin'][0] for s in title), baseline=sorted({s['origin'][1] for s in title}), horizontal=all(s['dir'] == (1.0, 0.0) for s in title)),
                  footer=dict(sizes=sorted({t['size'] for t in foot}), outline=sorted({(t['type'], round(t.get('linewidth') or 0, 3)) for t in foot}), baselines=sorted({round(c[2][1], 2) for t in foot for c in t['chars']}), leftX=round(min(c[2][0] for t in foot for c in t['chars']), 2), text=[''.join(chr(c[0]) for c in t['chars']) for t in foot]),
                  textSizes=sizes, textBelow9=[s['text'] for s in small], spans=len(body), outsidePage=outside, inMargin=margin, collisions=coll, images=imgs,
                  exports=dict(png=list(png.size), pngDpi=[round(v) for v in png.info.get('dpi', (0, 0))], webp=list(webp.size)))
    # known dimensions
    L = lines(p)
    if n.startswith('B2-01'):
        bar = [s for s in L if abs(s['L'] - 180) < .6 and abs(s['p'][1] - s['q'][1]) < .1]
        stair = [s for s in L if abs(s['L'] - 36) < .4 and abs(s['p'][0] - s['q'][0]) < .1]
        res[n]['knownDimension'] = dict(scaleBar20ftPt=[round(s['L'], 2) for s in bar][:2], expected=180.0, stairWidth4ftPt=[round(s['L'], 2) for s in stair][:3], stairExpected=36.0, modelStairWidthFt=json.loads((OUT / 'Checks.json').read_text())['stair']['widthFt'])
    if n.startswith('B2-02'):
        ff = [s for s in L if abs(s['L'] - 9.25 * 9) < .4 and abs(s['p'][0] - s['q'][0]) < .1]
        res[n]['knownDimension'] = dict(floorToFloor925ftPt=[round(s['L'], 2) for s in ff][:2], expected=83.25)
rv = fitz.open(str(EXP / 'B2-N072-Review.pdf')); res['review'] = dict(pages=rv.page_count, sizes=sorted({(round(pg.rect.width), round(pg.rect.height)) for pg in rv}))
(OUT / 'Verification.json').write_text(json.dumps(res, indent=1, default=str))
for n, r in res.items():
    if n == 'review': print('review', r); continue
    print(n, '| title', r['title']['size'], r['title']['x'], r['title']['baseline'], r['title']['horizontal'], '| footer', r['footer']['sizes'], r['footer']['outline'], r['footer']['baselines'], r['footer']['leftX'])
    print('   text sizes', r['textSizes'], 'below 9:', r['textBelow9'][:5], '| outside', r['outsidePage'], '| margin', r['inMargin'][:4])
    print('   collisions', r['collisions'][:6]); print('   images', [(i['px'], i['ppi']) for i in r['images']], '| exports', r['exports'], '|', r.get('knownDimension'))
