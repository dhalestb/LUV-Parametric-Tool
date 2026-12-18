"""Build portable working documents from Fable's editable IDML."""
from pathlib import Path
import json,re,zipfile,shutil,sys
root=Path('public/architectural-articulation')
t=root/'presentation/v1'
d=root/'production-3.2/v1'
out=d/'review'
standards=json.loads(Path('scripts/presentation/standards.json').read_bytes())
standards.pop('windowsRoot')
for f in t.glob('*/*.idml'):
    folder=Path(sys.argv[1])/f.parent.name
    links=folder/'Links'
    links.mkdir(exist_ok=True,parents=True)
    def local(m):
        name=m[1].decode().split('/')[-1]
        src=next(a for a in (out/name,f.parent/'links'/name,d/'illustrations'/name) if a.exists())
        shutil.copyfile(src,links/name)
        return b'LinkResourceURI="file:Links/'+name.encode()+b'"'
    with zipfile.ZipFile(f) as z, zipfile.ZipFile(folder/f.name,'w') as new:
        for i in z.infolist():
            b=z.read(i)
            if i.filename.startswith('Spreads/'):
                b=re.sub(b'LinkResourceURI="([^"]+)"',local,b)
                for scale in (b'0.27272727',b'0.11909091'):
                    b=b.replace(scale,('%.9f'%(float(scale)*4400/5100)).encode())
                b=b.replace(b'Right="4400" Bottom="2200"',b'Right="5100" Bottom="2550"')
            if i.filename.startswith('Stories/'):
                for a,r in [('North to the right, bay below.','-Z left, bay below.'),('looking north to the crossing','toward the crossing'),('At the flush crossing, looking north','Crossing toward Northern'),('looking north','toward Northern'),('1 IN = 40 FT','1 IN = 50 FT'),('Overlap with either polygon','Original strip overlap with polygons'),('291 ft walk','369 ft walk'),('Raised geometry in the vehicle envelope','Raised objects in the clear drive'),('Views, section and axonometric are rendered from the same Stage A model. Illustrations are linked, not embedded: replace a link to change a view.','Model study for review. Vehicle turning, accessibility and structural support remain open.')]:
                    b=b.replace(a.encode(),r.encode())
            new.writestr(i,b)
    (folder/'Specifications.json').write_text(json.dumps(standards,indent=2))
