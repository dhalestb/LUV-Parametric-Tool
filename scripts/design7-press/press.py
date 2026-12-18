"""Design 7. Run from the local package root with its preserved inputs."""
import os,sys,json,io,hashlib,re,math,shutil,csv
from pathlib import Path
from PIL import Image,ImageCms,ImageDraw
import pymupdf as f
Image.MAX_IMAGE_PIXELS=None
f.TOOLS.mupdf_display_warnings(False)
W,H=1777.68,518.4
R=f.Rect
black=(0,0,0);white=(.969,.965,.96);gold=(214/255,173/255,79/255);blue=(.61,.835,.895);gray=(.73,.75,.78)
rd=lambda p:json.loads(Path(p).read_bytes())
def wr(path,data):Path(path).write_text(json.dumps(data,indent=2,ensure_ascii=False),encoding='utf8')
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
D=rd('Checkpoint/presentation-assets/index.json');src=rd('candidates.json')
order=[i for i in range(1,59) if i!=43]
names={x['id']:x['title'] for x in D['boards']}
names.update(dict(zip(['geometry','rules','lobby-proofs','workspace-proofs','video','hybrid-graphic-rules','site-demo','prospera-office-vision'],['Vertical Void Lobby · Geometry','Vertical Void Lobby · Process','Lobby Proto-Forms','Workspace Proofs','Generation Demo','Hybrid Graphic Rules','Site Demo','Próspera · Office Vision'])))
chapters=['Namba Parks Site Study','Geometry & Rules','Prototypes to Clusters','Próspera','Site Plan & Office Life','Fire Access & Egress']
def ident(n):return D['tabOrder'][n-1]
def label(n):return {1:'Namba Parks',37:'Proposal 3 · Gathering Space Cluster',41:'Five workspaces at Próspera',51:'Southern Corner · Occupied Section',52:'Southern Corner · Sample Desk',54:'Southern Corner · Ground Plan'}.get(n,names[ident(n)])
def url(n):
 key=ident(n)
 if n in (15,16):return [x['url'] for x in D[key] if x['typology']=='vertical-void-lobby'][-1]
 return next((x['url'] for x in D['pdfs'] if x['id']==key),{20:'/tutorials/proto-form-demo-45s.mp4',33:'/tutorials/site-demo-proto.mp4',53:'/presentation-assets/prospera-office-vision.mp4'}.get(n,'DOM / '+key))
def asset(n):return Path('Checkpoint/presentation-assets')/Path(url(n)).name if url(n).startswith('/presentation-assets/') else Path('Checkpoint')/Path(url(n)).name
def previous(n):
 if n in (17,18,25):return 'live SVG' if n==25 else 'five linked columns'
 if n in (20,33,53):return 'video'
 return ' × '.join(map(str,Image.open(asset(n)).size))
for sub in ('PNG','PDF','Web/full','Web/preview','Web/thumb','Log','Proof','old','Sources'):Path(sub).mkdir(exist_ok=True,parents=True)
def text(pg,x,y,t,sz=10,clr=white,face='arial',right=None):
 fontpath='C:/Windows/Fonts/'+face+'.ttf'
 font=f.Font(fontfile=fontpath);w=font.text_length(t,fontsize=sz)
 if right and w>right-x:sz*= (right-x)/w
 tw=f.TextWriter(pg.rect)
 tw.append((x,y),t,font=font,fontsize=sz)
 tw.write_text(pg,color=clr)
def line(pg,x,y,u,v,color=gold,sw=.65):pg.draw_line((x,y),(u,v),width=sw,color=color)
def box(pg,x,y,u,v,color):pg.draw_rect((x,y,u,v),fill=color,color=None)
def img(pg,im,dst):
 buf=io.BytesIO();im.convert('RGB').save(buf,'PNG',compress_level=1)
 pg.insert_image(R(dst),stream=buf.getvalue())
def place(pg,a,i,coords,dst):
 pg.show_pdf_page(R(dst),a,i,clip=R(coords),keep_proportion=True)
def crop(pg,a,i,coords,x,y,s=1):
 b=R(coords);place(pg,a,i,b,(x,y,x+b.width*s,y+b.height*s))
