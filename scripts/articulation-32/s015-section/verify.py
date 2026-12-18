"""After package.py and the independent InDesign check, verify only the new sheet."""
from pathlib import Path
from xml.etree import ElementTree as ET
import zipfile, re, json, hashlib
import pymupdf as fitz
from PIL import Image, ImageChops
t=Path("tmp/s015-section")
out=Path("public/architectural-articulation/production-3.2/v1/s015-section")
n="S015-02-Occupied-Section"
test=t/'test/Section'
rd=lambda f:json.loads(f.read_bytes())
def sha(f):
    with f.open('rb') as s:return hashlib.file_digest(s,"sha256").hexdigest()
before=rd(t/'preserve.json')
changed=[k for k,v in before.items() if not Path(k).is_file() or sha(Path(k))!=v]
print("Preserved",len(before)-len(changed),"Changed",changed)
assert not changed
log=(test/'check.txt').read_text(encoding='utf-8-sig')
assert log.count("12 links local, 0 relinked")==2 and log.count("35 live frames, 0 overset")==2 and log.endswith("PASS")
with zipfile.ZipFile(out/'S015-02-Editable.zip') as z:
    assert z.testzip() is None
    for path in z.namelist():assert z.read(path)==(t/'test'/path).read_bytes()
with zipfile.ZipFile(test/(n+'.idml')) as z:
    xml=ET.fromstring(z.read(next(k for k in z.namelist() if k.startswith('Spreads/'))))
    frames=xml.findall('.//TextFrame')
    assert len(frames)==35 and all(f.get('FillColor')==f.get('StrokeColor')=='Swatch/None' and f.get('StrokeWeight')=='0' for f in frames)
    links=[k.get('LinkResourceURI') for k in xml.findall('.//Link')]
    assert set(links)=={'file:Links/'+p.name for p in (test/'Links').iterdir()}
    assert all(style.get('ParagraphShadingOn')=='false' for style in ET.fromstring(z.read("Resources/Styles.xml")).findall('.//ParagraphStyle'))
print('Links, styles and transparency verified.')
def pagecheck(p):
    assert p.rect==fitz.Rect(0,0,1584,792)
    bars=[op for path in p.get_drawings() for op in path['items'] if op[0]=='l' and abs(op[1].y-687)<.1 and abs(op[2].y-687)<.1 and abs(abs(op[1].x-op[2].x)-180)<.01]
    assert len(bars)==1,bars
    copy="".join(p.get_text().split()).replace(chr(173),"-")
    for record in rd(t/'layout.json')['texts']:
        for line in record['lines']:
            for text,color in line:
                assert ''.join(text.split()) in copy,text
def raster(p,dpi=150,alpha=False):
    pm=p.get_pixmap(dpi=dpi,alpha=alpha)
    return Image.frombytes("RGBA" if alpha else "RGB",(pm.width,pm.height),pm.samples)
def erase_type(doc):
    for x in doc[0].get_contents():
        data=doc.xref_stream(x)
        doc.update_stream(x,re.sub(rb'\bBT\b.*?\bET\b',b'',data,flags=re.S))
board=fitz.open(out/(n+'.pdf'));pg=board[0]
pagecheck(pg)
png=Image.open(out/(n+'.png'))
assert png.size==(6600,3300) and round(png.info['dpi'][0])==300
assert ImageChops.difference(raster(pg,300),png).getbbox() is None
print('Print PDF and PNG identical at 300 ppi')
# Strip the type off one copy. Isolate only glyphs on clear film on the other.
# Flag any print difference outside the actual type, including masks.
copy=fitz.open(out/(n+'.pdf'))
for x in copy[0].get_contents():
    data=copy.xref_stream(x)
    if b'BT' not in data:copy.update_stream(x,b'')
    else:assert not re.search(rb'\b(?:re|Do|f|S|B|sh)\b',data)
# Use both opaque mattes to catch fractional black edge coverage that rounds
# down to zero when the type is rasterized against clear film.
white=raster(copy[0],300).convert('L')
copy[0].draw_rect(copy[0].rect,fill=(0,0,0),color=None,overlay=False)
black=raster(copy[0],300).convert('L')
alpha=ImageChops.lighter(ImageChops.invert(white),black)
erase_type(board)
difference=ImageChops.difference(png,raster(board[0],300))
assert difference.getbbox() is not None
offtype=Image.new("RGB",png.size)
offtype.paste(difference,mask=alpha.point(lambda i:0 if i else 255))
from PIL import ImageFilter
# Compositing into the grayscale image may round a glyph-edge channel by
# 1/255. Test both the maximum and the extent of those fringe pixels.
assert max(hi for lo,hi in offtype.getextrema())<=1
fringe=alpha.filter(ImageFilter.MaxFilter(3)).point(lambda i:0 if i else 255)
assert not ImageChops.multiply(offtype.convert('L'),fringe).getbbox()
print('Edge residual',offtype.getextrema())
print('No print changes outside the glyphs')
# Independently exported with live type and the Text layer switched off.
last=None
for ext in ('idml','indd'):
    full=fitz.open(test/(ext+'.pdf'));hidden=fitz.open(test/(ext+'-underlay.pdf'))
    pagecheck(full[0])
    image=raster(full[0])
    if last is not None:assert ImageChops.difference(last,image).getbbox() is None
    last=image
    assert ImageChops.difference(image,raster(hidden[0])).getbbox() is not None
    erase_type(full);erase_type(hidden)
    diff=ImageChops.difference(raster(full[0],300),raster(hidden[0],300))
    print(ext,'underlay difference bounds',diff.getbbox())
    assert diff.getbbox() is None
with fitz.open(out/'S015-02-Comparison.pdf') as comp:assert len(comp)==1
print('All checks passed. Scale bar is 180 points in all three PDFs.')
(t/'preflight.json').write_text(json.dumps(dict(protectedFiles=len(before),inDesign=log,barPt=180,comparisonSheets=1,printDpi=300,printDifferencesBeyondOnePixelGlyphFringe=0,maxFringeChannelRounding=max(hi for lo,hi in offtype.getextrema()),hiddenLayerUnderlayDifferences=0,hashes={p.name:sha(p) for p in out.iterdir() if p.is_file()}),indent=2))
