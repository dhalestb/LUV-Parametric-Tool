"""Diagnostic sheet. Same projection for all section passes, opposite view re-registered left to right."""
from views import *
import pymupdf as fitz
from collections import Counter
from hashlib import sha256
from PIL import ImageDraw
doc=fitz.open()
pg=doc.new_page(width=1500,height=970)
ink=(.075,.14,.18);blue=(.03,.34,.43);gray=(.25,.31,.35);red=(.72,.26,.08)
def text(x,y,s,sz=12,c=ink,b=False):
    pg.insert_text((x,y),s,fontname='hebo' if b else 'helv',fontsize=sz,color=c)
def rule(y):pg.draw_line((32,y),(1468,y),width=.5,color=(.64,.69,.71))
def note(x,y,lines):
    for j,s in enumerate(lines):text(x,y+j*16,s,11.6,gray)
def graphic(x,y,im,w):
    im.save(TMP/'pass.png')
    pg.insert_image((x,y,x+w,y+w*im.height/im.width),filename=str(TMP/'pass.png'))
text(32,31,'S015.1     /     SOUTHERN CORNER      +      SECTION 02     /     PROJECTION CHECK',11,blue,True)
text(32,68,'What lies behind the flights of F1?',27,ink,True)
text(655,64,'Local study and uncropped Southern model   /   Orthographic sections in feet   /   No architectural changes',13,gray)
rule(84)
cols=[32,246,460,674,888,1102]
for x,n,h in zip(cols,['01    Original','02    Light ground','03    Full depth','04    Object ID','05    Depth','06    Reverse'],['38 ft selection','Same missing pixels','No far clipping','First opaque mesh','Near dark, far light','Other side of cut']):
    text(x,108,n,13,blue,True);text(x,125,h,11,gray)
text(1314,108,'07    Plan slices',13,blue,True)
text(1314,125,'Cut and sightline',11,gray)
model=mo.source.load_glb(MODEL)
src=mo.source.load_glb(mo.V31/'Southern.glb')
p,tr,k,meta,_=src
info={'GLB':sha256(MODEL.read_bytes()).hexdigest(),'source':sha256((mo.V31/'Southern.glb').read_bytes()).hexdigest(),'flight':[]}
def plan(j,y,x,px,py,zoom=1.46):
    # horizontal intersection lines from parent triangles, oriented with section
    xyz=screen(p,j); xyz[:,1]-=62-y
    sel=(xyz[tr,1].min(1)<0)&(xyz[tr,1].max(1)>0)
    tri=xyz[tr[sel]];pos=tri[:,:,1]>0
    start=np.argmax(np.where((pos.sum(1)==1)[:,None],pos,~pos),axis=1)
    a,b,c=[tri[np.arange(len(tri)),(start+i)%3]for i in range(3)]
    def inter(u):return (a-(a[:,1]/(u[:,1]-a[:,1]))[:,None]*(u-a))[:,::2]
    A,B=inter(b),inter(c)
    im=Image.new('RGB',(616,560),'white');draw=ImageDraw.Draw(im)
    def xy(r):return (308+(r[0]-20)*zoom*4,487-r[1]*zoom*4)
    for v,w in zip(A,B):draw.line((xy(v),xy(w)),(53,73,83),width=3)
    draw.line((xy([0,0]),xy([views[j][2],0])),(0,136,154),width=8)
    val=buff['allZ'][round((62-y)*12),int(x*12)]
    m=xy([x,0]);n=xy([x,min(80,val)])
    draw.line((m,n),(192,74,26),width=5)
    draw.ellipse((n[0]-9,n[1]-9,n[0]+9,n[1]+9),fill=(192,74,26))
    graphic(px,py,im,154)
    text(px,py+146,f'+{y} ft   /   '+('open at 80 ft' if val>1e8 else f'{val:.2f} ft to face'),10.4,ink,True)
