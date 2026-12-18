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
import render as R
def run(probe):
    scene=R.Scene()
    records=[]
    for name in ['Northern','Southern','context','Stage A']:
        if name=='context':
            P,T,tm,meta,mats=source.context()
            cm={'Roadways':'road','Water':'bay','Site':'site','Adjacent Buildings':'city','Retaining Wall':'wallctx'}
            colors=np.array([R.rgb(R.NATURAL[cm[m['trail'][1]]]) for m in meta])[tm]
        else:
            P,T,tm,meta,mats=source.load_glb((d if probe else out)/'Landscape.glb' if name=='Stage A' else source.V31/(name+'.glb'))
            colors=np.array([R.rgb(R.NATURAL.get(m['material'],'#cfc5b0')) for m in meta])[tm] if name=='Stage A' else R.building_colors(meta,tm,'neutral' if probe else 'material')[0]
        if not probe and name in ['Northern','Southern']:
            # Keep glass specific to tagged glazing. Use warm mineral reveals on returns.
            for i,m in enumerate(meta):
                if m['material'] in ('wall','limestone','stair','floor','steel','retained','membrane','glass','walk'):
                    hue={'wall':'#e3d3b9','retained':'#efe8db','glass':'#94c7d0'}.get(m['material'],R.NATURAL.get(m['material']))
                    colors[m['t0']:m['t0']+m['nt']]=R.rgb(hue)
        scene.add(P,T,colors,name,len(records)+tm)
        records.extend([dict(building=name,space=m['space'] if name!='context' else m['trail'][1],object=m['name'],material=m['material'],role=m['role']) for m in meta])
    scene.done()
    focus=np.array([1175.,2,-2150])
    sun=(-.45,.82,-.36)
    shadow=None if probe else R.shadow_map(scene,sun,focus,4000,900)
    result={}
    for key,v in read('Illustrations').items():
        if key[:2] not in ('05','09','11','12','13'): continue
        w,h=v['px'];options={}
        if key.startswith('05'):
            w,h=5100,2550
            cam=R.Camera(focus+[-190,210,-150],focus,w,h,ortho_height=205)
        elif key.startswith('09'):
            a,b=np.array(v['a']),np.array(v['b'])
            u=(b-a)/np.linalg.norm(b-a);f=np.array([u[1],0,-u[0]])
            mid=(a+b)/2
            cam=R.Camera((0,0,0),(1,0,0),w,h,ortho_height=41)
            cam.f=f;cam.r=np.array([u[0],0,u[1]]);cam.u=np.array([0,1.,0])
            cam.scale=18.75;cam.eye=np.array([mid[0],17.5,mid[1]])-f*400.
            options.update(dmin=400.,poche=R.rgb('#F7F6F5'),dim=.85)
        else:
            cam=R.Camera(v['eye'],v['target'],w,h,fov=66)
            options.update(sky=((.55,.70,.84),(.93,.92,.88)),fog=(120,900,.35,(.86,.88,.88)))
        if probe:
            cam.W//=4;cam.H//=4;cam.scale/=4
        im,info=R.render(scene,cam,sun=sun,ambient=.70,shadows=shadow if 'poche' not in options else None,edge_strength=.30,daylight=True,**options)
        g=scene.G[info['tri']]
        def identify(x,y):
            k=g[y,x][info['hit'][y,x]]
            ids,c=np.unique(k,return_counts=True)
            return [dict(records[ids[i]],pixels=int(c[i])) for i in np.argsort(-c)[:35]]
        result[key]=dict(camera=v,all=identify(slice(None),slice(None)),left=identify(slice(None,cam.W//2),slice(None)),right=identify(slice(cam.W//2,None),slice(None)))
        # Sample visible faces of the consolidated adapted shells in plan.
        for nm in ['Southern','Northern']:
            index=next(i for i,m in enumerate(records) if m['space']==nm and m['material']=='retained')
            yy,xx=np.where((g==index)&info['hit'])
            if not len(xx):continue
            yy,xx=yy[::17],xx[::17]
            world=cam.world(xx,yy,info['zb'][yy,xx])
            features=r(nm+'-organization')['features']
            mask=Image.new('L',(2000,3500));pen=ImageDraw.Draw(mask)
            for i,feat in enumerate(features):
                for ring in feat['rings']:
                    pen.polygon([((x-1000)*5,(z+2500)*5) for x,z in ring],fill=i+1)
            xz=((world[:,[0,2]]-[1000,-2500])*5).astype(int)
            ids=np.array(mask)[xz[:,1].clip(0,3499),xz[:,0].clip(0,1999)]
            result[key][nm+' plan attribution']={f['id']:int((ids==i+1).sum()) for i,f in enumerate(features)}
            result[key][nm+' plan attribution']['outside']=int((ids==0).sum())
        if not probe:
            im.save(out/(key+'.png'))
            im.resize((im.width//2,im.height//2),Image.Resampling.LANCZOS).save(out/(key+'.webp'),quality=92)
        print(key,flush=True)
        del info
    (out/('Source-visibility.json' if probe else 'Visibility.json')).write_text(json.dumps(result,indent=1))
if __name__=='__main__':run('--probe' in sys.argv)
