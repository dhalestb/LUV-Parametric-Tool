"""Assignment 4 presentation sheets: one page model, three outputs.

A Sheet records every element once (title, footer, text frames, linked illustrations, vector diagrams, rules) and writes
  - a vector PDF at the physical size (PyMuPDF),
  - website WebP at 150 ppi and PNG at 300 ppi rasterised from that PDF,
  - an editable IDML package (idml.py) whose frames, styles, swatches and links repeat the same records.
Formats, title and footer positions, type styles and colours are fixed in standards.json. Compositions are free."""
import json, os, re, sys, tempfile, shutil
from pathlib import Path
import pymupdf as fitz

HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / 'scripts/articulation-32'))
import fonts
STD = json.load(open(HERE / 'standards.json')); KERN = fonts.STD['title']
OUT = ROOT / 'public/architectural-articulation/presentation/v1'
TMP = Path(tempfile.gettempdir()) / 'interface-presentation'; TMP.mkdir(exist_ok=True)
W_, L_, ICE, BLUE, MID, CYAN, TEAL, DARK, DEEP, GOLD = STD['palette']
WHITE, RULE = STD['extraColors']['TitleWhite'], STD['extraColors']['Rule']
RAMP = [DEEP, DARK, TEAL, CYAN, MID, BLUE, ICE, L_, W_]

def rgb(h): return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))
def put(tmp, dst):
    """Write in place (some mounts allow overwriting but not removing files)."""
    dst.parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(tmp, dst); return dst

class Canvas:
    """A PDF page with palette colours, embedded Arial and Changeling Neo, and vector primitives."""
    def __init__(self, w, h, background=None):
        self.w, self.h = w, h; self.doc = fitz.open(); self.page = self.doc.new_page(width=w, height=h)
        if background: self.page.draw_rect(self.page.rect, color=None, fill=rgb(background))
        self.arial, self.chars, _ = fonts.board_arial(); self.sh = self.page.new_shape(); self.lb = self.page.new_shape(); self.tw = {}; self.strokes = {}
    def _tw(self, col, mode=0):
        if (col, mode) not in self.tw: self.tw[(col, mode)] = fitz.TextWriter(self.page.rect)
        return self.tw[(col, mode)]
    def width(self, s, size): return self.arial.text_length(s, fontsize=size)
    def text(self, x, y, s, size=7, col=W_, align=0):
        s = str(s); missing = [c for c in s if ord(c) not in self.chars]
        if missing: raise ValueError('embedded Arial has no glyph for %r in %r' % (missing, s))
        w = self.width(s, size); self._tw(col).append((x - (w if align == 2 else w / 2 if align == 1 else 0), y), s, font=self.arial, fontsize=size); return w
    def label(self, x, y, s, size=7, col=W_, bg='#000000', align=1, pad=1.6):
        w = self.width(s, size); x0 = x - (w if align == 2 else w / 2 if align == 1 else 0)
        self.lb.draw_rect(fitz.Rect(x0 - pad, y - size * .82 - .6, x0 + w + pad, y + size * .28 + .6)); self.lb.finish(color=None, fill=rgb(bg)); self.text(x0, y, s, size, col)
    def line(self, pts, col=W_, w=.5, dash=None, close=False, fill=None):
        pts = [fitz.Point(*p) for p in pts]
        if len(pts) < 2: return
        self.sh.draw_polyline(pts + ([pts[0]] if close else []))
        self.sh.finish(color=rgb(col) if col else None, fill=rgb(fill) if fill else None, width=w, dashes=('[%s] 0' % ' '.join('%g' % v for v in dash)) if dash else None, closePath=False, lineCap=1, lineJoin=1)
    def rect(self, x, y, w, h, fill, col=None, lw=0):
        self.sh.draw_rect(fitz.Rect(x, y, x + w, y + h)); self.sh.finish(color=rgb(col) if col else None, fill=rgb(fill) if fill else None, width=lw)
    def scalebar(self, x, y, k, feet, size=7):
        L = feet * k; self.line([(x, y - 3), (x, y), (x + L, y), (x + L, y - 3)], W_, .6); self.text(x + L + 5, y + .5, '%d ft' % feet, size, W_)
    def finish(self):
        self.sh.commit(); self.lb.commit()
        for (col, mode), tw in self.tw.items(): tw.write_text(self.page, color=rgb(col), render_mode=mode)
        for x in self.page.get_contents():      # outline text: the reference stroke width, not the writer default
            raw = self.doc.xref_stream(x)
            if b'\n1 Tr\n' in raw and self.strokes: self.doc.update_stream(x, re.sub(rb'(\n1 Tr\n)[\d.]+ w', b'\\g<1>%g w' % list(self.strokes.values())[0], raw))
        for im in self.page.get_images(full=True): self.doc.xref_set_key(im[0], 'ColorSpace', '/DeviceRGB')
    def save(self, path):
        t = TMP / Path(path).name; self.doc.save(str(t), deflate=True, garbage=3); return put(t, Path(path))

