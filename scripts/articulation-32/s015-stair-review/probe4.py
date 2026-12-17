from view4 import *
import check4 as test4
def oldplanes(j,tag):
 x=meas(j);r=(x[1]-x[0])
 for k,(a,b1,z,y,m)in enumerate([(x[0]-r,x[26],0,G0,dy/r),(x[27]+r,x[52],4,MF,-dz/r)]):
  yield 'R'+str(k+1),R4(j,min(a,b1),z-1.9,max(a,b1),z+1.9),np.array([m,y-a*m])
 for m0,p0 in enumerate([land[j],hull(alt[j]['upper arrival landing'])]):yield 'P'+str(m0),p0,np.array([0,[MF,UF][m0]])
def go():
 build();dr=pickle.loads((t4/'dat.pkl').read_bytes())
 for j in (0,1):
  print('OLD',j);test4.planes=oldplanes
  print([(n1,[(k,round(p.area,2),round(m,3))for k,(p,m,h) in obs0.items() if p.length>.001])for n1,obs0 in examine(j,'B').items()])
  test4.planes=planes
  print('NEW',j)
  for n0 in ['R4','R3']:
   a0=dr[j][n0][136][0];print(n0, 'touched',[(rid,round(p.intersection(ceil).area,2),round(y,3))for rid,p,y in steps(j) if y-.32<25.145 and y>24.985], 'x', np.round(a0.bounds,2))
  r=lane(j)
  for k1 in [136,0,139]:
   t0=cuts(j,dr[j])[k1];y0,y1=[(24.985,25.145),(30.122,30.653),(30.493,30.683)][[136,0,139].index(k1)]
   for (nm,col),q in C.items():
    if nm.startswith('F%d / '%(j+1)) and nm.split('/')[-1].strip() in ['stringers','handrails','balusters']:
     s0=proj(np.vstack(q),y0,y1).intersection({136:ceil,0:slab,139:up}[k1])
     if not s0.is_empty:print(k1,nm,round(s0.area,3),'residual',round(s0.difference(t0).area,4))
  for n0 in ['P3','P4']:
   print(n0,[(k,round(y1.length,2),np.round(y1.bounds,2))for k,(y1,m0,m1)in dr[j][n0].items()if k in (136,1)])
  for p0 in [pads4(j)[0],pads4(j)[2],pads4(j)[4]]:
   print('equip',round(p0.intersection(use).area,2),'gap/bench',round(p0.distance(work),2))
  rail0=union([LineString(h0).buffer(.049)for h0 in guards4])
  for path in [trial_walk(j),LineString([coords(j,scheme(j)[1][2][0]-1,0),r[1],r[2],coords(j,scheme(j)[1][2][0]-1,4)])]:
   print('width',round(rectline(path).intersection(rail0).area,3), round(path.distance(rail0),3))
  print('below',[(rid,round((p.intersection(use)).area,2))for rid,p,y in steps(j)if y<=9 and p.intersection(use).area>.001])
  print('upper gap',round(rectline(trk(j,True)).difference(slab.union(pads4(j)[4])).area,2))
 print('upper loss', [[round(LineString([*X(h['q']),lane(j)[3]]).length-h['check']['breaks'][0]['at'],2)for h in u['upper'][6*j:6*j+(2 if j else 6)]]for j in range(2)])
 print('elevs',levels,'bar',round(h242.distance(newdeck),3))
 print('rvs', u['visitor']['staging'])
 print('support',[(j,round(shape.intersection(union([beamshape(a,b)for a,b in beams])).area,2))for j,shape in enumerate(pads4(1))])
 print('new paths',[(j,rectline(trk(j)).intersection(union(columns)).area)for j in (0,1)])
 print('door angle',math.dist(*u['lower2']['q'][-2:]))
 print('spans', np.linalg.norm(np.subtract(lane(0)[1],lane(1)[1])))
if __name__=='__main__':go()
