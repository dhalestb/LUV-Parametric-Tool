"""S015 C.1 section integrity. Run from the architectural worktree.

python scripts/articulation-32/s015-c1/section_visibility.py [review directory]
Compares native model-image pixels, without labels, against scene 02 of the
coordinated GLB. There is no far cut in this orthographic elevation.
"""
from pathlib import Path
import json
import struct
import sys
import numpy as np

ROOT = Path(__file__).resolve().parents[3]
if not (ROOT / 'scripts/articulation-32/raster.py').exists():
    ROOT = Path.cwd()
sys.path.insert(0, str(ROOT / 'scripts/articulation-32'))
from raster import raster

DEFAULT = ROOT / 'reports/S015-Northern-Cluster-C1'
MODEL = 'S015-C1-Coordination.glb'
# Left, top, section Z, width and height in local feet, drawing crop in X.
VIEWS = {'section': (-43, 40.5, 11.34, 84, 42, -42, 39),
         'F1': (-5, 41, -4.10, 46, 41, -4, 40),
         'F2': (-44, 41, 9.67, 46, 41, -43, 1)}

def section_mesh(q, name, view, crop):
    """Keep everything behind the cut. X and Y bound the sheet, never depth."""
    _, _, plane, _, _, left, right = VIEWS[view]
    if name.startswith('Context'):
        lo, hi = q.min(axis=1), q.max(axis=1)
        q = q[(lo[:, 0] < right) & (hi[:, 0] > left) &
              (lo[:, 1] < 39.5) & (hi[:, 1] > .65) & (lo[:, 2] < plane)]
    if not len(q):
        return q
    return crop(q, [(0,left,1), (0,right,-1), (1,39.5,-1), (2,plane,-1)])

def source_meshes(model):
    """Read the saved non-indexed, local-metre mesh independently of the section generator."""
    raw = Path(model).read_bytes()
    if raw[:4] != b'glTF' or len(raw) != struct.unpack_from('<I', raw, 8)[0]:
        raise ValueError('Bad GLB length or identifier')
    size = struct.unpack_from('<I', raw, 12)[0]
    scene = json.loads(raw[20:20+size])
    intact = next(s for s in scene['scenes'] if 'intact wall' in s['name'])
    for ni in intact['nodes']:
        node = scene['nodes'][ni]
        if any(k in node for k in ('matrix','translation','scale','rotation','children')):
            raise ValueError('Revalidate the C.1 model coordinate system')
        for prim in scene['meshes'][node['mesh']]['primitives']:
            a = scene['accessors'][prim['attributes']['POSITION']]
            v = scene['bufferViews'][a['bufferView']]
            if ('indices' in prim or a['componentType'] != 5126 or a['type'] != 'VEC3'
                    or v.get('byteStride',12) != 12 or prim.get('mode',4) != 4):
                raise ValueError('Unexpected position encoding')
            offset = 28+size+v.get('byteOffset',0)+a.get('byteOffset',0)
            p = np.frombuffer(raw,'<f4',a['count']*3,offset).reshape(-1,3,3)
            yield node['name'], p.astype(float)/.3048

def reference(model, view, shape):
    """Project complete scene triangles. Test the near cut per fragment, no mesh crop."""
    x, y, cut, w, h, xmin, xmax = VIEWS[view]
    H,W = shape
    if W*h != H*w:
        raise ValueError('Section aspect ratio changed')
    scale = W/w
    pieces = []
    for name,q in source_meshes(model):
        lo,hi=q.min(axis=1),q.max(axis=1)
        sel=(lo[:,0]<xmax)&(hi[:,0]>xmin)&(lo[:,1]<39.5)&(lo[:,2]<cut)
        if name.startswith('Context'):
            sel &= hi[:,1]>.65
        if np.any(sel):
            pieces.append(q[sel])
    p=np.vstack(pieces).reshape(-1,3)
    xy=np.ascontiguousarray(np.column_stack(((p[:,0]-x)*scale,(y-p[:,1])*scale)))
    zbuf=np.full((H,W),1e18)
    who=np.full((H,W),-1,np.int64)
    raster(xy,np.ascontiguousarray(-p[:,2]),np.arange(len(p),dtype=np.int64).reshape(-1,3),
           W,H,zbuf,who,True,-cut)
    xs=x+(np.arange(W)+.5)/scale
    ys=y-(np.arange(H)+.5)/scale
    mask=(xs[None,:]>xmin)&(xs[None,:]<xmax)&(ys[:,None]<=39.5)
    return (who>=0)&mask, zbuf, xs, ys