class Plan:
    """World (x, z) feet to canvas points: Z to the right (north), X down (bay), as on every project plan."""
    def __init__(self, c, x0, x1, z0, z1, ox, oy, ft_per_in, lw=1.0):
        self.b = c; self.x0, self.x1, self.z0, self.z1 = x0, x1, z0, z1; self.k = 72 / ft_per_in; self.ox, self.oy = ox, oy; self.lw = lw
        from shapely.geometry import box
        self.w, self.h = (z1 - z0) * self.k, (x1 - x0) * self.k; self.win = box(x0, z0, x1, z1)
    def p(self, x, z): return (self.ox + (z - self.z0) * self.k, self.oy + (x - self.x0) * self.k)
    def geom(self, g, col=None, w=.6, fill=None, dash=None):
        if g is None or g.is_empty: return
        g = g.intersection(self.win); w = w * self.lw; dash = [v * max(self.lw, .45) for v in dash] if dash else None
        for q in getattr(g, 'geoms', [g]):
            if q.is_empty: continue
            if q.geom_type == 'Polygon':
                sh = self.b.sh
                for ring in [q.exterior] + list(q.interiors): sh.draw_polyline([fitz.Point(*self.p(x, z)) for x, z in ring.coords])
                sh.finish(color=rgb(col) if col else None, fill=rgb(fill) if fill else None, width=w, even_odd=True, closePath=True, dashes=('[%s] 0' % ' '.join('%g' % v for v in dash)) if dash else None, lineJoin=1)
            elif q.geom_type in ('LineString', 'LinearRing'): self.b.line([self.p(x, z) for x, z in q.coords], col, w, dash)
    def label(self, x, z, s, **kw):
        a, c = self.p(x, z); self.b.label(a, c, s, **kw)
    def frame(self): self.b.line([self.p(self.x0, self.z0), self.p(self.x0, self.z1), self.p(self.x1, self.z1), self.p(self.x1, self.z0)], RULE, .4, close=True)

