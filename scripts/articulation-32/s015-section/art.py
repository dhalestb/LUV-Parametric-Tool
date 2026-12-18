"""Linework for model cuts, linked transparent figures and the F1 stair plan."""
from views import *
import pymupdf as fitz
from shapely.geometry import Polygon,box,LineString,Point
from shapely.ops import unary_union
from shapely.affinity import affine_transform
import shapely as shp
import shutil
sys.path.insert(0,str(mo.source.ROOT/'scripts/presentation'))
import sheet as sheet
GOLD='#D6AD4F';WHITE='#F7F6F5';ICE='#9BD5E4';INK='#000000';BLUE='#526F81'
K=9
xs=[36,391.5,953]
elev=lambda y:633-9*y
def parts(g):
    for p in shp.get_parts(g):
        if p.geom_type=='Polygon' and p.area>.006:yield p
def regions(c,geom,fill,stroke=None,weight=.35):
    for p in parts(geom):
        for ring in [p.exterior,*p.interiors]:
            c.sh.draw_polyline(list(ring.coords))
        c.sh.finish(color=sheet.rgb(stroke) if stroke else None,fill=sheet.rgb(fill) if fill else None,
                    width=weight,closePath=True,even_odd=True,lineJoin=1)
def wall(c,geom):
    for p in parts(geom):
        regions(c,p,BLUE)
        l,t,r,b=p.bounds
        for a in np.arange(np.floor((l+t)/4.2)*4.2,r+b,4.2):
            ray=LineString([(l,a-l),(r,a-r)])
            for s in shp.get_parts(p.intersection(ray)):
                if s.geom_type=='LineString' and s.length>.22:c.sh.draw_line(s.coords[0],s.coords[-1])
        c.sh.finish(color=sheet.rgb('#ACD0DA'),width=.35,closePath=False)
        regions(c,p,None,'#E4F5FB',.58)
def cuts(c,j):
    data=read(TMP/f'cut{j}.json')
    pen={}
    groups={n:[] for n in ('wall','plate','glass','stairs','finish','ceiling')}
    def add(typ,q):
        if not q.is_empty:groups[typ].append(affine_transform(q,[K,0,0,K,0,-27]))
    for tag,rings in data['caps']:
        p=Polygon(rings[0],rings[1:]).buffer(0)
        if p.area<.003:continue
        x,y,u,v=p.bounds
        if tag=='wall':
            # The source calls the enclosed roof a wall. Its top and soffit are
            # horizontal at +48.566 and +48.035, between separate edge uprights.
            roof=box(-1,62-48.567,51,62-48.034)
            if u-x>3 or (v-y<.54 and y>13.4 and v<14):
                add('plate',p.intersection(roof));add('wall',p.difference(roof))
            else:add('wall',p)
        elif tag=='retained':
            if u-x<.01:continue
            add('plate' if u-x>v-y else 'wall',p)
        elif tag in ('floor','walk') or (tag=='ash' and v-y<.21):add('finish',p)
        elif tag=='partition':add('ceiling',p)
        elif tag=='stair':add('stairs',p)
        elif tag in ('glass','ice'):add('glass',p)
    g={key:unary_union(val) for key,val in groups.items()}
    wall(c,g['wall'])
    regions(c,g['ceiling'],'#DDE1DF')
    regions(c,g['plate'].union(g['finish']),'#FFFFFF')
    regions(c,g['stairs'],'#FFFFFF','#3B4850',.27)
    regions(c,g['glass'],'#A2DFEC','#D5F5FE',.28)
    # Open intersections stay strokes. Furniture stays distinct from structure.
    for tag,a,b in data['segments']:
        if tag in ('glass','ice'):sty=(ICE,.42)
        elif tag in ('wall','retained','stair','floor','partition'):
            if tag=='wall':sty=('#D1E3E9',.16)
            elif tag=='stair':continue
            else:sty=('#737F82',.15)
        elif tag in ('brass','graphite'):sty=('#373535',.26)
        else:sty=('#435055',.19)
        pen.setdefault(sty,[]).append([tuple(np.array(q)*K-[0,27]) for q in (a,b)])
    for (col,width),lines in pen.items():
        for a,b in lines:c.sh.draw_line(a,b)
        c.sh.finish(color=sheet.rgb(col),width=width,closePath=False)
    if j in (0,1):
        x=39.5*9-.5 if not j else .5
        assert g['stairs'].contains(Point(x,(59-16.04)*9))
    return {key:round(v.area/81,4) for key,v in g.items()}
