from proof import *
from collections import defaultdict
sys.path.insert(0,str((root/'s015-1').resolve()))
from assembly import pilot,mo
R=mo.R
C=defaultdict(list)
stone='#C9D4DA'; cool='#477086';gold='#EAB85C';earth='#CA8A37';blue='#20738F';brass='#BA732D';gray='#748692'
def add(n,color,q):
 if len(q):C[n,color].append(np.asarray(q,float))
def bar(n,c,a,b,r):
 v,tr=pilot.limb(np.array(a,float),np.array(b,float),r,r,n=8)
 add(n,c,v[tr])
def prism(n,c,shape,bot,top):
 def P(a,y):return [a[0],y,a[1]]
 q=[]
 for h in sols(shape):
  for m in sh.get_parts(constrained_delaunay_triangles(h)):
   a,b,d=list(m.exterior.coords)[:3]
   for y in (bot,top):q.append([P(r,y)for r in [a,b,d]])
  for ring in [h.exterior,*h.interiors]:
   for a,b in zip(ring.coords,list(ring.coords)[1:]):
    q.extend([[P(a,bot),P(a,top),P(b,bot)],[P(a,top),P(b,bot),P(b,top)]])
 add(n,c,q)
def rect(n,c,x,y,z,w,h,d):prism(n,c,box(x-w/2,z-d/2,x+w/2,z+d/2),y,y+h)
def person(x,z,y,h,k,ang=0,sit=False):
 for v,idx,c in pilot.person(x,z,y,ang,'sit' if sit else 'stand',h,k,1.49,None,.1 if sit else 0):
  add('Occupants / scale', '#'+''.join('%02x'%int(255*float(a))for a in c),v[idx])
def cutoff(q,k,h,d):
 keep=(q[:,:,k]-h)*d>=-1e-7
 a0=list(q[keep.all(1)])
 for tr in q[keep.any(1)&~keep.all(1)]:
  pts=clip(list(tr),k,h,d)
  for r in range(2,len(pts)):a0.append([pts[0],pts[r-1],pts[r]])
 return np.array(a0).reshape(-1,3,3)
def crop(q,limits):
 for k,h,d in limits:q=cutoff(q,k,h,d)
 return q
def build():
 prism('Existing / ground','#BAC9CF',floor.intersection(box(-40,-16,39,20)),.68,1.215)
 for m in (130,131,132):
  add('Existing / shaft' if m==130 else 'Existing / lift fittings','#7099AC' if m==130 else gray,T[K==m])
 for j in (0,1):
  for n,q in alt[j].items():
   col=stone if 'tread' in n or 'landing' in n else cool
   if j==0 and n not in ('switchback landing','upper arrival landing'):col='#F3CE86' if col==stone else '#94612C'
   add(('Existing / F2' if j else ('Existing / F1 ends' if col==stone else 'Option / F1 run')),col,q)
 for k in range(187,191):
  q=T[K==k]
  q=crop(q,[(0,-40,1),(0,39,-1),(2,-16,1),(2,20,-1)])
  if k==188:
   mask=(q[:,:,1].max(1)>24)&(q[:,:,0].mean(1)>34.6)&(q[:,:,0].mean(1)<34.73)
   add('Option / relocated hanger',brass,q[mask]+[vrod[0],0,vrod[1]])
   aa=np.array(rod.centroid.coords[0]);bar('Option / extended channel',brass,[aa[0],10.55,aa[1]],[aa[0]+vrod[0],10.55,aa[1]+vrod[1]],.08)
   q=q[~mask]
  add('Existing / fabrication',['#879CA6',cool,'#5DA1AE','#F2F5EE'][k-187],q)
 for k,shape in enumerate([room,bridge,cap,side,gap]):
  prism('Option / '+['two-table studio','east link','new turn edge','side lobby','F2 seam'][k],gold if not k else '#DCA057',shape,F-1,F)
 for q in columns:prism('Option / columns',brass,q,1.215,F-1)
 for a,b in beams:prism('Option / transfer beams','#AA662C',beamshape(a,b),14.01,F-1)
 for x,z in [(32.98,-8.3),(32.98,-3.1),(-8.4,5),(-8.4,10.3)]:
  rect('Option / bearing',brass,x,F-1,z,1.25,.65,.35)
 for pts in guards:
  for a,b in zip(pts,pts[1:]):
   for y in (1.18,2.24,3.42):bar('Option / edge rails',brass,[a[0],F+y,a[1]],[b[0],F+y,b[1]],.046 if y==3.42 else .023)
   for x,z in np.linspace(a,b,int(np.ceil(np.linalg.norm(np.subtract(a,b))/4))+1):bar('Option / uprights',brass,[x,F,z],[x,F+3.42,z],.049)
 for z in (-1.11,2.39):bar('Option / lift opening outline',gold,[shaftX(z)+.065,F,z],[shaftX(z)+.065,F+7.25,z],.065)
 bar('Option / lift opening outline',gold,[shaftX(-1.11)+.065,F+7.25,-1.11],[shaftX(2.39)+.065,F+7.25,2.39],.065)
 for x in tableXs:
  rect('Option / tables','#FFF4D9',x,F+2.39,tz,7.5,.16,2.8)
  for d0 in [-3.3,3.3]:
   for d1 in [-1.1,1.1]:rect('Option / trestle',cool,x+d0,F,tz+d1,.14,2.39,.14)
  for off in [-1.98,1.98]:
   rect('Option / drawings','#A1C6D3',x+off,F+2.55,tz,1.8,.02,1.28)
   rect('Option / samples',earth,x+off-.4,F+2.58,tz,.58,.17,.43)
 for j,(x,z,d) in enumerate(seats):
  rect('Option / seats',blue,x,F+1.36,z,1.48,.13,1.48)
  rect('Option / seats',blue,x,F+1.48,z+d*.69,1.48,1.44,.10)
  for dx in [-.55,.55]:
   for dz in [-.55,.55]:rect('Option / legs',cool,x+dx,F,z+dz,.09,1.36,.09)
  if j in (0,2,3,5,6):person(x,z,F,5.5+j%2*.25,j+2,-d*np.pi/2,True)
 for o in [(21,-7,30.683,5.85,4,0),(-27,2.25,30.683,5.68,2,3.14),(14,6.67,F,5.68,3,0),(-3,6.5,F,5.9,7,0),(28.1,11.65,F,5.6,4,3.14),(12,5.6,1.215,5.88,6,0),(16,6.7,1.215,5.45,1,2.85),(-4,10.5,1.215,5.6,4,0),(6,2.95,1.215,5.95,2,-1.8),(24,3.9,1.215,5.55,4,-1.3),(27,3.2,1.215,5.8,2,-1.9)]:person(*o)
 # Crop the actual floor only at each arrival, no edits to the slab opening.
 for j,win in enumerate([box(1,-13,11,-.3),box(-39,2,-31,14)]):
  mat=slab.intersection(win)
  prism('Existing / upper floor ends',stone,mat,30.122,30.653)
