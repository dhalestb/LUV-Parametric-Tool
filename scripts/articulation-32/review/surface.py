from pathlib import Path
import sys,json,numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import source,glbio
from raster import node_raster
from PIL import Image,ImageDraw
d=source.OUT
out=d/'review'
out.mkdir(exist_ok=True)
read=lambda n:json.loads((d/(n+'.json')).read_bytes())
r=lambda n:json.loads((source.V31/(n+'.json')).read_bytes())
land=read('Landscape')
for name,x,z in [('Northern',1140,-2070),('Southern',1060,-2330)]:
 P,T,tm,meta,mats=source.load_glb(source.V31/(name+'.glb'))
 Q,F,k,*_=source.load_glb(d/'Landscape.glb')
 T=np.vstack((T,F+len(P)));P=np.vstack((P,Q))
 # highest visible walking plane, exclude overhead tree canopies
 V=P[T];T=T[(V[:,:,1].max(1)<14)&(V[:,:,0].min(1)<x+100)&(V[:,:,2].min(1)<z+100)&(V[:,:,0].max(1)>x)&(V[:,:,2].max(1)>z)]
 zb=np.zeros((800,800));ii=zb.copy()
 node_raster((P[:,[0,2]]-[x,z])*8,P[:,1],T,800,800,zb,ii,False,-100)
 np.save('tmp/'+name,zb)
 im=Image.fromarray(np.uint8(np.clip(zb*13,0,250)));im=im.convert('RGB')
 for y,c in [(9.943,'#ebb250'),(5.143,'#3887cf'),(3.223,'#6ed3ce'),(6.103,'#c397ca')]:
    im.paste(c,mask=Image.fromarray(np.abs(zb-y)<.01))
 draw=ImageDraw.Draw(im)
 for i in range(0,800,80):
    draw.text((i,2),str(x+i//8));draw.text((0,i),str(z+i//8))
    for j in range(0,800,80):draw.point((i,j),'white')
 for g in r(name)['landscape']['terraces']:
    draw.line([((a-x)*8,(b-z)*8) for a,b in g['walk']],'red',3)
 draw.line([((a-x)*8,(b-z)*8) for a,b in land['attachment'][name]['points']],'yellow',3)
 draw.line([((a-x)*8,(b-z)*8) for a,b in land['strip']['walk']],'lime',3)
 im.save('tmp/'+name+'.png')
