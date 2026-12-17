"""Isolated axonometric views, all positions read directly from the review mesh."""
from geometry import *
sys.path.insert(0,str(src.parent/'s015-1'))
from draw import R
for j in (0,1):
    a,e,b,stair=local(j)
    sc=R.Scene()
    group=0
    for name,q in {**stair,**furn}.items():
        if name in furn:
            if not any(name.startswith('S-04 / studio '+str(i)+' / ') for i in ([5,7,13] if not j else [8,11])):continue
            c='#AC602C' if 'rack' in name or 'work surface' in name else '#DEA856'
            if 'hanger' in name or 'channel'in name or 'diffuser' in name:c='#C53519' if '242' in name else '#737A7C'
        else:
            c='#2D6684' if 'carriage' in name else '#ABD4E4' if 'tread' in name else '#6B9FB6' if 'landing' in name else '#345469'
        sc.add(q.reshape(-1,3),np.arange(q.size//3).reshape(-1,3),R.rgb(c),name,group=np.full(len(q),group))
        group+=1
    sc.done()
    def xyz(uv,h):return np.array([uv[0],h,uv[1]])
    target=xyz(a+13*e+2*b,12 if j else 13)
    eye=xyz(b+e*.56,.65);eye/=np.linalg.norm(eye)
    cam=R.Camera(target+eye*100,target,2160,1640,48 if j else 46,up=np.array([0.,1.,0.]))
    L=xyz(b-e*.58,1.55)
    shadow=R.shadow_map(sc,L,target,size=2300,extent=70)
    im,_=R.render(sc,cam,ambient=.66,sun=L,shadows=shadow,edges=True,edge_strength=.34,bg=(255,255,255),dmin=0,poche=None)
    im.save(t/f'axo{j}.png')
    im.thumbnail((640,490));im.save(t/f'ax{j}.png')
