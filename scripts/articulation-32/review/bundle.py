from pathlib import Path
import sys,json,numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import source,glbio
from raster import node_raster
from PIL import Image,ImageDraw
d=source.OUT
out=d/'review'
out.mkdir(exist_ok=True)
read=lambda n:json.loads((d/(n+'.json')).read_bytes())
r=lambda n:json.loads((source.V31/(n+'.json')).read_bytes())
land=read('Landscape')
import zipfile,shutil,pypdfium2 as pdf
from pypdf import PdfReader
work=Path(sys.argv[1]);test=Path(sys.argv[2])
for file in work.glob('*/*.indd'):
    name=file.parent.name
    doc=pdf.PdfDocument(file.with_suffix('.pdf'))
    page=doc[0];w,h=page.get_size()
    assert (w,h)==((1584,792) if name=='packet' else (1296,1296))
    b=PdfReader(file.with_suffix('.pdf')).pages[0].get_contents().get_data()
    assert b'1 Tr' in b and (b'0.3 w' if name=='packet' else b'0.33 w') in b
    shutil.copyfile(file.with_suffix('.pdf'),out/(name+'.pdf'))
    for ppi,ext in [(150,'webp'),(300,'png')]:
        im=page.render(scale=ppi/72-1e-8).to_pil()
        assert im.size==(round(w*ppi/72),round(h*ppi/72))
        im.save(out/(name+'.'+ext),lossless=True,dpi=(ppi,ppi))
    with zipfile.ZipFile(out/(name+'.zip'),'w',compression=zipfile.ZIP_DEFLATED) as z:
        z.write(Path(__file__).with_name('Open-local.jsx'),'Open-local.jsx')
        z.writestr('Readme.txt','Extract the full folder. Open the relative IDML directly. For native INDD, use the InDesign Scripts panel to run Open-local.jsx inside this extracted folder. It binds each placed graphic to this copy of Links, even if the original workstation is online. Save locally after review. Requires Changeling Neo Regular and Arial. No fonts are supplied.')
        for f in file.parent.rglob('*'):
            if f.is_file() and f.suffix.lower() in ['.indd','.idml','.pdf','.png','.json']:
                z.write(f,f.relative_to(file.parent))
    with zipfile.ZipFile(out/(name+'.zip')) as z:
        assert z.testzip() is None
        z.extractall(test/name)
