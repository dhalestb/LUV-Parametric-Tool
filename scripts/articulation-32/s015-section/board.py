"""Only Board 02. All annotation copy uses unshaded, unpainted live text frames."""
from art import *
import re,zipfile
import idml
from pathlib import Path
sheet.TMP=TMP/'build';sheet.TMP.mkdir(exist_ok=True)
PKG=TMP/'layout';links=PKG/'Links';links.mkdir(parents=True,exist_ok=True)
styles=sheet.STD['styles'];styles.clear();styles.update(read(HERE.parent/'b2-1/standards-b21.json')['styles'])
styles['Annotation']={**styles['Label'],'color':WHITE}
styles['Ink']={**styles['Label'],'color':INK}
name='S015-02-Occupied-Section'
board=sheet.Sheet('packet',name,'s015-section')
board.dir=PKG
def linked(path,x,y):
    doc=fitz.open(path);pg=doc[0];w,h=pg.rect.width,pg.rect.height
    board.page.show_pdf_page(fitz.Rect(x,y,x+w,y+h),doc,0)
    board.items.append(dict(t='link',kind='pdf',path=path,x=x,y=y,w=w,h=h,nat=(w,h),scale=1.0,off=(0,0),layer='Illustrations'))
    board.links.append(dict(file=path.name,vector=True,placedIn=[w/72,h/72]))
def vec(key,x,y,w,h,draw):
    c=sheet.Canvas(w,h);info=draw(c);c.finish()
    linked(c.save(links/(key+'.pdf')),x,y)
    return info
proof='proof' in sys.argv
info=dict(scalePointsPerFoot=9,views=[],placed=[])
for j,label in enumerate(['Lower','Return','Consultation']):
    f=links/(label+'.png');shutil.copyfile(TMP/f'view{j}.png',f)
    board.image(f,xs[j],102,w=9*views[j][2])
# Keep figure art below the cut contours, with the corresponding tread or room finish at the stated shoe datum.
for j,num,idx,depth in [(0,1,12,.39),(1,2,39,.39),(2,3,None,2.65),(2,4,None,1.15)]:
    if idx is not None:
        st=stairs[idx];pt=np.array([st['x'],st['z']]);a,b,w=views[j]
        x=xs[j]+9*((pt-a)@b);y=elev(st['y'])
    elif num==3:x=xs[j]+9*25.81;y=elev(30.683)
    else:x=xs[j]+9*17.48;y=elev(1.215)
    linked(*person(j,num,x,y,depth,links))
    info['placed'].append(dict(reference=[x,y],scale=1,pagePt=[42,64],tread=idx,depthFt=depth))
for j,label in enumerate(['Lower','Return','Consultation']):
    info['views'].append(vec(label+'-cut',xs[j],102,9*views[j][2],540,lambda c:cuts(c,j)))
info['plan']=vec('F1-plan',36,675,273,73,stairplan)
notes=[]
def legend(c):
    wall(c,box(482,82,499,92));c.rect(580,84,17,5,WHITE)
    c.rect(696,81,4,11,ICE);c.rect(792,82,17,10,'#979D9F')
    # Use a single dashed fold. The two half landings meet at exactly the same x and y.
    c.line([(391.5,109),(391.5,632)],GOLD,.85,[4.5,3])
    for y in (109,632):c.line([(389,y),(391.5,y-2.5),(394,y),(391.5,y+2.5)],None,0,close=True,fill=GOLD)
    for y in [elev(48.3),elev(30.653),elev(1.185)]:
        c.line([(751.5,y),(801,y)],'#B9BEC6',.48,[2,2]);c.line([(903,y),(953,y)],'#B9BEC6',.48,[2,2])
    # True 20 foot bar.
    c.line([(1358,683),(1358,687),(1538,687),(1538,683)],WHITE,.8)
    c.line([(1448,687),(1448,683)],WHITE,.65)
    for col,pts in notes:c.line(pts,col,.52)
def label(x,y,txt,pts=None,dark=False,align=0,style=None):
    style=style or ('Ink' if dark else 'Annotation')
    board.put_text(x,y,txt,style,align=align)
    if pts:notes.append((INK if dark else WHITE,pts))
