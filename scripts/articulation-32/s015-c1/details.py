from pathlib import Path
import sys
import section_visibility as visibility
from scene6 import *
def render(view,quick):
 center=18 if view=='F1' else -21;cut=-4.10 if view=='F1' else 9.67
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
 target=np.array([0,15.4,1.])if ax else np.array([center,20.5,0.])
 scale=45
 cam=R.Camera(target+eye*120,target,(124 if ax else 46)*scale,(56 if ax else 41)*scale,56 if ax else 41)
 L=np.array([-.44,1.1,.65]);shadow=R.shadow_map(sc,L,target,size=1900 if quick else 3900,extent=105)
 im,buffers=R.render(sc,cam,ambient=.78,sun=L,shadows=shadow,edges=True,edge_strength=.28,bg=(0,0,0))
 if not ax:visibility.check_render(visibility.DEFAULT/visibility.MODEL,view,buffers)
 im.save(t/(view+'.png'),dpi=(320,320));im.thumbnail((1020,470));im.save(t/(view+'-sm.png'))



if __name__=='__main__':
 build6();complete()
 for ii in ('F1','F2'):render(ii,False)
