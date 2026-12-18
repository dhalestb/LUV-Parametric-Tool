"""Southern Corner review derivative. Feet in project space, GLB in metres."""
from pathlib import Path
import sys,math,json,struct
from collections import defaultdict
import numpy as np
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'b2-1'))
import model as mo, pilot
OUT=mo.source.OUT/'s015'
TMP=mo.source.ROOT/'tmp/s015-review'
S=json.loads((mo.V31/'S015.json').read_bytes())['study']
BASE=mo.INTERIOR|{'green':'#628570','soil':'#867261','leaf':'#52836b','paper':'#fcf9f2','ocean':'#286574','light':'#fff7e2','grass':'#7a9060','plant':'#679064','sand':'#ceb694','sign':'#143e49','cork':'#d59454','ceramic':'#ecebe7'}
def frame(i):
    f=S['fittings'][i];x,z=f['bay']['point'];a=f['bay']['angle']
    cs,sn=np.cos(a),np.sin(a)
    return np.array([x,f['level'],z]),np.array([[cs,0,sn],[0,1,0],[-sn,0,cs]])
def world(i,u,y,v):
    o,r=frame(i)
    return o+np.array([u,y,v])@r
cube=np.array([[x,y,z] for z in (-.5,.5) for y in (-.5,.5) for x in (-.5,.5)])
tri=np.array([[0,2,3],[3,1,0],[4,5,7],[7,6,4],[2,6,7],[2,7,3],[0,1,5],[0,5,4],[0,4,6],[0,6,2],[1,3,7],[1,7,5]])
def kit():
    parts=[]
    for i,f in enumerate(S['fittings']):
        o,r=frame(i)
        def put(tag,mat,v,t):
            parts.append((('S015 + '+f['title']+' / '+tag+' / '+mat,BASE[mat]),o+v@r,t))
        def box(tag,mat,x,y,z,w,h,d):put(tag,mat,cube*[w,h,d]+[x,y,z],tri)
        def tube(tag,mat,a,b,radius):put(tag,mat,*pilot.limb(np.array(a,float),np.array(b,float),radius,radius,n=18))
        def dial(tag,x,y,z,R):
            tube(tag,'steel',(x,y,z),(x,y,z-.04),R)
            tube(tag,'ocean',(x,y,z-.04),(x,y,z-.05),R*.77)
            box(tag,'paper',x,y+R*.36,z-.052,.011,R*.38,.008)
        def sample(x,y,z,n):
            tag='Cased sensor '+str(n)
            box(tag,'graphite',x,y+.02,z,1.15,.04,.66)
            box(tag,'jade',x,y+.05,z,1.09,.02,.6)
            for j in [-1,1]:
                tube(tag,'ceramic',(x+.26*j,y+.06,z),(x+.26*j,y+.19,z),.195)
            box(tag,'ceramic',x,y+.125,z,.52,.13,.39)
            box(tag,'sign',x,y+.195,z,.35,.014,.25)
            for j in range(5):box(tag,'brass',x-.11+j*.05,y+.206,z,.018,.01,.14)
        if i in [0,1]:
            # Freestanding work implements and removable acoustic lining inside the existing shell.
            for j in range(39):
                box('Slatted backing','ash' if j%4 else 'timber',-4.37+.23*j,6.54,3.81,.143,5.01,.115)
            for j in range(12):
                box('Acoustic fins','ash',-4.18+j*.76,8.82,1.79,.078,.64,3.76)
            box('Task rail','graphite',0,5.38,3.32,8.8,.12,1.15)
            box('Shelf light','light',0,5.31,2.84,8.4,.04,.08)
            box('Backboard','sign',0,6.97,3.67,8.25,2.46,.09)
            # Exploded section of the device on the sample rail.
            for j in range(5):
                u=-3.1+j*1.55
                box('Process cards','paper',u,6.94,3.601,1.28,1.96,.038)
                for k in range(3):
                    box('Process cards','ocean',u-.36+k*.33,7.26,3.564,.23,.42+.16*((j+k)%4),.04)
                for k in range(4):box('Process cards','graphite',u-.06,6.63-k*.118,3.574,.83 if k!=3 else .59,.024,.027)
                dial('Keyed storage',u,3.47 if i else 1.95,2.85 if i else 2.425,.07)
            for j in range(14):
                box('Display interface','jade',-2.55+j*.118,3.91+.18*math.sin(j*.8),-.443,.09,.037,.016)
            box('Display interface','light',-1.92,4.35,-.444,1.13,.026,.016)
            for j in range(4):dial('Reader',1.4+j*.305,3.47,-1.3,.101)
            for j in range(12):box('Vents','graphite',1.36+j*.094,3.79,-1.225,.039,.086,.021)
            sample(.12,3.03,-1.18,i)
            box('Document tray','teak',3.48,3.065,-.91,1.18,.07,1.42)
            box('Drawing set','paper',3.48,3.13,-.91,1.1,.06,1.32)
            for j in range(8):box('Schedule','steel',3.48,3.167,-1.43+.1*j,.79,.004,.021)
            for j in range(10):
                box('Material swatches',['jade','ash','cork','fabric','ceramic'][j%5],-3.75+j*.141,5.95+.04*(j%3),3.17,.125,1+j%3*.08,.63)
            if i==1:
                # Lockable transport cart at the side of the handoff. No work in the facade.
                for a in [-.97,.97]:
                    for b in [-.49,.49]:
                        x,z=6.48+a,1.48+b
                        tube('Cart wheels','graphite',(x,.25,z-.068),(x,.25,z+.068),.21)
                        tube('Cart uprights','steel',(x,.42,z),(x,3.15,z),.043)
                for y in [.54,1.77,2.96]:box('Cart shelves','steel',6.48,y,1.48,2.19,.082,1.23)
                for y in [1.055,2.24]:
                    box('Sealed tote','ocean',6.48,y,1.48,1.76,.81,.94)
                    box('Tote catch','brass',6.48,y+.1,1,.38,.15,.044)
                sample(6.48,3,1.48,3)
        if i==2:
            for j in range(18):box('Absorber','fabric',-4+j*.464,4.96,3.73,.424,3.76,.24)
            box('Closed folio','teak',-1.12,2.59,0,1.36,.08,1.05)
            sample(.61,2.55,0,4)
        if i==3:
            sample(1.63,3.1,-.82,5)
            for z in [-.28,.32]:tube('Gauge',( 'steel'),(1,3.22,z),(2.4,3.22,z),.041)
            for x in [1,2.4]:box('Gauge stop','graphite',x,3.32,0,.11,.42,.83)
            box('Batch terminal','ocean',3.39,3.56,.45,1.31,.9,.18)
            box('Terminal base','steel',3.39,3.16,.45,1.46,.12,.69)
            for j in range(7):box('Inspection traces','light',2.99+j*.136,3.55,.35,.032,.38+.19*np.sin(j),.025)
    return parts
