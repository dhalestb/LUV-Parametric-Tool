from assembly import *
import zipfile,pymupdf as fitz,hashlib
from PIL import Image
work=TMP/'package'
def check():
    pages=[]
    doc=fitz.open(OUT/'sheets/S015-Boards.pdf')
    assert len(doc)==3
    for i,f in enumerate(sorted((OUT/'sheets').glob('S015-0*.pdf'))):
        a=fitz.open(f)
        assert a[0].rect==doc[i].rect==fitz.Rect(0,0,1584,792)
        h=lambda p:hashlib.sha256(p.get_pixmap(dpi=150).samples).hexdigest()
        assert h(a[0])==h(doc[i])
        for ext,size in [('.png',(6600,3300)),('.webp',(3300,1650))]:
            with Image.open(f.with_suffix(ext)) as img:assert img.size==size;img.verify()
        bars=[round(abs(line[1].x-line[2].x),4) for path in a[0].get_drawings() for line in path['items'] if line[0]=='l' and abs(line[1].y-line[2].y)<.001]
        lengths=[[135,36,45],[180],[69]][i]
        assert all(any(abs(l-value)<.01 for l in bars) for value in lengths)
        meta=json.loads(f.with_suffix('.json').read_bytes())
        assert meta['title']['sizePt']==[30] and meta['footer']['rendering'][0][0]=='outline'
        pages.append(dict(sheet=f.stem,raster150SHA256=h(a[0]),scaleBars20ftPt=lengths,print=[6600,3300],web=[3300,1650]))
    (OUT/'evidence/pages.json').write_text(json.dumps(pages,indent=1))
    print(pages)
if __name__=='__main__':
    (work/'Readme.txt').write_text('S015.1 Southern Corner. Extract the entire folder before opening the native layouts or IDML. Keep Links beside the six files. Open the INDD or IDML directly. If native links cannot be found, Open-local.jsx is an optional recovery script for the InDesign Scripts panel. If asked to relink, select the matching file in that folder and search for the others there. Arial and Changeling Neo Regular must be installed. Board headings, captions and credits are live type. Drawing notes are in the linked vector PDFs.')
    (work/'Open-local.jsx').write_bytes((HERE/'Open-local.jsx').read_bytes())
    with zipfile.ZipFile(OUT/'S015-Editable.zip','w',zipfile.ZIP_DEFLATED) as z:
        for f in sorted(work.rglob('*')):
            if f.is_file() and (f.parent.name=='Links' or f.suffix in ('.indd','.idml','.jsx') or f.name=='Readme.txt'):
                z.write(f,'S015/'+f.relative_to(work).as_posix())
    with zipfile.ZipFile(OUT/'S015-Editable.zip') as z:
        assert z.testzip() is None and len(z.namelist())==8+len(list((work/'Links').glob('*')))
        z.extractall(TMP/'extracted-final')
    check()
