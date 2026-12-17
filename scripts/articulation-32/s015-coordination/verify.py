"""Independent file and layout proofs. No changes to the study."""
from pathlib import Path
import hashlib, zipfile, json, sys,re
import pymupdf as f
from PIL import Image, ImageChops
t=Path("tmp/s015-coordination");test=t/'test/S015'
v=Path('public/architectural-articulation/production-3.2/v1')
out=v/'s015-coordination';s=out/'sheets'
def sha(file):return hashlib.sha256(Path(file).read_bytes()).hexdigest()
def read(file):return json.loads(file.read_bytes())
def image(p,ppi=150):
    pm=p.get_pixmap(dpi=ppi)
    return Image.frombytes("RGB",(pm.width,pm.height),pm.samples)
def remove_type(d):
    for x in d[0].get_contents():
        d.update_stream(x,re.sub(rb'\bBT\b.*?\bET\b',b'',d.xref_stream(x),flags=re.S))
protected=read(t/'before.json')
for file,h in protected.items():
    q=Path(file)
    if q.name in ['ReviewNavigation.tsx','Workspace.tsx','SouthernRevision.tsx']:q=t/('original-'+q.name)
    assert sha(q)==h,file
log=(test/'check.txt').read_text('utf-8-sig')
assert log.count('0 overset')==log.count('0 relinked')==6 and log.endswith('PASS')
with zipfile.ZipFile(out/'S015-Editable.zip') as z:
    assert z.testzip() is None and len(z.namelist())==33
    for file in z.namelist():assert z.read(file)==(t/'test'/file).read_bytes()
with zipfile.ZipFile(v/'s015-1/S015-Editable.zip') as z:
    for name in ['main','upper','ground']:
        assert z.read('S015/Links/'+name+'.png')==(test/'Links'/(name+'.png')).read_bytes()
original=[None,v/'s015-section/S015-02-Occupied-Section',v/'s015-1/sheets/S015-03-Handoff']
doc=f.open(s/'S015-Boards.pdf');assert len(doc)==3
results=[]
for idx,file in enumerate(sorted(s.glob('S015-0*.pdf'))):
    if idx:
        for ext in ['.pdf','.webp','.png']:assert sha(file.with_suffix(ext))==sha(original[idx].with_suffix(ext))
    page=f.open(file)[0]
    assert page.rect==page.cropbox==f.Rect(0,0,1584,792)
    png=Image.open(file.with_suffix('.png'));webp=Image.open(file.with_suffix('.webp'))
    assert png.size==(6600,3300) and round(png.info['dpi'][0])==300 and webp.size==(3300,1650)
    assert ImageChops.difference(image(page,300),png).getbbox() is None
    assert ImageChops.difference(image(doc[idx],300),png).getbbox() is None
    assert max(__import__('PIL.ImageStat',fromlist=['Stat']).Stat(ImageChops.difference(image(page),webp.convert('RGB'))).mean)<6
    ppi=[min(q['width']*72/f.Rect(q['bbox']).width,q['height']*72/f.Rect(q['bbox']).height)for q in page.get_image_info()]
    assert min(ppi)>299.8
    last=None
    for kind in ['pdf','idml','indd']:
        if kind!='pdf':
            src=test/f'test0{idx+1}{kind}.pdf'
            d=f.open(src);under=f.open(src.with_name(src.stem+'-underlay.pdf'));pg=d[0]
            shot=image(pg)
            if last is not None:assert ImageChops.difference(last,shot).getbbox() is None
            last=shot
        else:pg=page
        assert pg.rect==page.rect
        spans=[b for group in pg.get_text('dict',flags=0)['blocks']for l in group['lines']for b in l['spans']if b['text'].strip()]
        assert all('Arial' in b['font'] or 'Changeling' in b['font']for b in spans)
        assert any(abs(b['size']-30)<.02 and abs(b['origin'][0]-36)<.1 and abs(b['origin'][1]-52)<.1 for b in spans)
        assert any(abs(b['size']-9)<.02 and abs(b['origin'][1]-772)<.2 for b in spans)
        for i,b in enumerate(spans):
            rect=f.Rect(b['bbox']);assert pg.rect.contains(rect)
            for prev in spans[:i]:
                overlap=rect&f.Rect(prev['bbox'])
                if overlap.width>1 and overlap.height>min(b['size'],prev['size'])*.32:print('review',kind,b['text'],prev['text'])
        lines=[h for p in pg.get_drawings()for h in p['items'] if h[0]=='l']
        for length in [[135,36,45],[180],[69]][idx]:
            assert any(abs(abs(h[1].x-h[2].x)-length)<.025 and abs(h[1].y-h[2].y)<.01 and (h[1].y>300 or idx==2) for h in lines),(file,kind,length)
        if kind!='pdf':
            remove_type(d);remove_type(under)
            assert ImageChops.difference(image(d[0],300),image(under[0],300)).getbbox() is None
    print(file.name,'OK',ppi,flush=True)
    results.append(dict(file=file.name,printPpi=300,webPpi=150,minEffectivePpi=round(min(ppi),1),sha256=sha(file)))
assert len(results)==3
if 'web' in sys.argv:
    urls=read(t/'Downloads.json')
    assert len(urls)==16
    for k,h in urls.items():assert sha(v/k)==h,k
(t/'checks.json').write_text(json.dumps(dict(unchangedOriginals=len(protected)-3,boards=results,indesign=log),indent=2))