def occupants():
    # Day snapshot. Two operators with visitors, two consultations, courier and inspector.
    for seed,(i,u,v,angle,h,seat,arm) in enumerate([
        (0,-1.9,-2.64,90,5.65,2.02,'table'),(0,1.88,-2.65,100,5.34,2.02,'cup'),
        (1,-1.88,-2.68,85,5.76,2.02,'table'),(1,3.35,-2.74,134,5.54,None,'cup'),
        (2,-.75,-1.97,90,5.92,1.63,'table'),(2,.63,1.95,-90,5.4,1.63,'cup'),
        (3,1.78,-2.45,91,5.82,None,'rail'),(1,7.19,-.16,107,5.59,None,'cup')],1):
        x,y,z=world(i,u,.04,v)
        yield dict(seed=seed,x=x,z=z,floor=y,H=h,seat=seat,pose='sit' if seat else 'stand',arm=arm,facing=S['fittings'][i]['bay']['angle']+math.radians(angle))
def color(c):return '#'+''.join('%02x'%round(x*255) for x in c)
def figures():
    # Additional facial planes, shoes, cuffs and hair silhouettes for architectural scale figures.
    for i,f in enumerate(occupants()):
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
        # Tailor the outer garment around shoulder, waist and lap. Keep the seated joint positions.
        cloth=parts[8][2];base=parts[8][0][-2];top=parts[8][0][-1]
        def loft(rings,c):
            n=40
            vv=[];tt=[]
            for j,(center,width,depth) in enumerate(rings):
                for k in range(n):
                    a=2*math.pi*k/n
                    vv.append(center+(l*width*math.cos(a)+u*depth*math.sin(a))*(1+.025*math.sin(9*a+j*.81)))
                    i=j*n+k;b=j*n+(k+1)%n
                    if j:tt.extend([[i-n,b-n,b],[i-n,b,i]])
            parts.append((np.array(vv),np.array(tt),c))
        loft([(base*(1-t)+top*t,ww*h/5.7,dd*h/5.7) for t,ww,dd in [
            (-.14,.65,.45),(-.089,.65,.46),(-.06,.62,.42),(0,.64,.42),(.09,.63,.42),(.14,.65,.41),(.2,.61,.4),(.36,.59,.39),(.52,.65,.405),(.72,.72,.445),(.9,.753,.46),(1,.754,.44),(1.06,.64,.415),(1.14,.4,.33),(1.16,.27,.29),(1.24,.245,.25)]],cloth)
        loft([(top+.2*y,.29,.305),(top+.34*y,.297,.298),(top+.35*y,.285,.283)],tuple(.77*x for x in cloth))
        for k in [13,17]:
            a,b=parts[k][0][-2:]
            parts[k]=(*pilot.limb(a,b,.242,.156,n=22),cloth)
            ellc=(a+b)*.5
            parts.append((*pilot.ellipsoid(a,[.245,.222,.246],18,12),cloth))
            parts.append((*pilot.ellipsoid(b,[.156,.16,.158],18,12),cloth))
            e,w=parts[k+1][0][-2:]
            parts[k+1]=(*pilot.limb(e,w,.149,.091,n=22),parts[k+1][2])
            parts.append((*pilot.limb(e*.22+w*.78,e*.16+w*.84,.119,.121,n=20),mo.rgb('#263040')))
            hand=parts[k+3][0].mean(0)
            parts.append((*pilot.ellipsoid(hand,[.125,.141,.094],16,12),skin))
        ell(-u*.21+y*.035,(.196,.289,.31),hair)
        for k in range(-8,9):
            phi=k*.153
            ell(-u*.304*np.cos(phi)+l*.314*np.sin(phi)+y*(.13+.04*np.cos(4*phi)),(.077,.19-.037*np.sin(phi*5),.065),hair)
        for j in (3,7):
            v,t,c=parts[j];v[:,1]+=max(0,f['floor']+.031-v[:,1].min())
            v+=((v-v.mean(0))@u)[:,None]*u*.55
        for p,t,c in parts:yield ('Person %02d'%seed,color(c)),p,t

