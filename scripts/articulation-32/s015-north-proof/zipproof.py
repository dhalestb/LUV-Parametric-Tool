from pathlib import Path
import zipfile
t=Path("tmp/s015-north-proof");layout=t/'layout';out=t/'review'
target=out/'S015-Northern-Cluster-Editable.zip'
with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED,compresslevel=5) as z:
 for p in [*layout.glob('*.indd'),*layout.glob('*.idml'),*(layout/'Links').glob('*')]:
  z.write(p,'S015/'+p.relative_to(layout).as_posix())
 for p in (out/'Sheets').glob('*'):
  if p.suffix in ['.pdf','.webp','.png']:z.write(p,'Sheets/'+p.name)
 z.writestr('Readme.txt','S015 / Northern Cluster / Linear Edge Gallery / Option C\r\nSeparate presentation proof for review only. No change to geometry, location or source study IDs.\r\nExtract the entire archive before opening. Keep S015/Links alongside the INDD and IDML files. InDesign 2027. Fonts used or referenced include Changeling Neo Regular, Arial Regular and Myriad Pro Regular. Install licensed copies locally. Fonts are not supplied.\r\nSheets contains individual 22 x 11 inch PDFs, 300 ppi print PNGs and 150 ppi WebPs. Print the PDFs at 100 percent.\r\nRead the separate S015-Northern-Cluster-Stair-Comparison.pdf and handoff before review. Exit routes, lift and stair clearances are unresolved. No changes approved.\r\n')
with zipfile.ZipFile(target) as z:
 assert z.testzip() is None and len(z.namelist())==23
 z.extractall(t/'test',members=[h for h in z.namelist()if h.startswith('S015/')])
print(target.stat().st_size)
