"""Classify the original and the master independently. Run after review.py."""
from press import *
from collections import Counter
import html
import xml.etree.ElementTree as ET
classes=['Fully vector','Mixed vector and raster','High-resolution raster','Low-resolution raster']
def measure(page):
 counts=Counter(k for k,_ in page.get_bboxlog())
 pics=page.get_image_info()
 spans=[r for b in page.get_text('dict',flags=0)['blocks'] for l in b.get('lines',[]) for r in l['spans']]
 return dict(textCharacters=sum(len(r['text'].strip()) for r in spans),textRuns=len(spans),strokes=counts['stroke-path'],fills=counts['fill-path'],images=len(pics),colorSpaces=sorted(set(i['cs-name'] for i in pics)),visibleFonts=sorted(set(r['font'] for r in spans)))
def inspect(row):
 p=Path(row['sourceCopy'])
 if p.suffix.lower()=='.pdf':
  with f.open(p) as doc:a=measure(doc[row['sourcePage']-1])
  if a['textCharacters'] or a['strokes'] or a['fills']>3:return (2 if a['images'] else 1),a
  with f.open(p) as doc:
   dims=[(it['width'],it['height']) for it in doc[row['sourcePage']-1].get_image_info()]
  return (3 if any(w*h>=7407*2160 for w,h in dims) else 4),a
 with Image.open(p) as im:
  return (3 if im.width*im.height>=7407*2160 else 4),dict(images=1,pixels=list(im.size),mode=im.mode,sourceICC=bool(im.info.get('icc_profile')))
def extract():
 for p in Path('Sources/Native').glob('*.html'):
  raw=p.read_text('utf8')
  svg=raw[raw.index('<svg'):raw.index('</svg>')+6]
  # SVG only, excluding the surrounding browser controls and scripts.
  tree=ET.fromstring(svg)
  assert tree.attrib['viewBox']=='0 0 7407 2160'
  assert '<script' not in svg
  p.with_suffix('.svg').write_text(svg,'utf8')
def writecsv(path,rows):
 with open(path,'w',newline='',encoding='utf-8-sig') as out:
  w=csv.DictWriter(out,fieldnames=rows[0].keys());w.writeheader()
  for r in rows:w.writerow({k:json.dumps(v,ensure_ascii=False) if type(v) in [dict,list] else v for k,v in r.items()})
def verify():
 extract()
 archive=rd('Source-Manifest.json')
 native=rd('Native-Sources.json') if Path('Native-Sources.json').exists() else {}
 evidence=[];counts=Counter();masters=Counter()
 proof=Path('Board-Register.html').read_text('utf8')
 pdf=f.open('Hales_Daniel_Design_7_Final_Presentation.pdf')
 assert pdf.xref_get_key(pdf.pdf_catalog(),'OutputIntents')[0]=='array'
 for r in archive['boards']+archive['archive']:
  num=r['number'];cl,src=inspect(r)
  r['sourceClass']=str(cl)+' · '+classes[cl-1]
  r['nativeReferences']=[a['copy'] for a in native.get(str(num),[])]
  if num in [30,31]:r['nativeReferences'].append(r['nativeReferences'][0].replace('.html','.svg'))
  if num==25:r['nativeReferences'].append('Sources/hybrid.svg')
  if num in (30,31):r['editable']='HTML / inline SVG / CSS plus matching PDF'
  if num in (1,30,31,37,43,44,45,46,47,48,49,50,51,53,54,55,56,57) and r['nativeReferences'] and num not in [30,31]:
   r['editable']='Related generator retained, exact PDF used for publication'
  r['sourceEvidence']=src
  idx=40 if num=='→ 41' else num-1
  master=measure(pdf[idx])
  r['masterEvidence']=master
  mc=(2 if master['images'] else 1) if master['textCharacters'] or master['strokes'] or master['fills']>4 else cl
  r['masterClass']=str(mc)+' · '+classes[mc-1]
  if cl in (1,2):assert mc==cl,(num,cl,mc)
  r['pdfSHA256']=sha(r['masterPDF'])
  r['digitalColor']='sRGB ICC in PNG and WebP. PDF has sRGB output intent.'
  for local in [r['master']]+[r[k].replace('/design7/','Web/') for k in ('web','preview','thumbnail')]:
   with Image.open(local) as im:
    assert im.mode=='RGB' and 'srgb' in ImageCms.getProfileDescription(ImageCms.ImageCmsProfile(io.BytesIO(im.info['icc_profile']))).lower()
  if num=='→ 41':continue
  counts[r['sourceClass']]+=1;masters[r['masterClass']]+=1
  proof=proof.replace('<td>'+html.escape(r['previous'])+'<br>Original '+str(r['oldNumber'])+'</td>', '<td>'+html.escape(r['previous'])+'<br>Original '+str(r['oldNumber'])+'<br><br><strong>'+r['sourceClass']+'</strong><br>PDF · '+r['masterClass']+'</td>',1)
  evidence.append(dict(board=num,title=r['title'],sourceClass=r['sourceClass'],masterClass=r['masterClass'],source=r['sourceCopy'],page=r['sourcePage'],format=r['format'],size=r['sourceSize'],sourceText=src.get('textCharacters',0),sourceStrokes=src.get('strokes',0),sourceFills=src.get('fills',0),sourceImages=src['images'],imageColorSpaces=src.get('colorSpaces',src.get('mode')),masterText=master['textCharacters'],masterStrokes=master['strokes'],masterImages=master['images'],masterFonts=master['visibleFonts'],related=r['nativeReferences'],limitations=r['limitations']))
 assert len(evidence)==57
 archive.update(sourceClasses=dict(counts),masterClasses=dict(masters),sourceClassBasis='Count painted PDF content including placed forms. Black canvas and edge masks alone do not qualify. Raster threshold is 15,999,120 source pixels. Movies use their decoded frame size. The earlier 43 is an archived source for the current 41.')
 wr('Source-Manifest.json',archive);writecsv('Source-Manifest.csv',archive['boards']+archive['archive']);writecsv('Vector-Audit.csv',evidence)
 Path('Board-Register.html').write_text(proof,'utf8')
 print(counts,masters)
 print('vectors',[r['board'] for r in evidence if r['sourceClass'].startswith('1')])
 print('colors',sorted(set(name for r in evidence for name in (r['imageColorSpaces'] if isinstance(r['imageColorSpaces'],list) else []) if 'RGB' not in name)))
if __name__=='__main__':verify()