def objects():
    p,t,k,m,_=mo.source.load_glb(mo.V31/'Southern.glb')
    for axis,val,sign in [(0,1070,1),(0,1300,-1),(2,-2522,1),(2,-2382,-1)]:
        p,t,idx=mo._clip_full(p,t,sign*(p[:,axis]-val));k=k[idx]
    for i in np.unique(k):
        meta=m[i];mat=meta['material'];group=meta['space'] or 'Southern'
        v,idx=np.unique(t[k==i],return_inverse=True)
        yield (group+' / '+mat,BASE.get(mat,'#E5DFD0')),p[v],idx.reshape(-1,3)
    data=[]
    for (n,h),v,t in [*kit(),*figures()]:
        data.append(dict(name=n,v=v.round(6).ravel().tolist(),t=t.ravel().tolist()))
        yield (n,h),v,t
    (TMP/'inserts.json').write_text(json.dumps(data))
    (OUT/'evidence/day.json').write_text(json.dumps(list(occupants()),indent=1))
def pack():
    groups=defaultdict(list)
    for key,p,t in objects():
        groups[key].append((p,t))
    entries=[];buf=bytearray()
    doc=dict(asset=dict(version='2.0',generator='S015 Southern Corner / Review'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],bufferViews=[],accessors=[],materials=[])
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
    file=OUT/'S015-Southern-Corner.glb'
    file.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(buf),len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
    print(file,len(buf),len(doc['nodes']))
if __name__=='__main__':pack()