def assess(model, view, hit, local_z=None):
    from scipy.ndimage import label, find_objects
    expected,dist,xs,ys=reference(model,view,hit.shape)
    missing=expected&~hit
    labels,n=label(missing)
    counts=np.bincount(labels.ravel(),minlength=2)
    k=int(np.argmax(counts[1:]))+1
    nmax=int(counts[k])
    f1=(xs[None,:]>15)&(xs[None,:]<25)&(ys[:,None]>5)&(ys[:,None]<30)
    result=dict(view=view,shape=list(hit.shape),expected=int(expected.sum()),
                missing=int(missing.sum()),largestMissing=nmax,
                missingBehindF1=int((missing&f1).sum()),unexpected=int((hit&~expected).sum()))
    if n:
        row,col=find_objects(labels)[k-1]
        result['largestBoundsFt']=[round(v,3) for v in [xs[col.start],ys[row.stop-1],xs[col.stop-1],ys[row.start]]]
    # A missing wall in both the GLB and the image must not silently pass.
    if view=='section':
        iy,ix=np.argmin(abs(ys-18)),np.argmin(abs(xs-20))
        if not expected[iy,ix] or abs(dist[iy,ix]-47.795)>.04:
            raise ValueError('Recheck the saved wall at local X 20, Y 18 ft')
        result['wallVisibleAtWitness']=bool(hit[iy,ix])
    if local_z is not None:
        sample=expected&hit&f1
        # A pixel centre exactly on a riser edge (e.g. x=17.30) can round to
        # opposite sides in the float32 GLB and the float64 working mesh.
        # Require the same surface depth in its one-pixel neighbourhood.
        rows,cols=np.where(sample & (np.abs(local_z+dist)>.01))
        residual=np.full(len(rows),np.inf)
        for i in (-1,0,1):
            for j in (-1,0,1):
                residual=np.minimum(residual,abs(local_z[rows,cols]+dist[rows+i,cols+j]))
        result['edgeSamples']=len(rows)
        result['depthErrorsBehindF1']=int(np.count_nonzero(residual>.06))
    # Allow isolated raster edge ties between packed float32 and working float64.
    result['pass'] = (result['missing']<=48 and nmax<=6 and result['missingBehindF1']<=4
                      and result.get('wallVisibleAtWitness',True)
                      and result.get('depthErrorsBehindF1',0)==0 and result['unexpected']<=48)
    return result

def require(result):
    if not result['pass']:
        raise RuntimeError('S015 section visibility differs from full model: '+json.dumps(result))
    return result

def check_render(model,view,buffers):
    result=assess(model,view,buffers['hit'],120.-buffers['zb'])
    print(json.dumps(result),flush=True)
    return require(result)

def check_asset(path,view):
    from PIL import Image
    with Image.open(path) as image:
        hit=np.any(np.asarray(image)[:,:,:3]>0,axis=2)
    return require(assess(DEFAULT/MODEL,view,hit))

def embedded(page,view):
    import pymupdf as fitz
    matches=[]
    for entry in page.get_image_info(xrefs=True):
        r=fitz.Rect(entry['bbox'])
        if view=='section':
            target=fitz.Rect(36,110,1170,677)
        else:
            x=52+(482 if view=='F2' else 0)
            target=fitz.Rect(x,148,x+414,517)
        if max(abs(a-b)for a,b in zip(r,target))<.05:
            pix=fitz.Pixmap(page.parent,entry['xref'])
            matches.append(np.frombuffer(pix.samples,np.uint8).reshape(pix.height,pix.width,pix.n))
    if len(matches)!=1:
        raise ValueError(f'{view} expected one registered render')
    return matches[0]

def check_exports(folder,model):
    import pymupdf as fitz
    results={}
    with fitz.open(folder/'S015-C1-Boards.pdf') as boards, fitz.open(folder/'S015-C1-Technical.pdf') as tech:
        if len(boards)!=3 or len(tech)!=10:
            raise ValueError('Check sheet order before accepting these exports')
        for view in VIEWS:
            pixels=embedded(boards[1] if view=='section' else tech[5],view)
            if pixels.shape[:2] != ((2436,4872) if view=='section' else (1845,2070)):
                raise ValueError('Render resolution changed')
            if view=='section':
                with fitz.open(folder/'Sheets/S015-02-Section.pdf') as single:
                    if not np.array_equal(embedded(single[0],view),pixels):
                        raise ValueError('Combined and single section disagree')
            result=assess(model,view,np.any(pixels[:,:,:3]>0,axis=2))
            print(json.dumps(result),flush=True)
            results[view]=require(result)
    return results

if __name__=='__main__':
    folder=Path(sys.argv[1]) if len(sys.argv)>1 else DEFAULT
    check_exports(folder,folder/MODEL if (folder/MODEL).exists() else DEFAULT/MODEL)
