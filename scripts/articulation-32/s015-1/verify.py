"""Final portable review checks after building, extracting, InDesign, and Preview."""
from assembly import *
from PIL import Image
from shapely.geometry import Polygon,box
from shapely.ops import unary_union
from hashlib import sha256
import pymupdf as f
import zipfile
D=OUT/'evidence'
read=lambda n:json.loads(n.read_bytes())
hashfile=lambda p:sha256(p.read_bytes()).hexdigest()
log=(TMP/'extracted-final/S015/check.txt').read_text(encoding='utf-8-sig')
assert log.count('0 overset')==6 and not any(x in log for x in ['MISSING','LINK ','relinked '])
(D/'Preflight.txt').write_text(log)
for k,v in {**read(TMP/'preserve.json'),**read(OUT.parent/'s015/evidence/Checks.json')['sources']}.items():assert hashfile(Path(k))==v
for k,v in read(D/'Downloads.json').items():assert hashfile(OUT/k)==v
result={'preservation':len(read(TMP/'preserve.json')),'files':len(read(D/'Downloads.json')),'pageTests':[]}
with zipfile.ZipFile(OUT/'S015-Editable.zip') as z:
 assert z.testzip() is None
 assert all(sha256(z.read(n)).hexdigest()==hashfile(TMP/'extracted-final'/n) for n in z.namelist())
for filename in [OUT/'sheets/S015-Boards.pdf',OUT/'S015-Record.pdf',*sorted((TMP/'package').glob('*-indesign.pdf'))]:
 doc=f.open(filename)
 for page in doc:
    spans=[s for b in page.get_text('dict',flags=0)['blocks'] for l in b['lines'] for s in l['spans'] if s['text'].strip()]
    data=dict(name=filename.name,page=page.number+1,size=list(page.rect),images=[],spans=len(spans))
    for im in page.get_image_info():
        bbox=f.Rect(im['bbox']);ppi=round(im['width']*72/bbox.width)
        data['images'].append([im['width'],im['height'],ppi])
    if 'Boards' in filename.name:
        assert page.rect==page.cropbox==page.mediabox==f.Rect(0,0,1584,792)
        assert min(t[2]for t in data['images'])>=300
    for j,s in enumerate(spans):
        a=f.Rect(s['bbox'])
        if not page.rect.contains(a):print('boundary',data['name'],page.number,s['text'][:24])
        for i in spans[:j]:
            h=a&f.Rect(i['bbox'])
            if h.width>1 and h.height>min(i['size'],s['size'])*.32:print('check',data['name'],page.number,s['text'][:25],i['text'][:25])
    result['pageTests'].append(data)
v=read(D/'Study.json')
field=unary_union([Polygon(r) for r in S['field']])
assert field.area==150
for x,z in v['eveningStudy']['q']:assert box(x-.925,z-.925,x+.925,z+.925).disjoint(field)
assert box(1264.05,-2476.5,1267.05,-2467.5).disjoint(field)
assert all('waterproof structural topping' in s[3] for s in v['eveningStudy']['surfaces'])
assert all(not c for c in v['case'])
assert read(D/'Cameras.json')['sha256']==hashfile(OUT/'S015-Southern-Corner.glb')
P,T,K,M,_=mo.source.load_glb(OUT/'S015-Southern-Corner.glb')
def plan(n):
 i=next(j for j,q in enumerate(M) if q['name']==n)
 a=P[T[K==i]]
 return unary_union([Polygon(t[:,::2])for t in a[np.all(abs(a[:,:,1]-1.215)<.0001,axis=1)]])
one,two=plan('S-04 / floor'),plan('S-05 / ash')
result['jointGLB']=one.intersection(two).area
assert result['jointGLB']==0 and read(D/'Finish.json')['openInside']==0
print('joint overlap',result['jointGLB'])
for file in sorted((TMP/'package').glob('*-indesign.pdf')):
 doc=f.open(file);print(file.name,doc[0].rect)
 doc[0].get_pixmap(matrix=f.Matrix(.49,.49)).save(TMP/(file.stem+'.png'))
(D/'Verification.json').write_text(json.dumps(result,indent=1))
print('verified',result['files'])