# Reference labels use plain glyphs, with no stroked text, rectangles or halos.
label(41,212,'Garden',[(41,219),(63,219),(63,305)])
label(158,389,'Fabrication hall',dark=True)
label(314,559,'Lower flight',[(314,545),(312,545),(304,534)],True)
label(418,387,'Return flight',[(418,393),(444,393),(470,448)],True)
label(563,449,'Upper landing',[(563,435),(607,435),(639,362)],True)
label(495,500,'Landing',[(488,496),(430,496),(399,488)],True)
label(495,514,'+16.20 ft',dark=True)
label(852,201,'Roof',align=1)
label(852,363,'Upper gallery',align=1)
label(852,378,'+30.65 ft',align=1,style='Note')
label(852,628,'Ground floor',align=1)
label(852,642,'+1.19 ft',align=1,style='Note')
label(1410,252,'Prototype inspection',[(1402,248),(1296,248),(1219,316)])
label(1451,316,'Garden edge',[(1445,313),(1429,313),(1377,342)])
label(971,596,'Family table',[(971,603),(1046,603),(1094,599)],True)
label(1247,554,'Privacy screen',[(1247,561),(1180,561),(1152,587)],True)
label(36,695,'Up',style='Caption')
for x,txt in [(1358,'0'),(1448,'10'),(1538,'20 ft')]:label(x,701,txt,align=1,style='Caption')
for x,txt in [(506,'Wall at cut'),(604,'Floor and roof'),(708,'Glass at cut'),(816,'Background')]:label(x,91,txt,style='Caption')
vec('Section-keys',0,0,1584,792,legend)
board.title('SOUTHERN CORNER',' - OCCUPIED SECTION')
board.footer()
board.put_text(1548,51.5,'THE INTERFACE     /     SOUTHERN CLUSTER     /     S015','Header',align=2,width=440)
for x,y,s in [(36,91,'SECTION A     /     STAIR F1 UNFOLDED AT THE LANDING     /     1/8 IN = 1 FT'),(953,91,'SECTION B     /     CONSULTATION AND INSPECTION     /     1/8 IN = 1 FT'),(36,661,'STAIR F1 IN PLAN     /     1/8 IN = 1 FT'),(332,661,'ONE STAIR, TWO FLIGHTS'),(953,661,'A SCREENED PLACE TO TALK')]:
    board.put_text(x,y,s,'Label')
board.put_para(332,681,364,'The stair turns 180° above the fabrication benches. The dashed gold line marks where the section unfolds to show both flights up to the inspection gallery.')
board.put_para(953,681,348,'A screen shields the family table from passing visitors. Upstairs, a technician compares the prototype with a sample held in a jig.')
# Text frames sit on the dedicated text layer above every drawing and leader.
board.items.sort(key=lambda item:item['t']=='text')
info['texts']=[it for it in board.items if it['t']=='text']
(TMP/'layout.json').write_text(json.dumps(info,indent=1))
if proof:
    board.finish()
    board.save(TMP/'proof-board.pdf')
else:
    result=board.write()
    assert all(result['report']['checks'].values()),result['report']['checks']
    f=result['idml'];tmp=sheet.TMP/f.name
    with zipfile.ZipFile(f) as orig, zipfile.ZipFile(tmp,'w') as out:
        for entry in orig.infolist():
            raw=orig.read(entry.filename)
            if entry.filename.startswith('Spreads/'):
                raw=re.sub(rb'LinkResourceURI="[^"]*/([^"/]+)"',rb'LinkResourceURI="file:Links/\1"',raw)
            if entry.filename=='Resources/Styles.xml':
                raw=raw.replace(b'<ParagraphStyle Self=',b'<ParagraphStyle ParagraphShadingOn="false" Self=')
            out.writestr(entry.filename,raw,zipfile.ZIP_STORED if entry.filename=='mimetype' else zipfile.ZIP_DEFLATED)
    shutil.copyfile(tmp,f)
    for ext in ('png','pdf','webp'):shutil.copyfile(result[ext],OUT/result[ext].name)
board.page.get_pixmap().save(TMP/'actual.png')
board.page.get_pixmap(matrix=fitz.Matrix(.72,.72)).save(TMP/'fit.png')
for desc,clip in [('turn',(138,330,725,630)),('consult',(1020,520,1270,628)),('inspect',(1090,245,1290,365))]:
    board.page.get_pixmap(matrix=fitz.Matrix(2.35,2.35),clip=clip).save(TMP/(desc+'.png'))
print('live frames',len(info['texts']),'geometry',info['plan'])
