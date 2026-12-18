const fs=require('fs'),path=require('path'),T=require('three'),{PNG}=require('pngjs'),{out,palette,bounds}=require('../articulation-campus/model.cjs');
const ink=require('./palette.json').colors.map(hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)));
function raster(name, title, building, items, eye, target, perspective = false, width = 1200, frameBounds) {
  const W = width,
    H = Math.round(width * .65),
    im = new PNG({
      width: W,
      height: H
    }),
    depth = new Float32Array(W * H);
  depth.fill(-Infinity);
  for (let i = 0; i < W * H; i++) im.data.set([0,0,0,255], i * 4);
  const back = new T.Vector3(...eye).sub(new T.Vector3(...target)).normalize(),
    right = new T.Vector3(0, 1, 0).cross(back).normalize(),
    up = back.clone().cross(right),
    p0 = new T.Vector3(...(perspective ? eye : target)),
    rgb = {};
  for (const [m, [hex]] of Object.entries(palette)) rgb[m] = hex.slice(1).match(/../g).map(s => parseInt(s, 16));
  let extent = [Infinity, Infinity, -Infinity, -Infinity];
  const proj = (x, y, z) => {
    x -= p0.x;
    y -= p0.y;
    z -= p0.z;
    let a = x * right.x + y * right.y + z * right.z,
      b = -(x * up.x + y * up.y + z * up.z),
      d = x * back.x + y * back.y + z * back.z;
    if (perspective) {
      a /= -d;
      b /= -d;
    }
    return [a, b, d];
  };
  if (!perspective) for (const o of frameBounds ? [null] : items) {
    const {
      lo,
      hi
    } = frameBounds ?? bounds(o.mesh);
    for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) {
      const [a, b] = proj(x, y, z);
      extent = [Math.min(extent[0], a), Math.min(extent[1], b), Math.max(extent[2], a), Math.max(extent[3], b)];
    }
  }
  const scale = perspective ? 635 * W / 1200 : Math.min((W - 72) / (extent[2] - extent[0]), (H - 60) / (extent[3] - extent[1])),
    cx = perspective ? 0 : (extent[0] + extent[2]) * .5,
    cy = perspective ? 0 : (extent[1] + extent[3]) * .5;
  for (const el of items) {
    const {
        positions: p,
        indices
      } = el.mesh,
      n = p.length / 3,
      pp = new Float64Array(p.length),
      color = rgb[el.material] ?? rgb.floor;
    for (let v = 0; v < n; v++) {
      const [a, b, d] = proj(p[3 * v], p[3 * v + 1], p[3 * v + 2]);
      pp.set([(a - cx) * scale + W / 2, (b - cy) * scale + H / 2, d], v * 3);
    }
    for (let k = 0; k < indices.length; k += 3) {
      const i = indices[k] * 3,
        j = indices[k + 1] * 3,
        l = indices[k + 2] * 3;
      if (perspective && Math.max(pp[i + 2], pp[j + 2], pp[l + 2]) > -.16) continue;
      const ax = pp[i],
        ay = pp[i + 1],
        bx = pp[j] - ax,
        by = pp[j + 1] - ay,
        cx = pp[l] - ax,
        cy = pp[l + 1] - ay,
        det = bx * cy - by * cx;
      if (Math.abs(det) < .002) continue;
      const x0 = Math.max(0, Math.floor(ax + Math.min(0, bx, cx))),
        x1 = Math.min(W - 1, Math.ceil(ax + Math.max(0, bx, cx))),
        y0 = Math.max(0, Math.floor(ay + Math.min(0, by, cy))),
        y1 = Math.min(H - 1, Math.ceil(ay + Math.max(0, by, cy)));
      const u = p[j] - p[i],
        v = p[j + 1] - p[i + 1],
        w = p[j + 2] - p[i + 2],
        a = p[l] - p[i],
        b = p[l + 1] - p[i + 1],
        c = p[l + 2] - p[i + 2],
        nx = v * c - w * b,
        ny = w * a - u * c,
        nz = u * b - v * a,
        light = .64 + .34 * Math.abs((nx * -.5 + ny * .82 + nz * .28) / (Math.hypot(nx, ny, nz) || 1));
      const col=/^sector/.test(el.material)?color:el.material==='glass'?ink[2]:title==='Landscape'&&/bed|leaf|garden|plant|soil/.test(el.id)?ink[5]:title==='Structure'&&/shaft|tread|landing|lift|support/.test(el.id)?ink[9]:light>.88?ink[0]:light>.744?ink[1]:ink[8];
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
        const x = xx + .5 - ax,
          y = yy + .5 - ay,
          aa = (x * cy - y * cx) / det,
          bb = (bx * y - by * x) / det;
        if (aa < 0 || bb < 0 || aa + bb > 1) continue;
        const z = perspective ? 1 / ((1 - aa - bb) / pp[i + 2] + aa / pp[j + 2] + bb / pp[l + 2]) : pp[i + 2] + aa * (pp[j + 2] - pp[i + 2]) + bb * (pp[l + 2] - pp[i + 2]);
        const idx = xx + W * yy;
        if (z > depth[idx]) {
          depth[idx] = z;
          im.data[idx * 4] = col[0];
          im.data[idx * 4 + 1] = col[1];
          im.data[idx * 4 + 2] = col[2];
        }
      }
    }
  }
  fs.writeFileSync(path.join(out,name),PNG.sync.write(im));}
module.exports={raster};
