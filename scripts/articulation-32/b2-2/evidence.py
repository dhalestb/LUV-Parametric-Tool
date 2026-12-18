"""Check GLB precision after export and draw a verification plate outside the presentation sheets."""
from pathlib import Path
import hashlib,json,struct
import numpy as np
import pymupdf as fitz
D=Path('public/architectural-articulation/production-3.2/v1/b2-2')
E=D/'evidence'
st=np.array(json.loads((D/'Frontage.json').read_text())['stations'])
camera=json.loads((E/'Cameras.json').read_text())
raw=(D/camera['model']).read_bytes()
assert hashlib.sha256(raw).hexdigest()==camera['sha256']
n=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+n]);buf=memoryview(raw)[28+n:]
def acc(i):
    a=doc['accessors'][i]
    return np.frombuffer(buf,'<f4' if a['type']=='VEC3' else '<u4',offset=doc['bufferViews'][a['bufferView']]['byteOffset'],count=a['count']*(3 if a['type']=='VEC3' else 1)).reshape(-1,3)
def tops(name):
    node=next(v for v in doc['nodes'] if v['name']==name)
    prim=doc['meshes'][node['mesh']]['primitives'][0]
    q=acc(prim['attributes']['POSITION']).astype(float)[acc(prim['indices'])]/.3048
    return q[q[:,:,1].min(1)>-4]
def span(q,z):
    h=q[:,:,2]-z; valid=(h.min(1)<0)&(h.max(1)>=0)
    v=q[valid];h=h[valid]; other=np.roll(v,-1,1)
    m=(h<0)!=(np.roll(h,-1,1)<0)
    a,b=v[m],other[m]
    x=a[:,0]+(b[:,0]-a[:,0])*(z-a[:,2])/(b[:,2]-a[:,2])
    return x.min(),x.max()
land,wall,water=map(tops,['Promenade','Seawall','Bay'])
tests=[]
for z,sx,sy,wx,cap,edge,tide,old,_ in st:
    a=span(land,z)[1];l,r=span(wall,z);q=span(water,z)[0]
    tests.append([z,a,l,r,q,abs(a-l),abs(r-q),max(abs(wx-l),abs(edge-r))])
err=np.max(tests,axis=0)[5:]
assert len(tests)==481 and max(err)<.0005,err
(E/'Export-seams.json').write_text(json.dumps(dict(sha256=camera['sha256'],columns=['Z','paving end','wall inside','wall outside','bay start','land joint error','water joint error','wall registration error'],maxFt=err.tolist(),rows=tests),indent=1))
print('GLB seams and registration',err)
doc=fitz.open();p=doc.new_page(width=1090,height=700)
def rgb(h):return tuple(int(h[i:i+2],16)/255 for i in (0,2,4))
def line(path,color,width=.8,dashes=None):
    p.draw_polyline(path,color=rgb(color),width=width,dashes=dashes)
def shape(path,color):
    p.draw_polyline(path,color=None,fill=rgb(color),closePath=True)
def text(x,y,t,size=11,color='232E32',bold=False):
    p.insert_text((x,y),t,fontname='hebo' if bold else 'helv',fontsize=size,color=rgb(color))
ground='41474A';prom='DFD6C5';seawall='89959C';bay='167289';dark='14272F';red='AF472F'
text(30,34,'N072    /    WATERFRONT STUDIO                                         B2.2     /     MODEL CHECKS',11,dark,True)
text(30,73,'Promenade, seawall and bay',27,dark,True)
text(30,98,'Continuous frontage     /     120 ft     /     481 cuts at 3 in intervals     /     Project coordinates in feet')
line([(30,115),(1060,115)],dark)
text(30,145,'PLAN    /    X increases toward the bay',12,dark,True)
def plan(x,z):return 100+(x-1359)*13,170+(z+2052)*3.6
for i,j,fill in [(None,3,prom),(3,5,seawall),(5,None,bay)]:
    shape([plan(r[i] if i else 1359,r[0]) for r in st]+[plan(r[j] if j else 1386,r[0]) for r in st[::-1]],fill)
line([plan(r[1],r[0]) for r in st],red,1,'[4 3] 0')
for i,n in enumerate(['South','A','North']):
    r=st[[0,274,-1][i]]
    z,x,y,w,c,f,t,old,_=r
    yy=plan(0,z)[1]
    text(30,yy+4,n,11,dark,True)
    line([(84,yy),(461,yy)],dark,1)
    tx=504;ty=145+i*166
    text(tx,ty,['SOUTH END','SECTION A','NORTH END'][i]+'     /     Z '+str(z),12,dark,True)
    text(850,ty,'Former gap   %.3f ft'%(w-x),11,red,True)
    P=lambda a,b:(tx+(a-w+13)*21,ty+58-b*21)
    for a,b,h,j,color in [(w-13,x,y,y,ground),(x,w,y,c,ground),(w,f,c,c,seawall),(f,w+13,t,t,bay)]:
        shape([P(a,h),P(b,j),P(b,-3.94),P(a,-3.94)],color)
    line([P(w-13,y),P(x,y),P(w,c)],'B9A381',2.1)
    line([P(x,1.63),P(x,y)],red,.95,'[3 2] 0')
    text(tx,ty+29,'Paving   +%.3f'%y,10)
    text(tx+276,ty+29,'Seawall   +%.3f'%c,10)
    text(tx+422,ty+105,'Bay   %.3f'%t,10)
    text(tx+34,ty+99,'Retained ground',12,'FFFFFF')
    line([P(w,c),P(w,-3.94)],'FFFFFF')
    line([P(f,c),P(f,-3.94)],'FFFFFF')
for x,n in [(119,'Paving'),(387,'Bay')]:text(x,261,n,11,'FFFFFF' if x>380 else dark,True)
line([(31,625),(61,625)],red,1,'[4 3] 0')
text(70,629,'Original site mesh limit',10)
text(220,629,'Grey band    Seawall',10)
line([(30,647),(1060,647)],dark)
text(30,670,'The land meets the inside face. Water begins at the outer face. Each section stops at the drawing crop. No foundations or surveyed depths are inferred.',11)
p.get_pixmap(matrix=fitz.Matrix(2,2)).save(E/'Frontage.png')
