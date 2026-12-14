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
# Check the current landscape independently from the drawing-only 3.1 proposals.
P,T,tm,meta,_=source.load_glb(out/'Landscape.glb')
k=np.array([m['material'] not in ('canopy','frond') for m in meta])[tm]
z=np.zeros((2100,1650));i=z.copy()
node_raster((P[:,[0,2]]-[1020,-2320])*5,P[:,1],T[k],1650,2100,z,i,False,-100)
def sample(line):
    q=np.vstack([np.linspace(a,b,max(2,int(np.linalg.norm(np.subtract(a,b))*5))) for a,b in zip(line,line[1:])])
    x,y=np.floor((q-[1020,-2320])*5).astype(int).T
    valid=(x>=0)&(y>=0)&(x<1650)&(y<2100)
    h=z[y[valid],x[valid]];h=h[h>0]
    return dict(total=len(q),onLandscape=len(h),aboveCourtByOverHalfFt=int((h>1.81).sum()),maximumY=round(float(max(h)),3) if len(h) else None)
checks={}
for nm in source.SAVED:
    for door in r('Openings')[nm]:
        checks[door['id']]=dict(landing=sample([door['target'],door['outside']]),proposed=sample(door.get('publicProposal',[])) if len(door.get('publicProposal',[]))>=2 else None,review=door['review'])
for lane in land['strip']['ramps']:
    checks[lane['id']]=sample(lane['points'])
for crossing in land['vehicle']['crossings']:
    pt=np.array(crossing['ring']);print(crossing['id'],pt.min(0),pt.max(0))
for name,c in checks.items():print(name,c.get('proposed',c))
(out/'Approaches.json').write_text(json.dumps(checks,indent=2))