class Sheet(Canvas):
    def __init__(self, fmt, name, folder):
        self.fmt = STD['formats'][fmt]; self.kind = fmt; self.name = name; self.dir = OUT / folder
        super().__init__(self.fmt['widthPt'], self.fmt['heightPt'], '#000000')
        self.neo = fonts.changeling(); self.items = []; self.links = []; self.unkerned = []
        self.strokes = {1: self.fmt['footer']['strokeWidthPt']}
    # ---- fixed title and footer ---------------------------------------------------------------------
    def _neo(self, x, y, runs, size, right=None, mode=0, kern=True):
        table = KERN['kerningThousandths']; known = set(KERN['zeroPairsObserved']) | set(table); glyphs = []; prev = None
        for s, col in runs:
            for c in s:
                f = next((f for f in self.neo if f.has_glyph(ord(c))), None)
                if f is None: raise ValueError('no Changeling Neo glyph for %r in the embedded subsets' % c)
                if prev and kern:
                    x -= table.get(prev + c, 0) / 1000 * size
                    if prev != ' ' and c != ' ' and prev + c not in known and prev + c not in self.unkerned: self.unkerned.append(prev + c)
                glyphs.append((x, c, f, col)); x += f.glyph_advance(ord(c)) * size; prev = c
        shift = (right - x) if right is not None else 0
        for gx, c, f, col in glyphs: self._tw(col, mode).append((gx + shift, y), c, font=f, fontsize=size)
        return glyphs[0][0] + shift, x + shift
    def title(self, keyword, rest):
        t = self.fmt['title']; runs = [(keyword, t['keywordColor']), (rest, t['restColor'])]
        x0, x1 = self._neo(t['x'], t['baselineFromTop'], runs, t['sizePt'])
        self.items.append(dict(t='text', role='title', style='Title', x=t['x'], y=t['baselineFromTop'] - t['sizePt'], w=self.w - t['x'] - self.fmt['marginPt'], h=t['sizePt'] * 1.35, base=t['sizePt'], lines=[runs], align=0, layer='Title and footer'))
        self.titleSpan = (x0, x1)
    def footer(self):
        f = self.fmt['footer']
        self._neo(f['leftX'], f['baselineFromTop'], [(f['left'], f['color'])], f['sizePt'], mode=1, kern=False)
        self._neo(0, f['baselineFromTop'], [(f['right'], f['color'])], f['sizePt'], right=f['rightEdge'], mode=1, kern=False)
        half = (f['rightEdge'] - f['leftX']) / 2 - 10
        for txt, al, x in ((f['left'], 0, f['leftX']), (f['right'], 2, f['rightEdge'] - half)):
            self.items.append(dict(t='text', role='footer', style='Footer', x=x, y=f['baselineFromTop'] - f['sizePt'], w=half, h=f['sizePt'] * 1.6, base=f['sizePt'], lines=[[(txt, f['color'])]], align=al, layer='Title and footer'))
    # ---- editable text ---------------------------------------------------------------------------------
    def put_text(self, x, y, s, style='Body', align=0, col=None, width=None):
        """One line, baseline y. align 0 left at x, 2 right at x, 1 centred on x."""
        st = STD['styles'][style]; col = col or st['color']; w = self.text(x, y, s, st['sizePt'], col, align); fw = width or (w + 6)
        fx = x if align == 0 else x - fw if align == 2 else x - fw / 2
        self.items.append(dict(t='text', style=style, x=fx, y=y - st['sizePt'], w=fw, h=st['leadingPt'] * 1.25, base=st['sizePt'], lines=[[(str(s), col)]], align=align, layer='Text')); return w
    def put_lines(self, x, y, rows, style='Table', align=0, width=120, cols=None):
        """Several lines at the style leading in one text frame (table columns). cols: optional colour per row."""
        st = STD['styles'][style]; lines = []
        for i, s in enumerate(rows):
            col = (cols[i] if cols and cols[i] else st['color']); self.text(x, y + i * st['leadingPt'], s, st['sizePt'], col, align); lines.append([(str(s), col)])
        fx = x if align == 0 else x - width if align == 2 else x - width / 2
        self.items.append(dict(t='text', style=style, x=fx, y=y - st['sizePt'], w=width, h=st['leadingPt'] * (len(rows) + .4), base=st['sizePt'], lines=lines, align=align, layer='Text'))
        return y + len(rows) * st['leadingPt']
    def put_para(self, x, y, w, s, style='Body'):
        st = STD['styles'][style]; size, lead = st['sizePt'], st['leadingPt']; line = ''; y0 = y
        for word in s.split():
            t = (line + ' ' + word).strip()
            if self.width(t, size) > w and line: self.text(x, y, line, size, st['color']); y += lead; line = word
            else: line = t
        if line: self.text(x, y, line, size, st['color']); y += lead
        self.items.append(dict(t='text', style=style, x=x, y=y0 - size, w=w + 2, h=(y - y0) + lead, base=size, lines=[[(s, st['color'])]], align=0, layer='Text')); return y
    def panel(self, x0, x1, heading, label, y=None):
        y = (y if y is not None else self.fmt['content']['top']) + 16
        self.put_text(x0, y, heading, 'Heading'); self.rule(x0, y + 8, x1, y + 8); self.put_text(x0, y + 20, label, 'Label'); return y + 32
    def rule(self, x0, y0, x1, y1, kind='panel'):
        r = STD['rules'][kind]; self.line([(x0, y0), (x1, y1)], r['color'], r['widthPt']); self.items.append(dict(t='line', x0=x0, y0=y0, x1=x1, y1=y1, color=r['color'], weight=r['widthPt'], layer='Text'))
    # ---- linked illustrations ----------------------------------------------------------------------------
    def image(self, path, x, y, w=None, h=None, crop=None):
        """Place a rendered illustration (PNG from the model). crop = pixel window; nothing is resampled or copied."""
        from PIL import Image
        Image.MAX_IMAGE_PIXELS = None; path = Path(path); im = Image.open(path); a, b = im.size; cx0, cy0, cx1, cy1 = crop or (0, 0, a, b)
        if w is None: w = h * (cx1 - cx0) / (cy1 - cy0)
        if h is None: h = w * (cy1 - cy0) / (cx1 - cx0)
        src = path
        if crop: src = TMP / (path.stem + '-crop.png'); im.crop(crop).save(src)
        pm = fitz.Pixmap(str(src)); pm = fitz.Pixmap(fitz.csRGB, fitz.Pixmap(pm, 0) if pm.alpha else pm)
        self.page.insert_image(fitz.Rect(x, y, x + w, y + h), pixmap=pm)
        s = w / (cx1 - cx0); dpi = (im.info.get('dpi') or (72, 72))[0] or 72; u = 72 / dpi   # native points per pixel as InDesign reads the file
        self.items.append(dict(t='link', kind='image', path=path, x=x, y=y, w=w, h=h, nat=(a * u, b * u), scale=s / u, off=(-cx0 * s, -cy0 * s), layer='Illustrations'))
        self.links.append(dict(file=str(path.relative_to(ROOT)).replace(os.sep, '/'), px=[a, b], cropPx=list(crop) if crop else None, placedIn=[round(w / 72, 3), round(h / 72, 3)], ppi=round((cx1 - cx0) / (w / 72), 1)))
        return w, h
    def diagram(self, key, x, y, w, h, draw):
        """Vector diagram drawn by draw(canvas) in its own coordinates, saved as a linked PDF and placed at (x, y)."""
        c = Canvas(w, h); draw(c); c.finish(); path = c.save(self.dir / 'links' / ('%s-%s.pdf' % (self.name, key)))
        src = fitz.open(str(path)); self.page.show_pdf_page(fitz.Rect(x, y, x + w, y + h), src, 0)
        self.items.append(dict(t='link', kind='pdf', path=path, x=x, y=y, w=w, h=h, nat=(w, h), scale=1.0, off=(0, 0), layer='Illustrations'))
        self.links.append(dict(file=str(path.relative_to(ROOT)).replace(os.sep, '/'), vector=True, placedIn=[round(w / 72, 3), round(h / 72, 3)]))
    # ---- outputs --------------------------------------------------------------------------------------------
    def write(self, png=True):
        import idml
        self.finish(); pdf = self.save(self.dir / (self.name + '.pdf')); out = dict(pdf=pdf)
        out.update(export(pdf, self.kind, png=png)); out['idml'] = idml.write(self, self.dir / (self.name + '.idml'))
        out['report'] = verify(self, pdf, out); return out

