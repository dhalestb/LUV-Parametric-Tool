"""Assemble the print PDF without flattening. Run after press.py."""
from press import *
import numpy as np
from collections import Counter
rows=[rd('Log/%02d.json'%i) for i in range(1,58)]
name='Hales_Daniel_Design_7_Final_Presentation'
def assemble():
 out=f.open();screen=f.open()
 toc=[]
 for row in rows:
  no=row['number'];n='%02d'%no
  assert order[no-1]==row['oldNumber']
  toc.append([1,n+'   '+row['title'],no])
  with f.open(row['masterPDF']) as a:out.insert_pdf(a)
  pg=screen.new_page(width=W,height=H)
  with Image.open(row['master']) as im:
   assert im.info.get('icc_profile') and abs(im.info['dpi'][0]-300)<.01 and im.size==(7407,2160)
   sm=im.resize((3704,1080),Image.Resampling.LANCZOS)
   buf=io.BytesIO();sm.save(buf,format='JPEG',quality=91,subsampling=0,optimize=True)
   pg.insert_image(pg.rect,stream=buf.getvalue())
  if no%10==0:print('assembled',no,flush=True)
 for obj,suffix in [(out,''),(screen,'_Compact')]:
  obj.set_toc(toc);obj.set_metadata(dict(title='Design 7   /   The Interface'+('   /   Compact' if suffix else ''),subject='Miami Innovation Exchange   /   One Herald Plaza'))
  from profile_rgb import tag
  tag(obj)
  obj.save(name+suffix+'.pdf',garbage=3,deflate=True);obj.close()
def verify():
 Path('Rendered').mkdir(exist_ok=True)
 report=[]
 with f.open(name+'.pdf') as pdf,f.open(name+'_Compact.pdf') as compact:
  assert len(pdf)==len(compact)==len(pdf.get_toc())==len(rows)
  for i,pg in enumerate(pdf):
   n='%02d'%(i+1)
   assert abs(pg.rect.width-W)<.001 and abs(pg.rect.height-H)<.001
   assert abs(compact[i].rect.width-W)<.001 and abs(compact[i].rect.height-H)<.001
   m=f.Matrix(1240/W,1240/W)
   def picture(q):
    r=q.get_pixmap(matrix=m,alpha=False)
    return Image.frombytes('RGB',(r.width,r.height),r.samples)
   img=picture(pg)
   with f.open('PDF/'+n+'.pdf') as small:assert picture(small[0]).tobytes()==img.tobytes(),n
   c=picture(compact[i])
   diff=np.abs(np.asarray(img,dtype=np.int16)-np.asarray(c)).mean()
   img.save('Rendered/'+n+'.png')
   fonts=list(dict.fromkeys(x[3] for x in pg.get_fonts() if x[1]=='n/a' and x[2]!='Type3'))
   report.append({'board':i+1,'identicalToSingle':True,'compactMAE':round(diff,2),'nonEmbedded':fonts})
   if i%10==9:print('rendered',i+1,flush=True)
 wr('verification.json',report)
 print('PDF and reference check',len(report),'compact max MAE',max(v['compactMAE'] for v in report),'font exceptions',[(v['board'],v['nonEmbedded'][:2]) for v in report if v['nonEmbedded']])
if __name__=='__main__':
 if 'only-verify' not in sys.argv:assemble()
 verify()
