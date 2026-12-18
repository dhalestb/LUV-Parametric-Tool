from section_visibility import *
import pymupdf as f
base=Path("tmp/s015-c1")
target=base/"review"
origin=Path("reports/S015-Northern-Cluster-Proof/S015-Northern-Cluster-Boards.pdf")
old=DEFAULT/"History/Before-section-fix"
if not old.exists(): raise FileNotFoundError(old)
files=[origin,old/"S015-C1-Boards.pdf",target/"S015-C1-Boards.pdf"]
doc=f.open()
white=(.97,.97,.96);gold=(.89,.72,.27);secondary=(.69,.74,.77);cyan=(.53,.83,.89);red=(1,.52,.43)
def txt(x,y,s,size=15,c=white,b=False):
 face="Bold" if b else "Body"
 end=x+font[b].text_length(s,fontsize=size)
 assert end<1552,(s,end)
 p.insert_text((x,y),s,fontname=face,fontsize=size,color=c)
def line(a,b,c=secondary,w=.7,d=None):
 p.draw_line(a,b,color=c,width=w,dashes=d)
fonts=['C:/Windows/Fonts/arial.ttf','C:/Windows/Fonts/arialbd.ttf']
font=[f.Font(fontfile=path)for path in fonts]
def sheet(n,title):
 global p
 p=doc.new_page(width=1584,height=792)
 p.draw_rect(p.rect,fill=(0,0,0),color=None)
 for label,path in zip(['Body','Bold'],fonts):p.insert_font(fontname=label,fontfile=path)
 txt(36,46,'NORTHERN CLUSTER',28,gold,True)
 txt(372,46,title,28,white,True)
 txt(1178,43,'S015     /     OPTION C.1b     /     PROVISIONAL     /     0'+str(n),14,secondary)
 line((36,66),(1548,66),(.28,.33,.36))
 line((36,738),(1548,738),(.28,.33,.36))
 txt(36,766,'THE INTERFACE     /     MIAMI INNOVATION EXCHANGE',12,secondary)
 txt(1194,766,'TECHNICAL RECORD     /     F1 SECTION REVIEW',13,gold)
sheet(1,'F1   /   Occupied section')
for i,(path,title,caption1,caption2) in enumerate(zip(files,
 ['Option C    /    Original','Option C.1    /    Before correction','Option C.1    /    Corrected'],
 ['The original stair stands in front of the gallery wall.','A shorter view depth removed part of the wall.','The existing wall is visible through all three flights.'],
 ['The view extended to local Z −55 ft.','Black shows where the renderer found no surface.','Stairs, landings and the section plane stay in place.'])):
 x=36+514*i
 txt(x,100,title,19,gold,True)
 with f.open(path) as source:
  p.show_pdf_page(f.Rect(x,116,x+484,648),source,1,clip=f.Rect(658,123,1142,655))
 txt(x,679,caption1,16,white)
 txt(x,702,caption2,16,secondary)
txt(530,766,'Board 02 crops at matching scale     /     3/16 in = 1 ft at 22 × 11 in',13,secondary)
sheet(2,'F1   /   Where the view stopped')
txt(36,101,'ORIGINAL GALLERY WALL    /    HORIZONTAL SLICE AT +18 FT',17,gold,True)
txt(36,127,'Scene 02   /   Local coordinates in feet   /   Wall only, looking down',15,secondary)
def xy(x,z):
 return (122+x*20,175+(-30-z)*20)
for j in range(0,41,5):
 line(xy(j,-30),xy(j,-56),(.15,.18,.2),.45)
 txt(xy(j,-30)[0]-6,713,str(j),12,secondary)
for z in [-30,-35,-40,-45,-50,-55]:
 line(xy(0,z),xy(40,z),(.15,.18,.2),.45)
 txt(83,xy(0,z)[1]+5,'−'+str(-z),12,secondary)
txt(40,180,"Z",14,secondary,True)
txt(945,713,"X",14,secondary,True)
from shapely.geometry import LineString,box
points=[]
for name,q in source_meshes(DEFAULT/MODEL):
 if name!='Context / 1 Original gallery envelope / wall':continue
 ys=q[:,:,1]
 for tri in q[(ys.min(1)<18)&(ys.max(1)>=18)]:
  pts=[]
  for a,b in zip(tri,np.roll(tri,-1,axis=0)):
   if (a[1]<18)!=(b[1]<18):
    h=a+(b-a)*(18-a[1])/(b[1]-a[1])
    pts.append((float(h[0]),float(h[2])))
  seg=LineString(pts).intersection(box(0,-56,40,-30))
  if seg.is_empty or seg.geom_type!='LineString':continue
  start,end=seg.coords
  line(xy(*start),xy(*end),cyan,2)
  pt=seg.intersection(LineString([(20,-56),(20,-30)]))
  if not pt.is_empty:points.append(pt.y)
wall=max(points)
assert -47.81<wall<-47.78,points
print(points)
for cutoff,color in [(-46,red),(-55,gold)]:
 line(xy(0,cutoff),xy(40,cutoff),color,1.5,"[7 5] 0")
 txt(929,xy(40,cutoff)[1]+5,str(cutoff).replace('-','−'),14,color,True)
line(xy(20,-31),xy(20,wall),white,1.3)
p.draw_circle(xy(20,wall),4,fill=white,color=None)
txt(537,215,'X 20 ft',14,white)
txt(537,237,'View behind F1',14,secondary)
line(xy(20,wall),(612,587),white,.75)
txt(622,592,'Wall face at Z −47.80 ft',15,white,True)
txt(1020,122,'The stair remained in place',21,white,True)
def notes(y,lines):
 for i,s in enumerate(lines):
  txt(1020,y+i*23,s,16,secondary)
notes(159,['The C.1 view cut at Z +11.34 ft. Its rear limit moved','9 ft closer, from −55 ft to −46 ft. At the white point,','the original wall lies 1.80 ft beyond that limit.'])
for y,col,s in [(259,cyan,'Original wall from the coordinated GLB'),(292,red,'C.1 rear limit before correction'),(325,gold,'Option C rear limit')]:
 line((1020,y-5),(1060,y-5),col,2,None if col==cyan else "[7 5] 0")
 txt(1074,y,s,15,white)
txt(1020,384,'What changed in the render',20,white,True)
notes(419,['The corrected renderer keeps every surface behind','the section plane and displays the nearest one.','The wall already faced the viewer and had a material.','The correction uses the original geometry and lighting.'])
txt(1020,543,'Missing model pixels',19,white,True)
for xx,s in [(1020,'VIEW'),(1290,'BEFORE'),(1430,'AFTER')]:txt(xx,578,s,13,gold,True)
for y,title,n in [(607,'Board 02','523,220'),(635,'F1 detail   /   p. 6','368,921'),(663,'F2 detail   /   p. 6','0')]:
 txt(1020,y,title,16);txt(1290,y,n,16);txt(1430,y,'0',16,cyan,True)
txt(1020,704,'Both PDFs were tested against scene 02 at native resolution.',14,secondary)
doc.set_metadata(dict(title='S015 Northern Cluster | F1 section rendering review',subject='Option C.1b provisional | Original, before and after'))
doc.subset_fonts()
doc.save(target/'S015-C1-Rendering-Comparison.pdf',garbage=4,deflate=True)
for n,pg in enumerate(doc):pg.get_pixmap(matrix=f.Matrix(.72,.72)).save(base/f'compare{n+1}.png')