def export(pdf, fmt, png=True):
    """Website WebP at 150 ppi and print PNG at 300 ppi, rasterised from the vector PDF (never from a preview)."""
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None; pdf = Path(pdf); page = fitz.open(str(pdf))[0]; ex = STD['formats'][fmt]['export']; out = {}
    for kind in ('webp', 'png') if png else ('webp',):
        wpx, hpx, ppi = ex[kind]; pm = page.get_pixmap(dpi=ppi, alpha=False); assert (pm.width, pm.height) == (wpx, hpx), (pm.width, pm.height)
        t = TMP / (pdf.stem + '.' + kind)
        if kind == 'webp': Image.frombytes('RGB', (pm.width, pm.height), pm.samples).save(t, 'WEBP', quality=90, method=4)
        else: pm.set_dpi(ppi, ppi); pm.save(str(t))
        out[kind] = put(t, pdf.with_suffix('.' + kind))
    return out

def packet(pdfs, path):
    """Coordinated multipage PDF from single-sheet PDFs of one format, in the order given."""
    d = fitz.open()
    for p in pdfs: d.insert_pdf(fitz.open(str(p)))
    sizes = {(round(p.rect.width), round(p.rect.height)) for p in d}; assert len(sizes) == 1, sizes
    t = TMP / Path(path).name; d.save(str(t), deflate=True, garbage=3); return put(t, Path(path))

