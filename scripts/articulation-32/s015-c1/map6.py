from cmodel import *
def data(y):return pickle.loads((t6/f'p{y}.pkl').read_bytes())
def draw(y,custom=None):
 doc=fitz.open();p=doc.new_page(width=1100,height=810)
 def f(x,z):return 10*(x+60),10*(z+50)
 def paint(poly,c,fill=False,lw=.6):
  shape=p.new_shape()
  for q in sh.get_parts(poly.intersection(box(-59,-49,49,30)).simplify(.02)):
   if q.geom_type!='Polygon':continue
   for r in [q.exterior,*q.interiors]:shape.draw_polyline([f(*a)for a in r.coords])
  shape.finish(fill=fitz.sRGB_to_pdf(c) if fill else None,color=fitz.sRGB_to_pdf(c),width=lw,even_odd=True)
  shape.commit()
 paint((slab if y==30 else floor),0xeef1ed,True)
 if y==30:paint(up,0xd6e8f1,True)
 for x in range(-55,50,5):
  p.draw_line(f(x,-49),f(x,30),color=(.6,.6,.6),width=.24)
  p.insert_text(f(x,-47),str(x),fontsize=10)
  p.insert_text(f(x,28),str(x),fontsize=10)
 for z in range(-45,30,5):
  p.draw_line(f(-59,z),f(49,z),color=(.6,.6,.6),width=.24)
  p.insert_text(f(-59,z),str(z),fontsize=10)
  p.insert_text(f(47,z),str(z),fontsize=10)
 for k,h in data(y).items():
  col=0x1d2533 if k in (1,0,462,463)else 0x009278 if 130<=k<=132 else 0xa3622a if k in [187,188,189,200,201,202,204,205,206]else 0x635a85
  paint(h,col,True,1)
 if custom:custom(p,f,paint)
 else:
  for j in (0,1):
   for h in pads4(j):paint(h,0xe52837,False,1.5)
   for k,h,y0 in steps(j):paint(h,0xe52837)
  if y==1:
   for k,bay in bays.items():
    for n in ['front','rear']:paint(bay[n],0x5575b8)
    p.insert_text(f(*bay['work'].centroid.coords[0]),str(k),fontsize=12,color=(1,.3,0))
   for q in paths[:2]:p.draw_polyline([f(*a)for a in q.coords],width=2,color=(0,.6,.2))
  if y==30:
   for b0 in u['upper']:
    p.draw_polyline([f(*a)for a in X(b0['q'])],width=1.8,color=(0,.6,.2))
 p.get_pixmap().save(t6/f'm{y}.png')
if __name__=='__main__':
 for y in [30,1,16]:draw(y)