for j in [0,1]:
    buff=np.load(TMP/('local%d.npz'%j));par=np.load(TMP/('parent%d.npz'%j))
    yy=154+j*338
    text(32,yy-7,('A1     /     LOWER FLIGHT' if not j else 'A2     /     RETURN FLIGHT'),10,ink,True)
    step=5;w=views[j][2]*step
    inside=np.zeros_like(buff['allID'],bool);inside[(62-30)*12:(62-2)*12,:]=True
    a=~(buff['priorID']>=0)&inside
    recovered=a&(buff['allID']>=0)
    data=dict(oldMiss=int(a.sum()),restored=int(recovered.sum()),sourceMatchWithinPoint01=int(((abs(buff['allZ']-par['allZ'])<.01)&recovered).sum()),rays=[])
    for n,key in enumerate(['prior','prior','all','all','all','rev']):
        ix=buff[key+'ID'];d=buff[key+'Z'];hit=ix>=0
        col=np.zeros((*ix.shape,3),dtype=np.uint8);col[:]=0 if n==0 else 248
        if n==3:
            def idcol(q):
                if q['name']=='Original gallery envelope / wall':return (21,129,153)
                if q['material']=='retained':return (205,143,47)
                if q['material']=='stair':return (165,56,44)
                return (102,105,114)
            col[hit]=np.array([idcol(q) for q in model[3]])[model[2][ix[hit]]]
        elif n==4:
            col[hit]=np.array([26,45,62])+np.clip(d[hit,None]/74,0,1)*[193,181,163]
        else:
            q=model[1][ix[hit]];pts=model[0][q];nv=np.cross(pts[:,1]-pts[:,0],pts[:,2]-pts[:,0])
            lit=.48+.39*abs(nv@np.array([.33,.52,.78]))/np.maximum(1e-9,np.linalg.norm(nv,axis=1))
            col[hit]=np.array([np.array(rgb[:3])**.45 for _,rgb in model[4]])[model[2][ix[hit]]]*lit[:,None]*255
        graphic(cols[n],yy,Image.fromarray(col),w)
    for order,(x,y) in enumerate(([(26,22),(28,7)] if not j else [(4,24),(34,44)])):
        plan(j,y,x,1314,yy+order*158)
    for x,y in ([(26,22),(28,7)] if not j else [(4,24),(10,9),(34.5,38),(34,44)]):
        iy,ix=int((62-y)*12),int(x*12)
        ray={'along':x,'level':y}
        for side,g in [('study',buff),('full',par)]:
            for key in ['prior','all','glass','rev']:
                if key+'ID' not in g:continue
                qid=g[key+'ID'][iy,ix]
                ray[side+key]=(round(g[key+'Z'][iy,ix],3) if qid>=0 else None,name(model if side=='study' else src,qid))
        data['rays'].append(ray)
    info['flight'].append(data)
    print(data['oldMiss'],data['restored'],data['sourceMatchWithinPoint01'],data['rays'][-1])
rule(825)
for x,title,lines in [
(32,'Lower flight   /   The far wall was clipped',['At +22 ft, the old view stopped short of side 15 at 39.72 ft.','At +7 ft, the wall is 39.31 ft away. Both models show these','surfaces. The stair opening and the missing backdrop are','separate conditions. No slab or wall was added.']),
(510,'Return   /   Same projection limit',['Side 4 appears at 41.97 ft at +24 ft and 40.97 ft at +9 ft.','In both runs, the empty pixels change with the ground color.','Full depth restores the faces. Cyan marks the gallery wall,','ochre the retained form and red the stair in the ID pass.']),
(997,'Upper slot   /   Exterior between two returns',['At +38 ft, the view reaches retained geometry 60.82 ft away.','At +44 ft, the center ray misses both ways, even with glass','included in the forward test. The roof profiles stop on either','side. Keep the opening and show only the distant geometry.'])]:
    text(x,849,title,13,blue,True);note(x,871,lines)
text(32,951,'All six columns use the original cut planes at 5 pt per ft. Reverse views keep the same left and right coordinates. Plan slices show the cyan cut and orange sightline. Dimensions refer to sampled rays.',11,gray)
(OUT/'Section-evidence.json').write_text(json.dumps(info,indent=1))
doc.save(OUT/'S015-02-Comparison.pdf',garbage=4,deflate=True)
pg.get_pixmap(matrix=fitz.Matrix(.86,.86)).save(TMP/'diagnosis.png')