def verify(sheet, pdf, out):
    from PIL import Image
    d = fitz.open(str(pdf)); p = d[0]; f = sheet.fmt; tr = [t for t in p.get_texttrace() if 'Changeling' in t['font']]
    tt = [t for t in tr if t['type'] == 0]; ft = [t for t in tr if t['type'] == 1]
    xs = lambda L: [c[2][0] for t in L for c in t['chars']]; ys = lambda L: sorted({round(c[2][1], 2) for t in L for c in t['chars']})
    res = dict(sheet=sheet.name, format=f['name'], pageSizePt=[p.rect.width, p.rect.height], pageSizeIn=[p.rect.width / 72, p.rect.height / 72], pages=d.page_count,
               title=dict(font=sorted({t['font'] for t in tt}), sizePt=sorted({t['size'] for t in tt}), x=round(min(xs(tt)), 2), baselineFromTop=ys(tt), rendering='fill', standard=f['title'], pairsWithoutSpecimenKerning=sheet.unkerned),
               footer=dict(font=sorted({t['font'] for t in ft}), sizePt=sorted({t['size'] for t in ft}), rendering=sorted({('outline', t.get('linewidth')) for t in ft}), leftX=round(min(xs(ft)), 2), baselineFromTop=ys(ft), standard=f['footer']),
               fonts=sorted({x[3] for x in p.get_fonts(full=True)}), links=sheet.links, exports={})
    res['footer']['rightEdge'] = round(sheet._neo(0, -99, [(f['footer']['right'], '#000000')], f['footer']['sizePt'], right=f['footer']['rightEdge'], kern=False)[1], 2)
    Image.MAX_IMAGE_PIXELS = None
    for k in ('webp', 'png'):
        if k in out: im = Image.open(out[k]); res['exports'][k] = dict(file=out[k].name, px=list(im.size), ppi=f['export'][k][2], bytes=out[k].stat().st_size)
    res['exports']['pdf'] = dict(file=pdf.name, bytes=pdf.stat().st_size); res['exports']['idml'] = dict(file=out['idml'].name, bytes=out['idml'].stat().st_size)
    ras = [l['ppi'] for l in sheet.links if 'ppi' in l]; res['rasterPpi'] = dict(min=min(ras), max=max(ras)) if ras else None
    res['checks'] = dict(pageSize=[p.rect.width, p.rect.height] == [f['widthPt'], f['heightPt']], titleX=abs(res['title']['x'] - f['title']['x']) < .05, titleBaseline=res['title']['baselineFromTop'] == [f['title']['baselineFromTop']],
                         footerBaseline=res['footer']['baselineFromTop'] == [f['footer']['baselineFromTop']], footerOutline=all(k == 'outline' and abs(w - f['footer']['strokeWidthPt']) < 1e-4 for k, w in res['footer']['rendering']),
                         rasterAt300=bool(ras) and min(ras) >= 300, webp=res['exports']['webp']['px'] == f['export']['webp'][:2])
    t = TMP / (sheet.name + '.json'); json.dump(res, open(t, 'w'), indent=1); put(t, sheet.dir / (sheet.name + '.json')); return res
