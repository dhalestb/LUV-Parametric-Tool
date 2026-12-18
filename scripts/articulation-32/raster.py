"""Small z-buffer rasteriser used for every Stage A drawing, so plans, sections, axonometrics and perspectives
all come from the same triangles."""
import numpy as np
try:
    from numba import njit
except ModuleNotFoundError:
    def njit(**kwargs):
        return lambda fn: node_raster

def node_raster(xy,depth,tri,W,H,zbuf,ibuf,near_is_small,dmin,perspective=False):
    import subprocess
    from pathlib import Path
    raw=subprocess.check_output(['node',str(Path(__file__).parent/'review/depth.cjs'),
        *map(str,[W,H,len(depth),dmin,int(perspective),int(not near_is_small)])],
        input=xy.astype('<f8').tobytes()+depth.astype('<f8').tobytes()+tri.astype('<i4').tobytes())
    zbuf[:]=np.frombuffer(raw,'<f8',count=W*H).reshape(H,W)
    ibuf[:]=np.frombuffer(raw,'<i4',offset=W*H*8).reshape(H,W)

@njit(cache=True)
def raster(xy, depth, tri, W, H, zbuf, ibuf, near_is_small, dmin):
    for t in range(tri.shape[0]):
        a = tri[t, 0]; b = tri[t, 1]; c = tri[t, 2]
        x0 = xy[a, 0]; y0 = xy[a, 1]; x1 = xy[b, 0]; y1 = xy[b, 1]; x2 = xy[c, 0]; y2 = xy[c, 1]
        if not (np.isfinite(x0) and np.isfinite(x1) and np.isfinite(x2)): continue
        minx = int(np.floor(min(x0, x1, x2))); maxx = int(np.ceil(max(x0, x1, x2)))
        miny = int(np.floor(min(y0, y1, y2))); maxy = int(np.ceil(max(y0, y1, y2)))
        if maxx < 0 or maxy < 0 or minx >= W or miny >= H: continue
        if minx < 0: minx = 0
        if miny < 0: miny = 0
        if maxx >= W: maxx = W - 1
        if maxy >= H: maxy = H - 1
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-12: continue
        d0 = depth[a]; d1 = depth[b]; d2 = depth[c]
        for py in range(miny, maxy + 1):
            for px in range(minx, maxx + 1):
                fx = px + 0.5; fy = py + 0.5
                w0 = ((y1 - y2) * (fx - x2) + (x2 - x1) * (fy - y2)) / den
                w1 = ((y2 - y0) * (fx - x2) + (x0 - x2) * (fy - y2)) / den
                w2 = 1.0 - w0 - w1
                if w0 < -1e-9 or w1 < -1e-9 or w2 < -1e-9: continue
                d = w0 * d0 + w1 * d1 + w2 * d2
                if near_is_small:
                    if d < dmin: continue
                    if d < zbuf[py, px]:
                        zbuf[py, px] = d; ibuf[py, px] = t
                else:
                    if d > zbuf[py, px]:
                        zbuf[py, px] = d; ibuf[py, px] = t

def topdown(P, T, x0, x1, z0, z1, ppf, ymax=None):
    """Height map with columns along Z (north to the right) and rows along X (bay down). Returns Y and triangle index."""
    W = int((z1 - z0) * ppf); H = int((x1 - x0) * ppf)
    xy = np.stack([(P[:, 2] - z0) * ppf, (P[:, 0] - x0) * ppf], 1)
    idx = np.arange(len(T)); Tt = T
    if ymax is not None:
        keep = P[T, 1].min(1) <= ymax; Tt = T[keep]; idx = idx[keep]
    zb = np.full((H, W), -1e9); ib = np.full((H, W), -1, np.int64)
    y = P[:, 1].copy()
    if ymax is not None: y = np.minimum(y, ymax + 1e-6)
    raster(xy, y, np.ascontiguousarray(Tt, dtype=np.int64), W, H, zb, ib, False, -1e18)
    ib = np.where(ib >= 0, idx[np.clip(ib, 0, None)], -1)
    return zb, ib
