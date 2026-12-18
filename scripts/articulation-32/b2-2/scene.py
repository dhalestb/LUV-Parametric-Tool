"""Export a registered, clipped working scene. Render and design exports use these same triangles."""
from studio import *
import b2draw as D
from collections import defaultdict
import struct, math
def color(c):return '#'+''.join('%02x'%round(x*255) for x in c)
def figures():
    # Additional facial planes, shoes, cuffs and hair silhouettes for architectural scale figures.
    for i,f in enumerate(pilot.day(pilot.saved_seats())):
        seed=f['seed'];h=f['H'];ang=f['facing']
        u=np.array([math.cos(ang),0,math.sin(ang)]); y=np.array([0,1,0]);l=np.cross(u,y)
        parts=pilot.person(f['x'],f['z'],f['floor'],ang,f['pose'],h,seed,f.get('seat'),f.get('arm'),f.get('lean',0))
        face=parts[10][0];ctr=(face[0]+face[-1])*.5
        skin=parts[10][2];hair=parts[11][2];ax=[u,y,l]
        def ell(v,r,c): parts.append((*pilot.ellipsoid(ctr+v,r,12,9,ax),c))
        ell(u*.306-y*.047,(.069,.082,.055),skin)
        for s in [-1,1]:
            ell(l*.335*s-y*.033,(.059,.099,.046),skin)
            ell(l*.126*s+u*.294,(.02,.018,.037),hair)
            ell(l*.13*s+u*.288+y*.058,(.025,.013,.062),hair)
        if seed in [1,4,10,16]:ell(-u*.35-y*.09,(.155,.19,.155),hair)
        if seed in [2,6,8,12,14]:ell(-u*.235-y*.17,(.145,.342,.32),hair)
        for j in (3,7):
            v,t,c=parts[j];v[:,1]+=max(0,f['floor']+.031-v[:,1].min())
            v+=((v-v.mean(0))@u)[:,None]*u*.55
        for p,t,c in parts:yield ('Person %02d'%seed,color(c)),p,t
def objects():
    p,t,k,m,_=mo.northern()
    # Clip the surrounding building to the local working model, never the N072 field.
    for axis,val,sign in [(0,1180,1),(2,-2088,1),(2,-1888,-1)]:
        p,t,idx=mo._clip_full(p,t,sign*(p[:,axis]-val));k=k[idx]
    for i in np.unique(k):
        meta=m[i];mat=meta['material'];group=meta['space'] or 'Northern'
        v,idx=np.unique(t[k==i],return_inverse=True)
        yield (group+' / '+mat,D.INTERIOR.get(mat,'#EDEAE4')),p[v],idx.reshape(-1,3)
    p,t,k,m,_=context()
    for i,n in enumerate(['Promenade','Seawall','Bay']):
        v,idx=np.unique(t[k==i],return_inverse=True)
        if i==0:
            # Split material assignment only. No overlapping paving shell.
            q=p[v][idx.reshape(-1,3)];top=q[:,:,1].min(1)>0
            for mask,name,hex_ in [(top,n,'#ccbfa9'),(~top,'Retained ground','#736658')]:
                yield (name,hex_),p[v],idx.reshape(-1,3)[mask]
        else:yield (n,['','#b8b4aa','#348da1'][i]),p[v],idx.reshape(-1,3)
    yield from figures()

def pack():
    groups=defaultdict(list)
    for key,p,t in objects():
        groups[key].append((p,t))
    entries=[];buf=bytearray()
    doc=dict(asset=dict(version='2.0',generator='N072 Waterfront / B2.2'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],bufferViews=[],accessors=[],materials=[])
    def add(v,typ):
        a=len(doc['accessors']);q=v.astype('<f4' if typ=='VEC3' else '<u4')
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=q.nbytes))
        d=dict(bufferView=a,componentType=5126 if typ=='VEC3' else 5125,count=len(q),type=typ)
        if typ=='VEC3':d.update(min=q.min(0).tolist(),max=q.max(0).tolist())
        doc['accessors'].append(d);buf.extend(q.tobytes());return a
    for (n,h),items in groups.items():
        p=[];t=[];off=0
        for v,a in items:p.append(v);t.append(a+off);off+=len(v)
        v=np.vstack(p);a=np.vstack(t);q=v[a]
        a=a[np.linalg.norm(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]),axis=1)>1e-8]
        if not len(a):continue
        i=len(doc['nodes']);mat=n.split(' / ')[-1]
        rgba=[float(c)**2.2 for c in mo.rgb(h)]+[.15 if mat=='glass' else .37 if mat=='ice' else 1]
        doc['materials'].append(dict(name=mat,doubleSided=True,alphaMode='BLEND' if rgba[3]<1 else 'OPAQUE',pbrMetallicRoughness=dict(baseColorFactor=rgba,metallicFactor=0,roughnessFactor=.52)))
        doc['meshes'].append(dict(primitives=[dict(attributes=dict(POSITION=add(v*.3048,'VEC3')),indices=add(a.ravel(),'SCALAR'),material=i)]))
        doc['nodes'].append(dict(name=n,mesh=i,extras=dict(material=mat,color=h)))
        doc['scenes'][0]['nodes'].append(i)
    doc['buffers']=[dict(byteLength=len(buf))]
    js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
    file=OUT/'N072-Waterfront.glb'
    file.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(buf),len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
    print(file,len(buf),len(doc['nodes']))
if __name__=='__main__':pack()
