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
import struct,hashlib,math
# Sections on existing terminal and bank alignments. All dimensions are in feet.
flights={'Southern':[(1103.65,-2316),(1099.6,-2292.5),10.75,1.14,(1080,-2290.5)],
         'Northern':[(1208,-2022),(1178,-2054),7.75,1.32,None]}
parts=[]
def beam(a,b,width,depth,label,mat):
    a,b=np.array(a),np.array(b)
    v=b-a
    u=v/np.linalg.norm(v)
    n=np.cross(u,[0.,1.,0.])
    if np.linalg.norm(n)<1e-6:n=np.array([1.,0,0])
    n/=np.linalg.norm(n)
    h=np.cross(u,n)
    P=[p+i*width*.5*n+j*depth*.5*h for p in (a,b) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    F=[]
    for i,j,k,l in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
        F.extend([(i,j,k),(i,k,l)])
    parts.append((label,mat,np.array(P),np.array(F)))
def xyz(p,y):return [p[0],y,p[1]]
def bank(p,q,y,label):
    base=.65333
    beam(xyz(p,(base+y)/2),xyz(q,(base+y)/2),6,y-base,label,'limestone')
routes={}
for name,(a,b,start,run,c) in flights.items():
    a,b=np.array(a),np.array(b)
    L=np.linalg.norm(b-a);u=(b-a)/L;n=np.array([-u[1],u[0]])
    pts=[0]+[start+i*run for i in range(10)]+[L]
    route=[]
    for i,(s,e) in enumerate(zip(pts,pts[1:])):
        y=9.943-.48*i
        p,q=a+s*u,a+e*u
        bank(p,q,y,f'{name} tread {i}')
        route.extend([xyz(p,y),xyz(q,y)])
    if c:
        bank(b-u*2,b+u*2.6,5.143,name+' foot')
        bank(b-np.array([-1.,0])*1.3,np.array(c),5.143,name+' return')
        route.append(xyz(c,5.143))
    routes[name]=route
    for sign in [-1,1]:
        def rail(s):return a+s*u+n*sign*2.86
        prev=None
        for s in [1,start,*[start+i*run for i in (3,6,9)],pts[-2]+(.12 if c else 4)]:
            y=9.943-.48*min(10,max(0,(s-start)/run+1))
            p=rail(s)
            beam(xyz(p,y-.53),xyz(p,y+3.5),.13,.13,name+' post','steel')
            if prev:
                for h in [.45,1.0,1.5,2.,2.83,3.5]:
                    beam(xyz(prev[0],prev[1]+h),xyz(p,y+h),.12,.12,name+' rail','steel')
            prev=p,y
# Fill the sampled slit between a half tread and the T2 edge.
beam([1169.34,2.658,-2080.05],[1169.76,2.658,-2080.05],.38,4.01,'Northern tread joint','limestone')
(out/'Connections.json').write_text(json.dumps(routes,indent=2))
def add(file,target):
    j,b=glbio.read(d/file)
    data=bytearray(b)
    root=next(o for o in j['nodes'] if o.get('name','').startswith('Exchange landscape') and 'children' in o)
    def acc(v,typ):
        ispos=typ=='VEC3';v=v.astype('<f4' if ispos else '<u4')
        j['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=v.nbytes))
        data.extend(v.tobytes())
        j['accessors'].append(dict(bufferView=len(j['bufferViews'])-1,componentType=5126 if ispos else 5125,count=len(v),type=typ,min=v.min(0).tolist(),max=v.max(0).tolist()))
        return len(j['accessors'])-1
    for nm in flights:
        for mat,color in [('steel',[.18,.2,.21,1]),('limestone',[.76,.69,.54,1])]:
            ps=[];fs=[];elements=[]
            for label,m,p,f in parts:
                if m!=mat or not label.startswith(nm):continue
                elements.append([label,len(fs)*36,36]);fs.append(f+8*len(ps));ps.append(p)
            idx=acc(np.vstack(fs).reshape(-1,1),'SCALAR')
            pos=acc(np.vstack(ps),'VEC3')
            j['materials'].append(dict(name='Crown '+mat,doubleSided=True,pbrMetallicRoughness=dict(baseColorFactor=color,metallicFactor=.12,roughnessFactor=.75)))
            j['meshes'].append(dict(primitives=[dict(attributes={'POSITION':pos},indices=idx,material=len(j['materials'])-1)]))
            root['children'].append(len(j['nodes']))
            j['nodes'].append(dict(name=nm+' / T4 to T2 / '+mat,mesh=len(j['meshes'])-1,extras=dict(space=nm+' crown transition',role='landscape stair',material=mat,elements=elements)))
    j['buffers'][0]['byteLength']=len(data)
    js=json.dumps(j,separators=(',',':')).encode()
    js+=b' '*(-len(js)%4)
    target.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(data),len(js),b'JSON')+js+struct.pack('<I4s',len(data),b'BIN\0')+data)
    assert glbio.read(target)[1][:len(b)]==b
if __name__=='__main__':
    for name in ('Landscape.glb','Miami-site.glb'):add(name,out/name)
    a=read('Review')
    for k in ['combined','shared']:
        obj=a[k] if k=='combined' else a['site'][k]
        f=Path(obj['file']).name
        obj.update(file='../../production-3.2/v1/review/'+f,sha256=hashlib.sha256((out/f).read_bytes()).hexdigest())
    (out/'Review.json').write_text(json.dumps(a,separators=(',',':')))
