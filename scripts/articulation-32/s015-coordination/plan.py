"""S015.1 separate review. Use existing S015.1 registered orthographic plan passes."""
import sys,shutil,zipfile,json,re,math,io
from pathlib import Path
import numpy as np
import pymupdf as fitz
from shapely.geometry import Polygon
from shapely.ops import unary_union
src=Path(__file__).resolve().parent;sys.path.insert(0,str(src.parent/'s015-1'))
import sheets as p
from draw import runs
t=Path('tmp/s015-coordination').resolve()
out=p.OUT.parent/'s015-coordination'
p.PKG=t/'layout';p.LINKS=p.PKG/'Links';p.EXP=out/'sheets';p.S.TMP=t/'sheetbuild'
for directory in (p.LINKS,p.EXP,p.S.TMP):directory.mkdir(parents=True,exist_ok=True)
K='#11161A';W=p.W_;G=p.GOLD
s=p.Board('S015-01-Ground-Plan',' - GROUND PLAN')
for sty,col,sz in [('Ink','#000000',11),('Light',W,11),('SmallInk','#000000',10),('SmallWhite',W,10),('Exit',G,11)]:
    p.S.STD['styles'][sty]={**p.S.STD['styles']['Label'],'color':col,'sizePt':sz}
def text(x,y,txt,light=False,align=0,style=None):
    s.put_text(x,y,txt,style or ('Light' if light else 'Ink'),align=align)
def path(c,pts,color=K,width=.55,dash=None):
    c.line([tuple(q)for q in pts],color,width,dash)
def dot(c,x,y,r,color,solid=True):
    c.line([(x+r*np.cos(l),y+r*np.sin(l)) for l in np.linspace(0,2*np.pi,30)],color,.6,close=True,fill=color if solid else None)
def leader(c,txt,x,y,pts,light=False,align=0):
    text(x+offset[0],y+offset[1],txt,light,align)
    col=W if light else K
    path(c,pts,col);dot(c,*pts[-1],1.15,col)
def marker(c,pt,n,d):
    pt=np.array(pt);d=np.array(d);d=d/np.linalg.norm(d);v=np.array([-d[1],d[0]])
    dot(c,*pt,7.4,K,False)
    text(pt[0]+36,pt[1]+107.6,n,align=1,style='SmallInk')
    c.line([tuple(pt+d*8+v*3),tuple(pt+d*12.5),tuple(pt+d*8-v*3)],None,0,close=True,fill=K)