def pack():
 data=bytearray();doc=dict(asset=dict(version='2.0',generator='Southern Corner feasibility / unapproved',extras=dict(sourceSha256=ex['sourceSha256'],localMetresToSource=dict(origin=(O*.3048).tolist(),xAxis=A[0].tolist(),yAxis=A[1].tolist(),zAxis=A[2].tolist()),scope='Inset floor option only. Exterior, ceiling and most of upper level omitted. Existing lift closed. No exit or structural approval.')),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],bufferViews=[],accessors=[],materials=[])
 def view(p):
  j=len(doc['accessors']);q=p.astype('<f4')
  doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=q.nbytes))
  doc['accessors'].append(dict(bufferView=j,componentType=5126,count=len(q),type='VEC3',min=q.min(0).tolist(),max=q.max(0).tolist()))
  data.extend(q.tobytes());return j
 for j,((n,c),x)in enumerate(C.items()):
  q=np.vstack(x)
  if n=='Occupants / scale':q=q[q[:,:,1].min(1)<30]
  if not len(q):continue
  cr=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]);mask=np.linalg.norm(cr,axis=1)>1e-8;cr=cr[mask]
  norm=np.repeat(cr/np.linalg.norm(cr,axis=1)[:,None],3,axis=0)
  j=len(doc['nodes'])
  doc['nodes'].append(dict(name=n,mesh=j));doc['scenes'][0]['nodes'].append(j)
  doc['materials'].append(dict(name=c,doubleSided=True,pbrMetallicRoughness=dict(baseColorFactor=[*(R.rgb(c)**2.2),1],metallicFactor=0,roughnessFactor=.76)))
  doc['meshes'].append(dict(primitives=[dict(attributes=dict(POSITION=view(q[mask].reshape(-1,3)*.3048),NORMAL=view(norm)),material=j)]))
 doc['buffers']=[dict(byteLength=len(data))]
 header=json.dumps(doc).encode();header+=b' '*(-len(header)%4)
 (out/'S015-Inset-Cutaway.glb').write_bytes(struct.pack('<4s4I',b'glTF',2,28+len(header)+len(data),len(header),0x4e4f534a)+header+struct.pack('<II',len(data),0x004e4942)+data)
def render(view,quick):
 sc=R.Scene();ax=view=='axon'
 if not ax:
  for k,col in [(0,'#B3C0C8'),(1,'#94AEB9'),(136,'#96AAB4'),(139,'#B1C0C6'),(141,'#B1C0C6'),(200,'#8F9FAA'),(204,'#8199A2')]:
   q=crop(T[(K==k)&hit(-40,-12,38,11.65,0,38.7)],[(0,-40,1),(0,38,-1),(1,38.52,-1),(2,-12,1),(2,11.65,-1)])
   add('Existing / section',col,q)
 for j,((n,c),x) in enumerate(C.items()):
  q=np.vstack(x)
  if ax and n=='Occupants / scale':q=q[q[:,:,1].min(1)<30]
  if not ax:
   if n=='Existing / upper floor ends':continue
   q=cutoff(q,2,11.65,-1)
  if len(q):sc.add(q.reshape(-1,3),np.arange(len(q)*3).reshape(-1,3),R.rgb(c),n,j)
 sc.done()
 eye=np.array([.215,.51,1.])if ax else np.array([0.,0.,1.]);eye/=np.linalg.norm(eye)
 target=np.array([0,15.4,1.])if ax else np.array([-1,19.5,0.])
 scale=24 if quick else 58
 cam=R.Camera(target+eye*120,target,(124 if ax else 84)*scale,(56 if ax else 42)*scale,56 if ax else 42)
 L=np.array([-.44,1.1,.65]);shadow=R.shadow_map(sc,L,target,size=1900 if quick else 3900,extent=105)
 im,_=R.render(sc,cam,ambient=.78,sun=L,shadows=shadow,edges=True,edge_strength=.28,bg=(0,0,0))
 im.save(t/(view+'.png'),dpi=(320,320));im.thumbnail((1020,470));im.save(t/(view+'-sm.png'))
if __name__=='__main__':
 build();pack()
 for kind in ['axon','section']:render(kind,'quick' in sys.argv)