def person(j,num,x,y,depth,links):
    # Each supplied page stays at 100%. Clip its vector artwork at the nearer
    # geometry, using the same visible samples as the section projection.
    path=next((TMP/'input/refs/Figures').glob('%02d-*.pdf'%num))
    doc=fitz.open(path);page=doc[0]
    assert page.rect==fitz.Rect(0,0,42,64)
    dest=links/path.name
    left=x-18;top=y-58
    z=np.load(TMP/f'visible{j}.npy',mmap_mode='r')
    r=6
    xidx=np.floor(((np.arange(42*r)+.5)/r+left-xs[j])*40/9).astype(int)
    yidx=np.floor(((np.arange(64*r)+.5)/r+top-75)*40/9).astype(int)
    valid=z[yidx[:,None],xidx[None,:]]>=depth
    intervals=[]
    for iy,line in enumerate(valid):
        for l,b in np.flatnonzero(np.diff(np.r_[False,line,False])).reshape(-1,2):
            intervals.append(box(l/r,64-(iy+1)/r,b/r,64-iy/r))
    clip=unary_union(intervals).simplify(.055)
    streams=['q']
    for poly in parts(clip):
        for ring in [poly.exterior,*poly.interiors]:
            for k,(u,v) in enumerate(ring.coords):streams.append(('%.3f %.3f '%(u,v))+('m' if k==0 else 'l'))
            streams.append('h')
    streams.append('W* n')
    page.clean_contents()
    doc.update_stream(page.get_contents()[0],('\n'.join(streams)+'\n').encode()+page.read_contents()+b'\nQ\n')
    doc.save(dest,garbage=4,deflate=True)
    return dest,left,top
def stairplan(c):
    # The lower and return centerlines are 4 ft apart. In plan each tread
    # retains its actual depth, including the bottom of the return at 54.
    u=np.array([stairs[26][axis]-stairs[0][axis] for axis in ('x','z')]);u/=np.linalg.norm(u)
    v=np.array([-u[1],u[0]])
    def ctr(j):
        delta=np.array([stairs[j]['x'],stairs[j]['z']])-F
        return np.array([26+9*delta@u,18+9*delta@v])
    def footprint(j):
        q=stairs[j];x,y=ctr(j)
        a,b=4.5*q['depth'],4.5*q['width']
        return box(x-a,y-b,x+a,y+b)
    for j in [*range(53),54,55,53]:
        regions(c,footprint(j),'#46391E' if j==53 else '#1C272E',GOLD if j==53 else '#BAC2C6',.48)
    center=ctr(53);r=np.array([center[0],ctr(0)[1]]);s=np.array([center[0],ctr(52)[1]])
    assert footprint(53).contains(LineString([r,s]))
    c.line([ctr(0),r,s,ctr(55)],GOLD,1.14)
    for x,y,sign in [(132,18,1),(132,54,-1),(11.5,54,-1)]:
        c.line([(x,y),(x-sign*7,y-2.7),(x-sign*7,y+2.7)],None,0,close=True,fill=GOLD)
    return dict(turnFt=float(np.linalg.norm(s-r)/9),landingFt=[stairs[53]['depth'],stairs[53]['width']],elevationFt=stairs[53]['y'],upperFt=stairs[55]['y'])