def stairs(c,P,j,k,mode):
    tr=p.routes['stairs'][j]['tread'];C=lambda i:np.array([tr[i]['x'],tr[i]['z']])
    o=C(0);e=C(26)-o;e/=np.linalg.norm(e);b=np.array([-e[1],e[0]])
    Q=lambda x,y:np.array(P(*(o+e*x+b*y)))
    lo=(C(53)-o)@e-tr[53]['depth']/2
    hi=lo+tr[53]['depth'];edge=-tr[0]['depth']/2
    # The cut at +5.185 falls between the seventh and eighth tread tops.
    cut=max(i for i in range(27) if tr[i]['y']<5.185)
    assert cut==6
    br=(C(cut)-o)@e+.47
    big=mode=='main'
    def line(a,d,color,width,dash=None):path(c,[Q(*a),Q(*d)],color,width,dash)
    def fly(x,y,end,col,weight,head):
        pt=Q(x,y);p.arrow(c,pt,Q(end,y),col,weight,head);dot(c,*pt,1.35 if big else .85,col)
    if mode=='upper':
        # Descend onto the high end of the actual return. Show the revealed
        # run through the floor opening only, never across the bench overhead.
        for i in range(52,39,-1):
            u=(C(i)-o)@e-tr[i]['depth']/2
            line((u,2.1),(u,5.9),K if i>=47 else '#B9BEC6',.37)
        for y in (2.1,5.9):line((edge,y),(11.8,y),K,.53)
        line((10.7,2.1),(12.2,5.9),W,.66)
        start=Q((C(55)-o)@e,4);dot(c,*start,.95,'#073C52');path(c,[start,Q(5.45,4)],'#073C52',1.6)
        line((5.4,4),(8.35,4),W,1.55)
        p.arrow(c,Q(7.6,4),Q(10.6,4),W,1.55,5.1)
        return
    muted='#74716C';ds=[2.0,1.65] if big else [1.35,1.1]
    for i in range(cut+1):
        x=(C(i)-o)@e-tr[i]['depth']/2
        line((x,-1.9),(x,1.9),K,.67 if big else .36)
    for y in [-1.9,1.9]:
        line((edge,y),(br,y),K,.88 if big else .58)
        line((br,y),(lo,y),muted,.53 if big else .37,ds)
        line((edge,4+y),(lo,4+y),muted,.53 if big else .37,ds)
    for x,left,right in [(lo,-1.9,5.9),(hi,-1.9,5.9),(edge,2.1,5.9)]:line((x,left),(x,right),muted,.6,ds)
    for y in (-1.9,5.9):line((lo,y),(hi,y),muted,.6,ds)
    if big:
        for j0 in [*range(8,27),*range(27,53),54]:
            x=(C(j0)-o)@e-tr[j0]['depth']/2
            y=0 if j0<27 else 4
            line((x,y-1.9),(x,y+1.9),'#777774',.41,[1.65,1.55])
    path(c,[Q(br+x,y)for x,y in [(-.68,-2.26),(.04,-.38),(-.43,.04),(.33,.3),(.79,2.15)]],K,1.17 if big else .83)
    fly(-1.80,0,br-.73,'#073C52',1.72 if big else 1.25,8 if big else 4.6)
def main(c):
    P=lambda x,z:np.array([(x-1128)*6.75,(z+2518)*6.75])
    stairs(c,P,0,6.75,'main')
    # Matched cut indicators at the ends, broken through the stair to keep direction legible.
    for j,(o,u,L) in enumerate(runs):
        w=o if j==0 else o+u*L
        pt=P(*w);marker(c,pt,'A',(u[1],-u[0]))
        path(c,[pt+u*(8 if not j else -8),P(*(w+(1 if not j else -1)*u*9.9))],K,.6,[6,2,1,2])
    l,r=[P(x,-2493.55) for x in [1149,1198]]
    path(c,[l+[8,0],r-[8,0]],K,.6,[6,2,1,2])
    for pt in [l,r]:marker(c,pt,'B',(0,-1))
    ring=unary_union([Polygon(q)for q in p.study['field']])
    assert ring.area==150
    poly=[tuple(P(*q)) for q in ring.exterior.coords]
    c.line(poly,K,2.05);c.line(poly,G,1.3)
    u=np.array([np.cos(np.deg2rad(99)),np.sin(np.deg2rad(99))]);line=[P(*(np.array([1270,-2475])+q*u))for q in (-34,30)]
    path(c,line,W,1.45);path(c,line,K,.77,[7,2])
    text(line[0][0]+36,line[0][1]+94,'99° cut',True,1,'Exit')
    leader(c,'Outdoor study area',913,80,[(889,87),(919,122),(934,249)],True,2)
    leader(c,'Family consultation',66,53,[(66,59),(160,59),P(1166.81,-2495.31)],True)
    leader(c,'Lift',151,217,[(170,214),(199,214),P(1162,-2484)])
    text(86,351,'Fabrication')
    text(570,303,'Design studios')
    leader(c,'Glazed counter',724,339,[(724,345),(749,345),P(1237,-2463)])
    leader(c,'Device review',560,502,[(586,489),(586,464),P(1215,-2452.5)])
    text(95,589,'UP',align=1)
    leader(c,'F1   Lower flight',21,429,[(23,434),(57,434),(94,464)])
    leader(c,'Return above',275,513,[(273,506),(224,506),(181,471)])
    leader(c,'Landing above',256,388,[(257,394),(247,394),(235,390)])
