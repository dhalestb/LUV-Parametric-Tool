"""Proofs and evidence from final page renders and native browser assets."""
from finish import *
import html
from math import ceil
def page(pdf,w,h,heading,tag,idx,n):
 pg=pdf.new_page(width=w,height=h);box(pg,0,0,w,h,black)
 text(pg,24,28,heading,17,white,'arialbd')
 text(pg,428,27,tag,10,gray,'arial',w-125)
 text(pg,w-84,28,'%02d     /     %02d'%(idx,n),11,gold,'arialbd')
 line(pg,24,42,w-24,42,gold,.7)
 return pg
def contact():
 pdf=f.open()
 for i,row in enumerate(rows):
  if i%9==0:pg=page(pdf,1600,610,'Design 7     /     The Interface','A   Vector       B   High-resolution raster       C   Rebuilt       D   Partial       E   Fallback',i//9+1,ceil(len(rows)/9))
  x=24+(i%3)*523;y=66+((i//3)%3)*182
  text(pg,x,y,'%02d'%row['number'],11,gold,'arialbd')
  text(pg,x+26,y,row['title'],11,white,'arial',x+456)
  text(pg,x+489,y,row['status'],11,blue if row['status']<'D' else gold,'arialbd')
  pg.insert_image((x,y+7,x+502,y+154),filename='Rendered/%02d.png'%(i+1))
  line(pg,x,y+158,x+503,y+158,(.25,.28,.30),.4)
 pdf.save('Contact-Sheet.pdf',garbage=3,deflate=True)
 for i,pg in enumerate(pdf):pg.get_pixmap(matrix=f.Matrix(.65,.65)).save('Rendered/overview%d.png'%i)
def compare():
 pdf=f.open()
 data=[
 (1,None,'Cover composition','Approved palette proof and reflowed cover. Same original axon, with separate title and credits.'),
 (37,(.08,.32,.298,.66),'Gathering Cluster','Proposal 3 replacement. The design revision changes, so compare content as well as detail.'),
 (19,(.024,.63,.224,.934),'Gathering proto-forms','Linework and rules recovered from the earlier PDF with matching content.'),
 (30,(.25,.485,.47,.82),'Cluster generation','Look for individual wall openings and column lines.'),
 (31,(.41,.48,.63,.815),'Site rules','Ex15 movement review. The earlier 24-image site layout is a different drawing.'),
 (38,(.015,.106,.25,.463),'Próspera overview','Reset lettering. The site rendering is still limited by the published WebP.'),
 (6,(.35,.36,.57,.696),'Two-dimensional rules','Matching coordinates through the rule sequence.'),
 (24,(.598,.294,.885,.729),'Hybrid measures','The table is live text. The models and SOM are retained source pixels.'),
 (44,(.06,.235,.36,.495),'Bay Edge plan','Matched area in the principal plan, excluding the unscaled enlargement.'),
 (45,(.076,.279,.395,.551),'Bay Edge section','Matching studio section and mezzanine cut.'),
 (47,(.12,.27,.453,.55),'Review floor','Matching area of the middle-floor plan.'),
 (48,(.084,.26,.411,.544),'Stair F1','The surrounding section remains visible behind the staircase.')]
 for i,(num,bounds,detail,caption) in enumerate(data):
  if i%2==0:
   pg=page(pdf,1500,824,'Source comparison     /     Design 7','LEFT     Published WebP                                             RIGHT     Master PNG at the corresponding view',i//2+1,len(data)//2)
  r=rows[num-1];n=r['oldNumber'];y=68+383*(i%2)
  text(pg,24,y,'%02d    /    '%num+detail,14,gold,'arialbd')
  text(pg,478,y,caption,11,white,'arial',1440)
  for j,fn in enumerate((asset(n),r['master'])):
   x=24+736*j
   with Image.open(fn) as im:
    if bounds:
     a,b,c,d=bounds
     if j==1 and num>=44:
      a,c=[(10+(q*1584-18)*2/3)/W for q in (a,c)]
      b,d=[(40+(q*792-73)*2/3)/H for q in (b,d)]
     im=im.crop((round(im.width*a),round(im.height*b),round(im.width*c),round(im.height*d)))
    text(pg,x,y+22,('Published    /    '+r['previous'] if not j else 'Master    /    '+r['finalSize']+'    /    '+r['status'])+'      ·      %d × %d px shown'%im.size,10,gray)
    img(pg,im,(x,y+34,x+714,y+348))
  line(pg,24,y+359,1476,y+359,(.2,.25,.28),.6)
 pdf.save('Resolution-Comparisons.pdf',deflate=True,garbage=3)
 for i,pg in enumerate(pdf):pg.get_pixmap(matrix=f.Matrix(.56,.56)).save('Rendered/compare%d.png'%i)
def records():
 verification=rd('verification.json')
 for i,r in enumerate(rows):
  n=r['oldNumber']
  assert r['number']==i+1 and verification[i]['identicalToSingle']
  if n in (20,33,53):
   r['previous']={20:'1648 × 1110',33:'1440 × 864',53:'1920 × 1080'}[n]+' video'
   r['previousRatio']=round(Image.open(r['sourceCopy']).width/Image.open(r['sourceCopy']).height,6)
   r['format']='MP4 / PNG frames'
  if n in (17,18,25):r['format']='SVG / PDF' if n==25 else 'HTML / PDF'
  r['sourceLocated']={'A':'Yes','B':'Yes','C':'Components','D':'Partial','E':'No'}[r['status']]
  r['editable']=r['editable'] or ('Rebuilt labels in restore.py' if r['status']=='D' else 'press.py composition' if r['recomposed'] or r['status']=='C' else 'No matching native editor verified')
  if r['status'] in 'DE':r['original']=r['oldUrl']
  r['revisionCheck']='Supplied replacement' if n in (1,37) else ('Published content only' if r['status'] in 'DE' else 'Matched by comparison with published view')
  if n in (5,8):r['method']='Use high-resolution raster artwork from source PDF'
  if n==2:r['method']='Place PDF and refer the print scale to the preserved graphic bar'
  if n==15:r['limitations']='Native image regions retained. Plan, section and axon are diagrammatic.'
  if n==39:r['limitations']+=' Historical program and parcel assumptions preserved. Not the current site control.'
  if n==34:r['limitations']='Published repeated room-within-volume content retained.'
  if n in (4,6,7,9,10,11):r['limitations']+=' Mixed native raster detail within vector artwork. See placement PPI.'
  r['qa']='Checked print and WebP dimensions, sRGB, PDF render and order. '+{'A':'Vector artwork retained','B':'Native raster','C':'Rebuilt composition','D':'Limited imagery','E':'Fallback only'}[r['status']]
  r['pdfSHA256']=sha(r['masterPDF']);r['recompositionRequired']=r['recomposed']
  if n not in (17,18,20,25,33,53):r['oldSHA256']=sha(asset(n))
  else:r['oldSHA256']=''
  if r['format']=='PDF' and not r['vectorSource']:
   q=f.open(r['sourceCopy'])[r['sourcePage']-1]
   r['sourceSize']+=' / '+', '.join('%d × %d px'%(v['width'],v['height']) for v in q.get_image_info()[:5])
  r['embeddedFonts']=sorted(r['embeddedFonts'])
  for k in ['master','masterPDF','selected','sourceCopy']:r[k]=r[k].replace(chr(92),'/')
  r['printSize']='24.69 × 7.20 in';r['pageSize']='1777.68 × 518.4 pt';r['PNG_PPI']=300
 archive=dict(rows[40]);archive.update(oldNumber=43,id=ident(43),number='→ 41',oldUrl=url(43),previous=previous(43),oldSHA256=sha(asset(43)),title=names[ident(43)],method='Merged into position 41',qa='Archive only. Excluded from totals.',status='Archive')
 wr('Source-Manifest.json',dict(baseline='f0e3350bb2159988e125952c8b5553cacaff0766',originalCount=58,activeCount=57,pagePoints=[W,H],masterPixels=[7407,2160],statusCounts=dict(Counter(r['status'] for r in rows)),archive=[archive],boards=rows))
 with open('Source-Manifest.csv','w',encoding='utf-8-sig',newline='') as out:
  table=csv.DictWriter(out,fieldnames=list(rows[0]));table.writeheader()
  for r in rows+[archive]:table.writerow({k:json.dumps(v,ensure_ascii=False) if type(v) is list else v for k,v in r.items()})
 parts=['''<!doctype html><html lang="en"><meta charset="utf-8"><title>Design 7 · Board register</title>
 <style>body{background:#090b0d;color:#f7f6f5;font:15px/1.45 Arial;margin:32px}h1,b,strong{color:#d6ad4f}a{color:#8ad3e9}th,td{padding:12px;text-align:left;vertical-align:top;border-bottom:1px solid #364449}thead{position:sticky;top:0;background:#171c1f}table{border-collapse:collapse;width:100%}td{min-width:105px}td:nth-child(4),td:nth-child(6){min-width:210px}details{max-width:325px;overflow-wrap:anywhere}img{width:246px;display:block;margin:0 0 8px}summary{cursor:pointer;color:#8ad3e9}</style>
 <h1>Design 7   /   Board register</h1><p>58 published entries · 57 unique boards. Original positions 41 and 43 share one study. Numbers below follow the final edition.</p><p>A · 30 vector originals &nbsp; B · 9 high-resolution rasters &nbsp; C · 7 rebuilt from components &nbsp; D · 7 partial reconstructions &nbsp; E · 4 retained fallbacks</p><p>Open a thumbnail for its master PNG. Select the original source for its path and placement PPI. PPI values are horizontal samples per inch for referenced images and may include clipped placements.</p>
 <table><thead><tr><th>Board</th><th>Previous web</th><th>Source / format</th><th>Revision check</th><th>Export</th><th>Verification / limitations</th><th>Master and full web</th></tr></thead><tbody>''']
 esc=html.escape
 for r in rows:
  t={k:esc(str(v)) for k,v in r.items()};t['thumb']=r['thumbnail'].replace('/design7/','Web/');t['full']=r['web'].replace('/design7/','Web/')
  parts.append('''<tr><td><a href="{master}"><img loading="lazy" src="{thumb}" alt=""></a><b>{number} · {title}</b><br>{section}</td><td>{previous}<br>Original {oldNumber}</td><td>{sourceLocated} · {format}<br>{sourceSize}<details><summary>Source</summary><a href="{sourceCopy}">Local copy</a> · p. {sourcePage}<br>{original}<br>Source PPI {sourcePPI}<br>Placement PPI {placedPPI}</details></td><td>{revisionCheck}<br>{revision}</td><td>{method}</td><td><strong>{status}</strong> · {qa}<br>{limitations}</td><td><a href="{masterPDF}">PDF</a><br><a href="{master}">PNG {finalSize}</a><br><a href="{full}">WebP {webSize}</a></td></tr>'''.format(**t))
 Path('Board-Register.html').write_text(''.join(parts)+'</tbody></table></html>',encoding='utf8')
if __name__=='__main__':
 records();contact();compare()
 print(Counter(r['status'] for r in rows))