def replace(pg,rules):
 todo=[]
 for b in pg.get_text('dict',flags=0)['blocks']:
  for l in b['lines']:
   for s in l['spans']:
    t=s['text']
    for a,k in rules.items():t=t.replace(a,k)
    if t==s['text']:continue
    rec=R(s['bbox']);loc=R(rec);loc.y0+=.25*loc.height;loc.y1-=.2*loc.height
    pg.add_redact_annot(loc,fill=None,cross_out=False)
    todo.append((s,t,rec))
 if todo:
  pg.apply_redactions(images=0,graphics=0)
  for s,t,r in todo:
   x,y=s['origin'];text(pg,x,y,t,s['size'],f.sRGB_to_pdf(s['color']),'arialbd' if 'Bold' in s['font'] else 'arial',r.x1+1)
 return len(todo)
def cover(pg,a):
 # Independently place the original outlined title, live location and credits and the unchanged transparent axon.
 crop(pg,a,0,(44,25,464,72),34,30,1.28)
 crop(pg,a,0,(45,74,235,130),35,94,1.22)
 crop(pg,a,0,(45,738,274,767),35,478,1.04)
 crop(pg,a,0,(1296,738,1540,767),W-286,478,1.04)
 # The cover PDF contains one transparent image. Place its XObject alone to avoid duplicating the title.
 p=a[0];ref,mask=p.get_images()[0][:2]
 im=f.Pixmap(a,ref)
 if mask:im=f.Pixmap(im,f.Pixmap(a,mask))
 pg.insert_image((660,13,1710,487),pixmap=im)
def geometry(pg,src):
 im=Image.open(src).convert('RGB');w,h=im.size
 def cut(a,b,c,d,x,y,u,v):img(pg,im.crop((round(a*w),round(b*h),round(c*w),round(d*h))),(x,y,u,v))
 cut(0,0,.39,.079,5,4,705,57)
 for j in range(3):
  l=17+584*j
  cut(j/3,.080,(j+1)/3,.111,l,55,l+570,75)
  cut((.096,.427,.742)[j],(.365,.215,.162)[j],(.255,.594,.922)[j],(.69,.838,.88)[j],l+11,89,l+555,468)
  cut((j+1)/3-.024,.865,(j+1)/3,.932,l+516,444,l+556,485)
 cut(0,.956,.34,1,7,481,601,511)
