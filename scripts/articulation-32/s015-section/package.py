"""Prepare a portable review layout after InDesign preflight, then extract to test."""
from pathlib import Path
import zipfile
t=Path('tmp/s015-section')
out=Path('public/architectural-articulation/production-3.2/v1/s015-section')
pkg=t/'layout'
n='S015-02-Occupied-Section'
assert 'PASS' in (pkg/'check.txt').read_text(encoding='utf-8-sig')
(pkg/'Readme.txt').write_text("""THE INTERFACE   /   SOUTHERN CORNER   /   S015.1
Board 02   /   Occupied section   /   Separate review copy

Extract the complete Section folder. Open the INDD in InDesign 2027, or open the IDML for interchange. Keep Links beside the layout. Activate Arial Regular and Changeling Neo Regular before editing. Font software is not distributed.

Print at actual size on 22 × 11 inch paper. The 20 ft bar measures 2.5 inches. Both sections and the F1 plan use 1/8 inch per foot.

Text remains editable. Hide the Text layer to inspect the continuous drawing. Keep all annotation frames transparent on this and future boards. Use None for fill and stroke with paragraph shading and effects off. Choose dark type on light surfaces or white on dark surfaces. Move tight labels and use fine leaders.

The four figure PDFs use the supplied registration at full scale with foreground occlusion. The three projected views, three sets of cut profiles, stair plan and drawing keys are separately linked.

Design 7 Revision 002. The projection correction changes the drawing only. The upper slot remains open. The unfolded stair illustrates the existing arrangement. The turn, supports, upper landing, tread 42, independent exits, core selection, N4 clearance, all Centralized grades and all other unconfirmed decisions remain pending.
""",encoding='utf-8-sig')
dest=out/'S015-02-Editable.zip'
with zipfile.ZipFile(dest,'w',zipfile.ZIP_DEFLATED) as z:
    for p in [pkg/(n+'.indd'),pkg/(n+'.idml'),pkg/'Readme.txt',*sorted((pkg/'Links').glob('*'))]:
        z.write(p,'Section/'+p.relative_to(pkg).as_posix())
with zipfile.ZipFile(dest) as z:
    assert z.testzip() is None and len(z.namelist())==15
    z.extractall(t/'test')
print(dest,dest.stat().st_size)
