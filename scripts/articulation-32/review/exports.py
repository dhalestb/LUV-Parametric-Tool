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
import gzip,hashlib,zipfile,re
def convert(filename):
    P,T,k,meta,mats=source.load_glb(out/filename)
    site=filename.startswith('Miami')
    groups={}
    for key in (['Miami-site','Campus'] if site else ['Landscape']):
        z=zipfile.ZipFile(out/(key+'-OBJ.zip'),'w',compression=zipfile.ZIP_DEFLATED,compresslevel=4)
        z.writestr('Miami.mtl',''.join(f'newmtl M{i}\n# {name}\nKd {c[0]} {c[1]} {c[2]}\nd {c[3]}\n\n' for i,(name,c) in enumerate(mats)))
        file=z.open(key+'.obj','w')
        file.write(b'# World feet, Y up, plan X Z. Original GLB base color factors.\nmtllib Miami.mtl\n')
        groups[key]=[z,file,0,0]
    # Flatten each source primitive once. Keep material and element spans.
    for mi,m in enumerate(meta):
        f=T[m['t0']:m['t0']+m['nt']]
        lo=int(f.min());hi=int(f.max())+1
        vertices=(''.join('v %.8f %.8f %.8f\n'%tuple(a) for a in P[lo:hi])).encode()
        for key,g in groups.items():
            if key=='Campus' and m['trail'][0]=='Miami waterfront context':continue
            z,file,off,count=g
            file.write(('o '+str(mi)+'_'+re.sub('[^a-zA-Z0-9_-]','_',m['name'])+'\nusemtl M'+str(m['gmat'])+'\n').encode())
            file.write(vertices)
            file.write((''.join('f %d %d %d\n'%tuple(a) for a in f+(1+off-lo))).encode())
            g[2]+=hi-lo;g[3]+=len(f)
    for key,(z,file,num,count) in groups.items():
        file.close()
        z.writestr('Groups.json',json.dumps([m for m in meta if key!='Campus' or m['trail'][0]!='Miami waterfront context'],separators=(',',':')))
        z.close()
        with zipfile.ZipFile(out/(key+'-OBJ.zip')) as check:
            assert check.testzip() is None
            v=faces=0
            with check.open(key+'.obj') as o:
                for line in o:
                    if line.startswith(b'v '):v+=1
                    if line.startswith(b'f '):
                        idx=list(map(int,line.split()[1:]));assert min(idx)>0 and max(idx)<=v
                        faces+=1
                    if line.startswith(b'usemtl'):assert int(line.split()[1][1:])<len(mats)
            assert num==v and count==faces
            print(key,v,faces,flush=True)
            result[key]=dict(vertices=v,triangles=faces,bytes=(out/(key+'-OBJ.zip')).stat().st_size)
result={}
for f in ['Landscape.glb','Miami-site.glb']:convert(f)
(out/'Exports.json').write_text(json.dumps(result,indent=2))
