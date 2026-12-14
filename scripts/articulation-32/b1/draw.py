from common import *
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
pdfmetrics.registerFont(TTFont('Arial',r'C:/Windows/Fonts/arial.ttf'))
G='#D6AD4F';W='#F7F6F5';M='#B9BEC6';K='#000000'
B=['#073C52','#095775','#0E6F92','#1293C2','#43A9CF','#71BEDA','#9BD5E4',M,W]
ice=B[6]
L=land['strip'];V=land['vehicle'];R=read('Route');D=read('Contours');rules=read('Rules',a)
models={n:old(n) for n in names}
class Page:
 def __init__(self,file,w,h):
  self.c=Canvas(str(file),pagesize=(w,h));self.w=w;self.h=h
 def path(self,lines,col=W,fill=None,lw=.5,close=False,dash=()):
  c=self.c;p=c.beginPath()
  for pts in lines:
   if not len(pts):continue
   p.moveTo(*pts[0])
   for pt in pts[1:]:p.lineTo(*pt)
   if close:p.close()
  c.setLineWidth(lw);c.setDash(list(dash));c.setLineJoin(1)
  if col:c.setStrokeColor(HexColor(col))
  if fill:c.setFillColor(HexColor(fill))
  c.drawPath(p,stroke=int(bool(col)),fill=int(bool(fill)),fillMode=0);c.setDash()
 def box(self,x,y,w,h,fill=K,col=None,lw=.5):
  self.path([[(x,y),(x+w,y),(x+w,y+h),(x,y+h)]],col,fill,lw,True)
 def label(self,x,y,t,size=9,col=W,align=0,bg=False):
  c=self.c;w=pdfmetrics.stringWidth(t,'Arial',size);xp=x-align*w
  if bg:self.box(xp-2,y-2,w+4,size+3)
  c.setFillColor(HexColor(col));c.setFont('Arial',size);c.drawString(xp,y,t)
 def line(self,pts,col=W,lw=.5,dash=()):self.path([pts],col,None,lw,False,dash)
 def dot(self,x,y,r,col):
  self.c.setFillColor(HexColor(col));self.c.circle(x,y,r,fill=1,stroke=0)
 def clip(self,x,y,w,h):
  c=self.c;c.saveState();p=c.beginPath();p.rect(x,y,w,h);c.clipPath(p,stroke=0)
 def end(self):self.c.restoreState()
 def plan(self,x,y,X,Z,scale):
  self.s=72/scale;self.pt=lambda p:(x-(p[1]-Z)*self.s,y-(p[0]-X)*self.s)
 def shape(self,rings,fill=None,col=None,lw=.5,dash=()):
  self.path([[self.pt(v) for v in ring] for ring in rings],col,fill,lw,True,dash)
 def trace(self,q,col=W,lw=.6,dash=()):self.line([self.pt(v) for v in q],col,lw,dash)
 def bar(self,x,y,length):
  z=x+self.s*length;self.line([(x,y+3),(x,y),(z,y),(z,y+3)],W,1)
  self.label(z+5,y-2,str(length)+' ft',8)
 def finish(self):self.c.showPage();self.c.save()
 def call(self,p,x,y,t,color=G,size=8):
  u,v=self.pt(p);self.dot(u,v,1.4,color)
  self.line([(u,v),((x+u)/2,y+2),(x,y+2)],color,.7)
  self.label(x,y,t,size,color,int(x<u),True)
 def saved(self):
  for n in names:
   self.shape([models[n]['polygon']],None,M,.47)
   for layer in rules[n]['plan']:
    if 'performance' in layer['name']:continue
    k=round((layer['top']-.75)/.96)
    self.shape(layer['contours'],B[k],K,.5)
   for obj in D[n]:self.shape(obj['rings'],G,G,.32)
   self.trace(land['attachment'][n]['points'],G,1.65)
 def court(self,guide=True,route=True):
  for k,rings in L['regions'].items():self.shape(rings,B[int(k[1])],K,.55)
  for pocket in L['pockets']:self.shape([pocket['ring']],B[0],G,.8)
  for r in L['ramps']:self.trace(r['points'],M,5*self.s)
  self.shape(land['court']['rainGardens'],B[0],ice,.5)
  self.shape(V['outline'],None,M,.72)
  if guide:self.shape(D['guide'],None,G,.63,(3,2))
  for ring in [R['after'],V['crossings'][1]['ring']]:self.shape([ring],B[0],G,.95)
  for n in names:self.trace(land['attachment'][n]['points'],G,2)
  for run in read('Connections',a).values():
   self.trace([[x,z] for x,y,z in run],ice,6*self.s)
   for i,((x,y,z),(X,Y,Z)) in enumerate(zip(run,run[1:])):
    if y!=Y:
     u,v=self.pt((x,z));p,q=self.pt((run[i-1][0],run[i-1][2]));vec=np.array([q-v,u-p]);vec*=3*self.s/np.linalg.norm(vec)
     self.line([[u,v]-vec,[u,v]+vec],B[0],.55)
  if route:
   self.trace(R['line'],K,2.65);self.trace(R['line'],W,1.25,(4,2))