def movie(pg,n):
 name,desc,dur={20:('Proto-Form Generation','Gathering, Void-Edge Workspace and Lobby',45),33:('Site Development','Cascaded Workspace, Open Hall and the Miami waterfront',78),53:('Próspera','Office Vision',40)}[n]
 text(pg,33,52,name,32,gold,'arialbd');text(pg,33,79,desc,14,white)
 text(pg,W-224,52,'FILM     /     '+str(dur)+' SEC',13,blue,'arialbd')
 line(pg,33,95,W-33,95)
 for j,t in enumerate([.21,.49,.76]):
  x=33+j*575
  pg.insert_image((x,113,x+562,430),filename='Sources/movie%d-%d.png'%(n,j))
  sec=round(dur*t);text(pg,x,455,'%02d:%02d'%(sec//60,sec%60),12,gold)
 text(pg,33,492,'DESIGN 7      /      THE INTERFACE',9,gray)
def workspace(pg):
 im=Image.open(asset(43));w,h=im.size
 text(pg,32,26,'THE INTERFACE     /     MIAMI INNOVATION EXCHANGE',11,white,'calibrib')
 text(pg,1523,26,'PRÓSPERA    /    WORKSPACE STUDIES',11,gold,'calibrib')
 line(pg,32,38,W-32,38)
 text(pg,31,88,'Five workspaces at Próspera',43,white,'times')
 text(pg,32,118,'At dusk, teams invite visitors to try prototypes and review designs along the waterfront. Labs and offices stay private.',16,gray,'calibri')
 cols=['Biotech & healthcare','Finance & fintech','Technology & software','Manufacturing & robotics','Design studio']
 notes=[['A glass wall separates the lab from','the sample desk where clinicians','show devices to visitors.'],['Advisers meet clients in a central','suite. Analysts keep their screens out','of public view.'],['Developers share desks above the','stepped forum, where visitors try','new software.'],['Open bays give robots room to','move. Fabricators take prototypes to','the south gallery for public trials.'],['Architects compare materials at','shared desks. Visitors review models','with the team by the bay windows.']]
 for j,(x1,x2) in enumerate([(23,200),(212,389),(402,578),(591,767),(780,957)]):
  x=33+j*219;img(pg,im.crop((int(w*x1/980),int(h*91/490),int(w*x2/980),int(h*200/490))),(x,158,x+206,286))
  text(pg,x,315,cols[j],18,white,'times',x+207)
  for l,s in enumerate(notes[j]):text(pg,x,343+l*19,s,13,white,'calibri',x+204)
 line(pg,1140,69,1140,467,gray,.45);text(pg,1160,96,'Client priorities',26,white,'times')
 text(pg,1160,130,'1   LOWEST PRIORITY                5   HIGHEST PRIORITY',10,gold,'calibrib')
 for i,c in enumerate(['Open','Visual','Active','Links','Centrality']):
  x=1340+i*84;text(pg,x,179,c,11,blue,'calibrib');text(pg,x,192,['volume','connection','circulation','between floors',''][i],11,blue,'calibrib',x+79)
 for j,v in enumerate([[2,2,2,2,2],[2,3,2,2,5],[4,5,5,5,4],[5,4,4,2,2],[4,5,4,4,3]]):
  y=230+j*45;line(pg,1160,y-23,1743,y-23,blue,.36);text(pg,1160,y,cols[j],13,white,'calibri')
  for i,value in enumerate(v):
   x=1340+i*84
   for k in range(5):box(pg,x+k*10,y-7,x+8+k*10,y-1,(gold if value==5 else blue) if k<value else (.1,.21,.26))
   text(pg,x+53,y,str(value),12,white,'calibrib')
 line(pg,32,472,W-32,472)
def study(pg,a,i,n):
 q=a[i];scale=2/3
 if n==44:
  # Native sheet is 44 x 22. The full plan prints at 30% of the source size.
  replace(q,{'1/20 inch = 1 foot':'3/200 inch = 1 foot','5 inches':'1.5 inches'})
  crop(pg,a,i,(0,0,3168,1584),11,19,.3)
  text(pg,993,41,'EXCHANGE COURT     /     ENLARGED PLAN',13,gold,'arialbd')
  text(pg,1540,41,'GRAPHIC DETAIL     /     NTS',10,blue)
  line(pg,993,54,1749,54)
  crop(pg,a,i,(937,360,2257,1110),993,66,.57)
  return
 if n in (56,57,58):
  crop(pg,a,i,(28,10,940,120),18,2,.8);crop(pg,a,i,(970,10,1559,53),1285,2,.8)
  crop(pg,a,i,(28,748,820,790),18,486,.71);crop(pg,a,i,(1460,748,1559,790),1684,486,.71)
  if n==56:
   crop(pg,a,i,(38,136,644,741),24,98,.634)
   crop(pg,a,i,(663,136,1030,522),446,96,.99)
   crop(pg,a,i,(1040,168,1547,514),834,105,.9)
   for j,(l,r) in enumerate([(661,954),(957,1245),(1250,1547)]):
    crop(pg,a,i,(l,526,r,685),1340,84+j*132,.80)
   crop(pg,a,i,(661,705,1185,744),834,440,.94)
  else:
   crop(pg,a,i,(39,135,600,699),45,92,.68)
   crop(pg,a,i,(39,704,715,739),23,466,.62)
   crop(pg,a,i,(648,142,1546,307),493,111,.85)
   crop(pg,a,i,(648,312,1546,473),493,292,.85)
   text(pg,1302,132,'EXIT ACCESS',12,gold,'arialbd')
   text(pg,1302,167,'N1   /   N2   /   N3   /   N4' if n==57 else 'S1   /   S2   /   S3   /   S4',22,white)
   text(pg,1302,195,'Schematic routes remain under review.',11,gray)
   line(pg,1302,219,1746,219,blue,.4)
   from textwrap import wrap
   cursor=257
   for a0,b0,a1,b1,txt,*_ in q.get_text('blocks'):
    if 492<b0<696 and a0>644:
     head=txt.lstrip().startswith(('03','04'))
     if head:cursor+=10
     for part in wrap(txt.strip(),81,replace_whitespace=True):
      text(pg,1302,cursor,part,11.6 if head else 10.4,gold if head else white,'arialbd' if head else 'arial',1746)
      cursor+=24 if head else 15
     cursor+=5
   assert cursor<488,cursor
  return
 rules={'1/8 IN = 1 FT':'1/12 IN = 1 FT','1/16 IN = 1 FT':'1/24 IN = 1 FT','3/8 IN = 1 FT':'1/4 IN = 1 FT','1/4 IN = 1 FT':'1/6 IN = 1 FT','1 IN = 170 FT':'1 IN = 255 FT','3/16 IN = 1 FT':'1/8 IN = 1 FT','1 IN = 60 FT':'1 IN = 90 FT','3/32 IN = 1 FT':'1/16 IN = 1 FT','1/40 IN = 1 FT':'1/60 IN = 1 FT','1/32 IN = 1 FT':'1/48 IN = 1 FT'}
 if n==46:rules.pop('1/4 IN = 1 FT')
 if n==55:
  rules={'1 IN = 150 FT':'1 IN = 225 FT','1 in = 8 ft':'1 in = 12 ft','1 in = 32 ft':'1 in = 48 ft','1 IN = 50 FT':'1 IN = 75 FT','Section, 1 in = 12 ft':'Section, 1 in = 18 ft'}
 replace(q,rules)
 crop(pg,a,i,(29,19,838,65),20,4,.77)
 crop(pg,a,i,(920,19,1555,65),1256,7,.78)
 crop(pg,a,i,(25,751,688,789),20,489,.71)
 crop(pg,a,i,(929,757,1556,789),1307,490,.71)
 if n==55:
  crop(pg,a,i,(17,74,1018,757),14,41,scale)
  crop(pg,a,i,(1019,75,1563,757),725,40,scale)
  crop(pg,a,i,(1019,757,1563,762),725,494,scale)
 else:crop(pg,a,i,(18,73,1566,755),10,40,scale)
 det={
 45:('Consultation and review',(200,240,741,582)),
 46:('Studio and mezzanine',(170,130,710,476)),
 47:('Worktables at the waterfront',(352,176,1050,622)),
 48:('Review tables and the shared passage',(820,395,1439,651)),
 49:('Stair F1 and the landing',(80,133,602,635)),
 50:('The inspection gallery',(488,140,1140,574)),
 51:('Stair F1 at the turn',(107,213,715,609)),
 52:('At the sample desk',(691,138,1270,586)),
 54:('Fabrication and review',(262,207,821,570)),
 55:('The terrace crossing',(1024,132,1548,394))}[n]
 x=1114 if n==55 else 1082
 text(pg,x,63,det[0],16,gold,'arialbd')
 text(pg,1560,62,'ENLARGED DETAIL    /    NTS',10,gray)
 line(pg,x,75,W-30,75,gray,.35)
 # Extract a clean detail from the original image layer where possible.
 rec=R(det[1]);target=R(x,87,W-30,486)
 for r in q.get_image_info(xrefs=True):
  b=R(r['bbox'])
  if b.contains(rec) and r['xref'] and r['transform'][0]>0 and r['transform'][3]>0:
   im=Image.open(io.BytesIO(a.extract_image(r['xref'])['image']))
   cut=im.crop((int((rec.x0-b.x0)*im.width/b.width),int((rec.y0-b.y0)*im.height/b.height),int((rec.x1-b.x0)*im.width/b.width),int((rec.y1-b.y0)*im.height/b.height)))
   if cut.width>700:img(pg,cut,target);return
 place(pg,a,i,rec,target)
def build(n):
 no=order.index(n)+1;name='%02d'%no
 num={1:12,14:13,16:39,19:14,23:15,30:16,31:18,34:20,37:23,44:24,55:25,56:26,57:27,58:28,45:29,46:30,47:31,48:32,49:33,50:34,51:35,52:36,54:37}.get(n,n-2 if 2<=n<=13 else None)
 orig=str(asset(n));file=Path(orig);i=0;extra='';cat='B';method='Downsample or place native raster';rev='Published manifest';edit=''
 if num!=None:
  _,orig,i,file=src[num];file=Path(file.replace(chr(92),'/'))
  if num<12 or num==39:rev='Git backup ed9817e · same board ID or active typology record'
  else:rev=Path(orig).stem
  if file.suffix=='.pdf':cat='A';method='Place original PDF at uniform scale'
 if n in (17,18,25):
  orig={17:'src/components/PresentationBoards.tsx',18:'src/components/WorkspaceProofBoard.tsx',25:'src/components/hybrid/drawHybridRules.ts'}[n];file=Path('Sources/live%d.pdf'%n);cat='C';method='Print the live HTML or SVG composition in Chromium';edit=orig
  if n==18:extra='Saved slots 1 and 5 share the published Undulating Workspace file. Both retained.'
  if n==25:extra='Five saved 1000 × 300 source strips. Diagram paths and text preserved.'
 if n==1:method='Reflow original vector title and credits with original 5900 × 2750 axon';rev='Approved cover · supplied PDF and 6600 × 3300 proof';extra='Credits follow supplied cover spelling.'
 if n==15:method='Separate registered plan, section and axon from native 9900 px export'
 if n==31:extra='Published layout matches Ex15 movement review. Earlier 24-image rule sheet differs.'
 if n==37:rev='Approved Gathering Cluster replacement · one page'
 if n in [45,46,47]:rev='Bay Edge Studio · published N072 B2.2'
 if n in [48,49,50]:rev='Northern Cluster · published S015 C.1'
 if n in [51,52,54]:rev='Southern Corner · published S015';extra='Manifest called this Internal. No Capital Desk substitution or relocation.'
 if n in [44,55,56,57,58]:extra='Historical study. Registration, north, clearance and exit proposals retain their source status.'
 if n>=44 and n!=53:method='Recompose PDF regions and update affected printed scales'
 if n in [21,24,26,27,28,29,36,38,39,40,42]:
  cat='E';method='Preserve native image in PDF and sample only for uniform delivery'
  extra='Missing matching editable or larger original. Native detail limited to '+previous(n)+'.'
  if n==36:extra+=' Workspace example depicts different masses.'
 if n in [24,27,28,29,38,39,42]:
  cat='D';method='Rebuild text and rules, preserve original image regions'
  extra='Reconstructed typography from published copy. Illustrations limited to the '+previous(n)+' source. No new render.'
 if n in [20,33,53]:
  orig=url(n);file=Path('Sources/movie%d-0.png'%n);cat='C';method='Three authentic frames at 21%, 49%, 76% and live text';extra='Film on web. Static sequence in PDF.'
 if n==41:
  orig=url(43);file=asset(43);cat='C';method='Recompose five native images, live type and client priority table';extra='Published entries 41 and 43 match. Higher resolution 43 supplies the imagery.'
 pdf=f.open();pg=pdf.new_page(width=W,height=H);box(pg,0,0,W,H,black)
 dims='';ppi=[];vectors=False;coords='';fonts=[];a=None
 if file.suffix.lower()=='.pdf':
  a=f.open(file);q=a[i];coords='%.3f × %.3f pt'%(q.rect.width,q.rect.height);dims=coords
  fonts=list(set(t[3] for t in q.get_fonts() if t[1]!='n/a'))
  ppi=[round(im['width']*72/max(.01,im['bbox'][2]-im['bbox'][0]),1) for im in q.get_image_info() if im['width']>5]
  vectors=any(kind in ('fill-path','stroke-path','fill-text','stroke-text') for kind,_ in q.get_bboxlog() if kind!='fill-path') or len(q.get_text())>0
  if n==1:cover(pg,a)
  elif n>=44:study(pg,a,i,n)
  else:
   if n==2:replace(q,{'1/128” Scale':'See bar'})
   place(pg,a,i,q.rect,(0,0,W,H))
  if cat=='A' and not vectors:
   cat='B';extra+=' PDF contains raster artwork.'
 else:
  im=Image.open(file);dims='%d × %d px'%im.size
  if cat=='D':
   from restore import rebuild
   rebuild(pg,im,n)
  elif n==15:geometry(pg,file)
  elif n==41:workspace(pg)
  elif n in (20,33,53):movie(pg,n)
  elif file.suffix.lower() in ('.jpg','.jpeg','.png'):pg.insert_image(pg.rect,filename=str(file))
  else:img(pg,im,pg.rect)
 pdf.set_metadata({'title':label(n),'subject':'Design 7   /   '+chapters[next(j for j,v in enumerate(D['tabGroups']) if ident(n) in v)]})
 out=Path('PDF',name+'.pdf')
 from profile_rgb import tag
 tag(pdf)
 pdf.save(out,garbage=3,deflate=True,deflate_images=True,deflate_fonts=True)
 pdf.close()
 if a:a.close()
 pdf=f.open(out);pg=pdf[0]
 imeta=pg.get_image_info()
 actual=[round(im['width']*72/max(.01,im['bbox'][2]-im['bbox'][0]),1) for im in imeta if im['width']>5]
 pix=pg.get_pixmap(dpi=300,alpha=False)
 im=Image.frombytes('RGB',(pix.width,pix.height),pix.samples);del pix
 assert im.width in (7407,7408) and im.height in (2160,2161),im.size
 im=im.crop((0,0,7407,2160))
 icc=ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()
 png=Path('PNG',name+'.png');im.save(png,dpi=(300,300),icc_profile=icc,compress_level=4)
 for tier,width,quality in [('full',7407,96),('preview',2560,91),('thumb',500,85)]:
  pth=Path('Web',tier,name+'.webp')
  view=im if width==7407 else im.resize((width,round(width*2160/7407)),Image.Resampling.LANCZOS)
  view.save(pth,'WEBP',quality=quality,method=4,icc_profile=icc)
 im.resize((1240,362),Image.Resampling.LANCZOS).save('Proof/'+name+'.png')
 check=Image.open('Web/full/'+name+'.webp');check.load();assert check.size==im.size
 meta=Image.open(png);assert meta.size==im.size and abs(meta.info['dpi'][0]-300)<.01
 row=dict(number=no,title=label(n),section=chapters[next(j for j,v in enumerate(D['tabGroups']) if ident(n) in v)],oldNumber=n,id=ident(n),oldUrl=url(n),previous=previous(n),previousRatio=round(Image.open(asset(n)).width/Image.open(asset(n)).height,5) if previous(n)[0].isdigit() else 'dynamic',original=orig,sourceCopy=str(file),sourceSHA256=sha(file),sourcePage=i+1,format=file.suffix[1:].upper(),sourceSize=dims,pagePoints=coords,sourcePPI=ppi,placedPPI=actual,vectorSource=vectors,embeddedFonts=fonts,editable=edit,revision=rev,selected=str(file),method=method,recomposed=n in [1,15,41] or n>=44 and n!=53,finalSize='7407 × 2160',master=str(png),masterPDF=str(out),web='/design7/full/'+name+'.webp',preview='/design7/preview/'+name+'.webp',thumbnail='/design7/thumb/'+name+'.webp',webSize='7407 × 2160',status=cat,qa='PNG + full WebP decoded, 300 ppi PNG, sRGB',limitations=extra,webSHA256=sha('Web/full/'+name+'.webp'),pngSHA256=sha(png))
 wr('Log/'+name+'.json',row)
 return no,n,cat
def worker(n):
 import traceback
 try:return build(n)
 except Exception:
  Path('Log/failed-%s.txt'%n).write_text(traceback.format_exc());return 'fail',n,traceback.format_exc()[-340:]
if __name__=='__main__':
 import multiprocessing
 args=[int(x) for x in sys.argv[1:]] or order
 with multiprocessing.Pool(3,maxtasksperchild=3) as pool:
  for row in pool.imap_unordered(worker,args):print(row,flush=True)