def overall(c):
    P=lambda x,z:((x-1068)*1.8,(z+2518)*1.8)
    frame=[P(1128,-2518),P(1285.333,-2518),P(1285.333,-2430),P(1128,-2430)]
    c.line(frame,'#777774',.5,[5,3],close=True)
    for i,name in enumerate(['S1','S2']):
        o=p.routes['ground'][name];a=np.array(o['q'][-1]);b=np.array(o['path'][0])
        p.arrow(c,P(*a),P(*b),K,1.25,6)
        text(1128+P(*b)[0],104+P(*b)[1]-10,'Exit '+name,True,1 if i==0 else 0,'Exit')
        stairs(c,P,i,1.8,'overall')
    leader(c,'F1 UP',176,141,[(172,137),(153,137),(137,130)])
    leader(c,'F2 UP',105,194,[(105,196),(99,199),(90,198)])
    leader(c,'Public terraces',205,182,[(238,187),(238,199),(252,213)])
def upper(c):
    P=lambda x,z:((x-1096)*2.25,(z+2514)*2.25)
    for j in range(2):stairs(c,P,j,2.25,'upper')
    leader(c,'Prototype inspection',2,16,[(2,22),(128,22),P(1178,-2496.5)],True)
    leader(c,'F1 DOWN',157,131,[(158,135),(142,151),(118,158)])
    leader(c,'F2 DOWN',90,270,[(86,266),(71,266),(59,249)],True)
    leader(c,'Lift',172,104,[(168,101),(160,101),(143,72)])
    leader(c,'Planted edge',207,231,[(207,217),P(1182,-2439)],True)
for x,y,msg in [(36,91,'HEALTHCARE & MANUFACTURING     /     DEVICE REVIEW AND HANDOFF     /     3/32 IN = 1 FT'),(946,91,'GROUND FLOOR     +1.19 FT'),(1128,91,'EXITS AND TERRACES     /     1/40 IN = 1 FT'),(1128,385,'UPPER GALLERY     +30.65 FT     /     1/32 IN = 1 FT')]:
    s.put_text(x,y,msg,'Label')
for key,offset,k,fn in [('main',(36,104),6.75,main),('ground',(1128,104),1.8,overall),('upper',(1128,399),2.25,upper)]:
    p.drawing(s,key,*offset,k,fn)
def legend(c):
    c.rect(0,3,5,10,None,p.ICE,.85)
    path(c,[(100,8),(128,8)],p.L_,.8,[3,2])
    path(c,[(209,8),(241,8)],p.L_,.8,[6,2,1,2])
s.diagram('keys',570,79,250,17,legend)
for x,txt in [(582,'Glass at cut'),(704,'Overhead'),(818,'Section cut')]:text(x,91,txt,True,style='SmallWhite')
for k,x,y in [(6.75,36,710),(1.8,1130,348),(2.25,1128,702)]:p.bar(s,k,x,y)
p.caption(s,234,713,422,'A FAMILY CONSULTATION','A family watches a designer check the device at the glass counter. They meet at a screened table farther along the gallery.')
p.caption(s,698,713,400,'THE AMPHITHEATER EDGE','Public steps wrap around the gallery. The gold outline marks six outdoor squares that together cover 150 square feet.')
p.caption(s,1411,453,137,'INSPECTION','At the upper benches, technicians check parts against a sample.')
p.caption(s,1411,558,137,'BETWEEN FLOORS','Both stairs turn at the +16.20 ft landing. Dashed treads show the flights overhead.')
s.items.sort(key=lambda item:item['t']=='text')
(t/'plan.json').write_text(json.dumps([a for a in s.items if a['t']=='text']))
if 'proof' in sys.argv:
    s.finish();s.save(t/'plan.pdf')
else:
    r=s.write()
    assert all(r['report']['checks'].values())
s.page.get_pixmap().save(t/'actual.png')
s.page.get_pixmap(matrix=fitz.Matrix(.68,.68)).save(t/'fit.png')
for name,clip in [('F1',(38,398,410,688)),('overview',(1128,103,1548,368)),('down',(1128,400,1410,689))]:
    s.page.get_pixmap(matrix=fitz.Matrix(2.15,2.15),clip=clip).save(t/(name+'.png'))
