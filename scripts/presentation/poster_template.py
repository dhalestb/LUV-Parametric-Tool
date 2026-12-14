"""Reusable 18 x 18 in poster template, filled with existing Stage A illustrations of the exchange court.
For the three final posters (corner, edge and internal cluster studies) copy build(), change the title, the four
illustration paths and the captions; title, footer, margins and type styles come from standards.json and stay fixed.
  python -B scripts/presentation/poster_template.py"""
import json, sys
import sheet as S
from sheet import GOLD
import source

ILL = source.OUT / 'illustrations'

def build(name='Poster-Template-Exchange-Court', keyword='EXCHANGE COURT', rest=' - STEPPED AMPHITHEATER',
          label='POSTER TEMPLATE 18 × 18 IN  /  PRODUCTION 3.2 STAGE A  /  ONE MODEL, AWAITING REVIEW',
          hero=('05-court-axon', 'Terraced strip, flush crossing and inner court from above the street'),
          band=('09-section-longitudinal', 'Section along the terraced strip, 1 in = 20 ft, looking toward the bay', 20),
          pair=(('12-view-crossing-north', 'At the flush crossing, looking north'), ('13-view-court-to-terraces', 'From the inner court to the seating terraces'))):
    ill = json.load(open(source.OUT / 'Illustrations.json'))
    s = S.Sheet('poster', name, 'posters'); s.title(keyword, rest); s.footer()
    m = s.fmt['marginPt']; x0, x1 = m, s.w - m; top = s.fmt['content']['top']
    s.rule(x0, top - 14, x1, top - 14); s.put_text(x0, top - 2, label, 'Label')
    y = top + 10; w, h = s.image(ILL / (hero[0] + '.png'), x0, y, w=x1 - x0); s.put_text(x0, y + h + 11, hero[1], 'Caption'); y += h + 23
    sec = ill[band[0]]; k = 72 / band[2]; hb = (sec['y'][1] - sec['y'][0]) * k
    wb, _ = s.image(ILL / (band[0] + '.png'), x0, y, h=hb); s.put_text(x0, y + hb + 11, band[1], 'Caption')
    def bar(cv): cv.scalebar(0, 8, k, 50)
    s.diagram('scale', x1 - 215, y + hb + 3, 215, 12, bar); y += hb + 23
    wv = (x1 - x0 - 12) / 2
    for i, (n, cap) in enumerate(pair):
        w, h = s.image(ILL / (n + '.png'), x0 + i * (wv + 12), y, w=wv); s.put_text(x0 + i * (wv + 12), y + h + 11, cap, 'Caption')
    y += h + 26
    s.put_para(x0, y, 640, 'Views, section and axonometric are rendered from the same Stage A model. Illustrations are linked, not embedded: replace a link to change a view.', 'Note')
    assert y < s.fmt['content']['bottom'], y
    return s

if __name__ == '__main__':
    out = build().write(png='nopng' not in sys.argv); r = out['report']
    print(json.dumps({k: r[k] for k in ('pageSizeIn', 'checks', 'rasterPpi', 'exports')}), [(l['file'].split('/')[-1], l.get('ppi')) for l in r['links']])
