"""No rerender of existing approved or review sheets. Keep native placed links together."""
from pathlib import Path
import io,zipfile,shutil,sys,json,re
import pymupdf as fitz
t=Path('tmp/s015-coordination');layout=t/'layout'
v=Path('public/architectural-articulation/production-3.2/v1');out=v/'s015-coordination'
sheets=out/'sheets'
names=['S015-01-Ground-Plan','S015-02-Occupied-Section','S015-03-Sample-Desk']
if 'extract' in sys.argv:
    for i,(base,original,pkg) in enumerate([(v/'s015-section',names[1],'S015-02-Editable.zip'),(v/'s015-1','sheets/S015-03-Handoff','S015-Editable.zip')],1):
        for ext in ['pdf','png','webp']:
            shutil.copyfile(base/(original+'.'+ext),sheets/(names[i]+'.'+ext))
        with zipfile.ZipFile(base/pkg) as bundle:
            data=bundle.read(next(n for n in bundle.namelist() if n.endswith(Path(original).name+'.idml')))
            (layout/(names[i]+'.idml')).write_bytes(data)
            with zipfile.ZipFile(io.BytesIO(data)) as zi:
                spread=zi.read(next(n for n in zi.namelist()if n.startswith('Spreads/')))
                for link in re.findall(r'LinkResourceURI="file:Links/([^"]+)"',spread.decode()):
                    path=next(n for n in bundle.namelist()if n.endswith('/Links/'+link))
                    (layout/'Links'/link).write_bytes(bundle.read(path))
    board=layout/(names[0]+'.idml')
    with zipfile.ZipFile(io.BytesIO(board.read_bytes())) as orig,zipfile.ZipFile(board,'w',zipfile.ZIP_DEFLATED) as z:
        for e in orig.infolist():
            data=orig.read(e.filename)
            if e.filename=='Resources/Styles.xml':data=data.replace(b'<ParagraphStyle Self=',b'<ParagraphStyle ParagraphShadingOn="false" Self=')
            z.writestr(e,data)
    with fitz.open() as doc:
        for n in names:
            with fitz.open(sheets/(n+'.pdf')) as src:doc.insert_pdf(src)
        doc.set_metadata({'title':'S015.1  /  Southern Corner  /  Architectural review'})
        doc.save(sheets/'S015-Boards.pdf',garbage=3,deflate=True)
    print('assembled',names)
else:
    assert 'PASS' in (layout/'check.txt').read_text('utf-8-sig')
    (layout/'Readme.txt').write_text("""S015.1   /   SOUTHERN CORNER   /   DESIGN 7 REVISION 002
Stair coordination review. The model is unchanged.

Extract this folder as a whole. Open each numbered INDD in InDesign 2027 or use the IDML interchange files. Keep Links beside them. Activate Arial Regular and Changeling Neo Regular. InDesign also reported Myriad Pro Regular in preflight. Printed sheet text uses Arial and Changeling Neo. Fonts are not redistributed. Print at 100 percent on 22 × 11 in landscape stock.

01   Ground plan. The large plan uses 3/32 inch per foot. The two small plans use 1/40 and 1/32. The breaks show the cut, dashes show the projection above, and solid arrows start at the entrances.
02   Latest occupied section. Both sections and the stair plan use 1/8 inch per foot.
03   Sample desk. The perspective is unscaled. Refer to the inset bar only for the plan.

Preserve transparent text frames with fill and stroke set to None, no shading or effects. Hide the Text layer to inspect the underlying drawing. The linked drawing keys may include vector scale numerals. Preserve the original proportions of all drawings.

The technical record contains the dimensional tests and proposed adjustments. No bench or hanger changes have been adopted. No approval of stairs, exits or grades is implied.
""",encoding='utf-8-sig')
    files=[layout/(n+'.'+kind) for n in names for kind in ('indd','idml')]+[layout/'Readme.txt',*sorted((layout/'Links').glob('*'))]
    dest=out/'S015-Editable.zip'
    with zipfile.ZipFile(dest,'w',zipfile.ZIP_DEFLATED) as z:
        for f in files:z.write(f,'S015/'+f.relative_to(layout).as_posix())
    with zipfile.ZipFile(dest) as z:
        assert z.testzip() is None
        z.extractall(t/'test')
    print('files',len(files),'bytes',dest.stat().st_size)
