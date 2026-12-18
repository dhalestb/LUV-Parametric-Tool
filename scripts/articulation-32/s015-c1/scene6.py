from pathlib import Path
import sys
import section_visibility as visibility
import cmodel
from view4 import *
from layout6 import *
t=t6;out=out6;C.clear()
def edgerail(name,pts,h,col=brass):
 for a,b in zip(pts,pts[1:]):
  for height in (1.18,2.24,3.52):bar(name,col,[a[0],h+height,a[1]],[b[0],h+height,b[1]],.047 if height>3 else .027)
  for x,z in np.linspace(a,b,int(np.ceil(math.dist(a,b)/3.8))+1):bar(name,col,[x,h,z],[x,h+3.52,z],.048)
def stair6(st):
 nr=f'F{st.j+1} / '
 for i,(a,z,d) in enumerate(st.rows):
  for j,(q,h)in enumerate(st.t[i]):
   prism(nr+'flight '+str(i+1),'#F1CA83',q,h-.32,h)
   xx=a+d*(j*pitch+.04)
   rect(nr+'risers',earth,xx,h-rises[i//2],z,.08,rises[i//2],3.8)
  e=a+d*pitch*(st.count[i]-1);y=st.h[i]+rises[i//2];yy=st.h[i+1]
  rect(nr+'risers',earth,e+d*.04,yy-rises[i//2],z,.08,rises[i//2],3.8)
  if i!=1:prism(nr+'rest '+str(i+1),'#E5B566',st.p[i+1],yy-(.36 if i!=3 else .18),yy)
  for side0 in [-1,1]:
   z0=z+side0*1.78
   for dh,r,cc in [(-.75,.155,'#A36A2F'),(3,.064,'#92581F'),(1.48,.031,'#B3823F')]:
    bar(nr+('carriage'if dh<0 else 'rail'),cc,[a+d*.10 if dh<0 else a,max(1.40,y+dh),z0],[e,yy+dh,z0],r)
   for m in [*range(0,st.count[i]-1,2),st.count[i]-1]:
    xx=a+d*m*pitch;hh=y+m*rises[i//2]
    bar(nr+'balusters',brass,[xx,hh-.15,z0],[xx,hh+3,z0],.042)
   if i in [0,2]:
    xx,zz,d2=st.rows[i+1]
    bar(nr+'rail','#92581F',[xx,yy+3,zz+side0*1.78],[xx,yy+rises[1]+3,zz+side0*1.78],.06)
  if i==0:
   x1,z1,x2,z2=st.p[1].bounds
   for dd in [-1,1]:
    a0=z+dd*1.78;a1=st.rows[1][1]+dd*1.78
    h0=(x2-.12 if dd<0 else x1+.12)
    edgerail(nr+'rest edge',[(x1,a0),(h0,a0),(h0,a1),(x2,a1)],yy)
   for zz in (z1+.28,z2-.28):
    rect(nr+'pier',brass,(x1+x2)/2,G6,zz,.46,yy-.36-G6,.46)
   rect(nr+'seat',earth,(x1+x2)/2,yy-.78,(z1+z2)/2,.57,.42,z2-z1)

  if i==2:
   x1,z1,x2,z2=st.p[3].bounds
   for zz in (z1+.09,z2-.09):
    bar(nr+'tie',brass,[x1+.09,yy-.27,zz],[x1-.23,30.36,zz],.066)
   edgerail(nr+'fold',[(x2,z1+.12),(x1+.12,z1+.12),(x1+.12,z2-.12),(x2,z2-.12)],yy)
  if i==3:
   x1,z1,x2,z2=st.hole.bounds
   edgerail(nr+'opening edge',[(e-.08,z1-.07),(x1-.07,z1-.07),(x1-.07,z2+.07),(x2+.07,z2+.07),(x2+.07,z+1.94),(e-.04,z+1.94)],yy)
def lift6():
 for i,y in enumerate([G6,F,U6]):
  z= .90
  prism('Lift / lining',cool,liftwall,y,[F,U6,40.9][i])
  prism('Lift / heads',cool,door6.intersection(shaft).difference(inside),y+7.25,[F,U6,40.9][i])
  prism('Lift / sill',gold,box(-13.12,-.85,-12.52,2.65),y-.075,y)
  for d in [-1,1]:
   rect('Lift / jambs',gold,-12.49,y,z+d*1.80,.12,7.31,.10)
   if i!=1:rect('Lift / doors','#89C0D1',-12.66,y,z+d*.885,.09,7.25,1.725)
  rect('Lift / lintels',gold,-12.49,y+7.25,z,.12,.14,3.7)
 for d in [-1,1]:rect('Lift / guide',gray,-18.34,G6,z+d*2.15,.14,39.5,.13)
 prism('Lift / cab',gray,car,F-.21,F)
 prism('Lift / cab',stone,car,F+7.45,F+7.58)
 prism('Lift / car returns','#BED1D5',car.buffer(.08,join_style=2).difference(car).difference(box(-13.3,-.85,-12.5,2.65)),F,F+7.45)
def build6():
 for st in stairs:stair6(st)
 lift6()
 prism('Studio / shared landing',gold,deck,F-1,F)
 for q in cols6:prism('Studio / posts',brass,q,1.215,F-1)
 for a,b0 in bars6:prism('Studio / girders','#AA662C',beamshape(a,b0),14.01,F-1)
 for pts in guards6:edgerail('Studio / edge',pts,F)
 for q in desks:
  x,z=q.centroid.coords[0]
  prism('Review / tables','#FFF4D9',q,F+2.39,F+2.55)
  for off in [-1.6,1.6]:
   rect('Review / sheets','#A1C6D3',x,F+2.55,z+off,1.34,.02,1.85)
   rect('Review / samples',earth,x,F+2.58,z+off,.58,.17,.43)
  for a in [-1,1]:
   for b0 in [-1,1]:rect('Review / trestles',cool,x+a*1.1,F,z+b0*2.93,.14,2.39,.14)
 for j,(x,z,d) in enumerate(sit6):
  rect('Review / seats',blue,x,F+1.36,z,1.48,.13,1.48)
  rect('Review / seats',blue,x+d*.69,F+1.48,z,.10,1.44,1.48)
  for dx in [-.55,.55]:
   for dz in [-.55,.55]:rect('Review / legs',cool,x+dx,F,z+dz,.09,1.36,.09)
  person(x,z,F,5.5+j%2*.25,j+2,0 if d<0 else np.pi,True)
 for o in [(28,-11.8,U6,5.85,4,0),(-10,5.4,U6,5.68,2,3.14),(14,6.67,F,5.68,3,0),(-3,6.5,F,5.9,7,0),(30.4,10.25,F,5.6,4,3.14),(12,5.6,G6,5.88,6,0),(16,6.7,G6,5.45,1,2.85),(-4,10.5,G6,5.6,4,0),(6,2.95,G6,5.95,2,-1.8),(24,3.9,G6,5.55,4,-1.3),(27,3.2,G6,5.8,2,-1.9)]:person(*o)
 aa=np.array(rod.centroid.coords[0])
 add('Studio / hanger offset',brass,T[(K==188)&oldIDs]+[vrod[0],0,vrod[1]])
 bar('Studio / channel return',brass,[aa[0],10.55,aa[1]],[aa[0]+vrod[0],10.55,aa[1]+vrod[1]],.08)
def clipdoor(q):
 sl=q.min(1);su=q.max(1);mask=((sl<[4.6,38.44,9.45])&(su>[2.25,30.66,5.96])).all(1)
 a=q[mask];o=[q[~mask]]
 for k,h,sign in [(0,2.25,1),(0,4.6,-1),(1,30.66,1),(1,38.44,-1),(2,5.96,1),(2,9.45,-1)]:
  o.append(cutoff(a,k,h,-sign));a=cutoff(a,k,h,sign)
 return np.vstack(o),a
def complete():
 prism('Context / soffit','#9CB0B7',ceiling6,24.985,25.145)
 prism('Context / flush infill','#829AAA',patch,30.122,30.493)
 prism('Context / gallery','#B5C5CD',upper6.difference(union([st.p[4]for st in stairs]+[via.intersection(box(-5.05,6,5.42,10))])),30.493,30.683)
 prism('Trial / crossover',gold,via.intersection(box(-5.05,6,5.42,10)),30.655,30.683)
 for k in np.unique(K):
  if k in [130,131,132,136,139]:continue
  q=T[(K==k)&~oldIDs]
  if k==141:q=q[q[:,:,1].max(1)>30.69]
  if not len(q):continue
  col={0:'#96A5AB',1:'#66747F',5:'#585F62',6:'#456571',7:'#525D68',135:'#BAC9CF',187:'#879CA6',188:cool,189:'#5DA1AE',190:'#F2F5EE',462:'#526F7D',463:'#596973',202:'#C07648',206:'#C07648'}.get(k,'#688491')
  if k in [0,1]:
   q,doorpart=clipdoor(q);add('Hold / intact return '+str(k),col,doorpart)
  add('Context / '+str(k)+' '+M[k]['name'],col,replace6(k,q))
def isolate():
 prism('Detail / floor','#BAC9CF',floor.intersection(box(-42,-16,39,20)),.68,1.215)
 for k in range(187,191):
  q=crop(T[(K==k)&~oldIDs],[(0,-40,1),(0,39,-1),(2,-16,1),(2,20,-1)])
  q=q[q[:,:,1].min(1)<9] if k==188 else q
  add('Detail / fabrication',['#879CA6',cool,'#5DA1AE','#F2F5EE'][k-187],q)
 for st in stairs:
  x,z=st.top
  prism('Detail / upper tie',stone,upper6.intersection(box(x-2.6,z-4.2,x+5.4,z+2.2)).difference(st.p[4]),30.122,U6)
def pack():
 data=bytearray();doc=dict(asset=dict(version='2.0',generator='S015 Northern Cluster C.1 / study only',extras=dict(sourceSha256=sha(g.model),localMetresToSource=dict(origin=(O*.3048).tolist(),xAxis=A[0].tolist(),yAxis=A[1].tolist(),zAxis=A[2].tolist()),scope='C.1 unapproved. Source label Southern retained on site data. Local metres. See technical record for conditional passage.')),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],bufferViews=[],accessors=[],materials=[])
 def view(p):
  j=len(doc['accessors']);q=p.astype('<f4')
  doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=q.nbytes))
  doc['accessors'].append(dict(bufferView=j,componentType=5126,count=len(q),type='VEC3',min=q.min(0).tolist(),max=q.max(0).tolist()))
  data.extend(q.tobytes());return j
 for j,((n,c),x)in enumerate(C.items()):
  q=np.vstack(x)

  if not len(q):continue
  cr=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]);mask=np.linalg.norm(cr,axis=1)>1e-8;cr=cr[mask]
  norm=np.repeat(cr/np.linalg.norm(cr,axis=1)[:,None],3,axis=0)
  j=len(doc['nodes'])
  doc['nodes'].append(dict(name=n,mesh=j));doc['scenes'][0]['nodes'].append(j)
  doc['materials'].append(dict(name=c,doubleSided=True,pbrMetallicRoughness=dict(baseColorFactor=[*(R.rgb(c)**2.2),1],metallicFactor=0,roughnessFactor=.76)))
  doc['meshes'].append(dict(primitives=[dict(attributes=dict(POSITION=view(q[mask].reshape(-1,3)*.3048),NORMAL=view(norm)),material=j)]))
 def scene(title,fn):return dict(name=title,nodes=[idx for idx,nd in enumerate(doc['nodes'])if fn(nd['name'])])
 doc['scenes']=[scene('01 / C.1 cutaway',lambda n:not n.startswith(('Context','Hold','Trial','Inspection / scale'))),scene('02 / complete S015 with intact wall',lambda n:not n.startswith(('Detail','Trial'))),scene('03 / complete S015 with conditional passage',lambda n:not n.startswith(('Hold','Detail')))]
 doc['buffers']=[dict(byteLength=len(data))]
 header=json.dumps(doc).encode();header+=b' '*(-len(header)%4)
 (out/'S015-C1-Coordination.glb').write_bytes(struct.pack('<4s4I',b'glTF',2,28+len(header)+len(data),len(header),0x4e4f534a)+header+struct.pack('<II',len(data),0x004e4942)+data)
def render(view,quick):
 sc=R.Scene();ax=view=='axon'

 for j,((n,c),x) in enumerate(C.items()):
  if n.startswith(('Hold','Trial')) or (ax and n.startswith('Context')) or (not ax and n.startswith('Detail')):continue
  q=np.vstack(x)
  if ax and n=='Inspection / scale':continue
  if not ax:
   q=visibility.section_mesh(q,n,view,crop)
  if len(q):sc.add(q.reshape(-1,3),np.arange(len(q)*3).reshape(-1,3),R.rgb(c),n,j)
 sc.done()
 eye=np.array([.215,.51,1.])if ax else np.array([0.,0.,1.]);eye/=np.linalg.norm(eye)
 target=np.array([0,15.4,1.])if ax else np.array([-1,19.5,0.])
 scale=24 if quick else 58
 cam=R.Camera(target+eye*120,target,(124 if ax else 84)*scale,(56 if ax else 42)*scale,56 if ax else 42)
 L=np.array([-.44,1.1,.65]);shadow=R.shadow_map(sc,L,target,size=1900 if quick else 3900,extent=105)
 im,buffers=R.render(sc,cam,ambient=.78,sun=L,shadows=shadow,edges=True,edge_strength=.28,bg=(0,0,0))
 if not ax:visibility.check_render(visibility.DEFAULT/visibility.MODEL,view,buffers)
 im.save(t/(view+'.png'),dpi=(320,320));im.thumbnail((1020,470));im.save(t/(view+'-sm.png'))


if __name__=='__main__':
 build6();isolate();complete()
 for (name,c),vals in list(C.items()):
  if name=='Occupants / scale':
   for q in vals:
    if q[:,:,1].min()>30:add('Inspection / scale',c,q)
   C[name,c]=[q for q in vals if q[:,:,1].min()<=30]
   if not C[name,c]:del C[name,c]
 if 'quick' not in sys.argv:pack()
 if 'pack' not in sys.argv:
  for key in ['axon','section']:render(key,'quick'in sys.argv)
