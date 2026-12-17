from pathlib import Path
import pymupdf as f, pypdfium2 as pf, numpy as np,re
from PIL import Image
t=Path('tmp/s015-north-proof')
pp=t/'review/S015-Northern-Cluster-Stair-Comparison.pdf'
doc=f.open(pp);pr=pf.PdfDocument(str(pp));ref=f.open(t/'input'/pp.name)
for j in range(6):
 pg=doc[j]
 assert pg.read_contents()==ref[j].read_contents() and not re.search(rb'\[[\d .]+\]\s*d\b',pg.read_contents())
 assert pg.get_text()==ref[j].get_text() and 'NORTHERN CLUSTER' in pg.get_text()
 if j not in [1,2,3,4]:continue
 pm=pg.get_pixmap(dpi=150)
 a=Image.frombytes('RGB',(pm.width,pm.height),pm.samples)
 p=pr[j];b=p.render(scale=150/72).to_pil().convert('RGB')
 c=Image.open(t/f'pop-{j+1}.png').convert('RGB')
 print(j+1,a.size,b.size,c.size)
 def raster(im):return np.array(im.resize((250,156)).convert('L'),float)
 r=raster(a)
 for kind,im in [('pdfium',b),('poppler',c)]:
  v=raster(im);mae=np.mean(np.abs(r-v));corr=np.corrcoef(r.ravel(),v.ravel())[0,1]
  print(kind,round(mae,3),round(corr,4))
  assert mae<3.5 and corr>.95
  for h in range(0,156,12):
   band=(255-r[h:h+12]).sum();check=(255-v[h:h+12]).sum()
   if band>1600:assert .68<check/band<1.35,(h,band,check)
 b.thumbnail((735,470));b.save(t/f'tech{j+1}.png')
print('all six match, pp.2-5 complete')
