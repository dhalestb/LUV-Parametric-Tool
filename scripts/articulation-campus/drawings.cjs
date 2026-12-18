const fs = require('node:fs'),
  path = require('node:path'),
  T = require('three'),
  {
    PNG
  } = require('pngjs');
const {
    out,
    palette,
    bounds
  } = require('./model.cjs'),
  {
    elements
  } = require('./inspect.cjs');
const drawings = [],
  colors = {
    bio: '#9eb898',
    finance: '#b6a5c3',
    tech: '#78aaa5',
    shop: '#c89f74',
    design: '#bf94a1',
    shared: '#dac88c'
  };
const read = n => JSON.parse(fs.readFileSync(path.join(out, n + '.json'))),
  esc = s => s.replaceAll('&', '&amp;'),
  q = n => Number(n.toFixed(2)),
  pt = p => p.map(q).join(' '),
  shape = (rings, color, edge = 'none', w = .25) => '<path fill-rule="evenodd" fill="' + color + '" stroke="' + edge + '" stroke-width="' + w + '" d="' + rings.map(r => 'M' + r.map(pt).join('L') + 'Z').join('') + '"/>';
function sheet(file, title, building, kind, content, x, z, w, h, scale = true) {
  const margin = 8,
    H = h + 36,
    W = w + 2 * margin,
    txt = (a, b, s, size, fill) => '<text x="' + a + '" y="' + b + '" font-family="Arial,sans-serif" font-size="' + size + '" fill="' + fill + '">' + esc(s) + '</text>';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W / 20 + 'in" height="' + H / 20 + 'in" viewBox="' + [x - margin, z - 17, W, H].join(' ') + '"><title>' + esc(title) + '</title><rect x="' + (x - margin) + '" y="' + (z - 17) + '" width="' + W + '" height="' + H + '" fill="#f8f6ef"/>' + txt(x, z - 6, title, 5, '#263532') + content + txt(x, z + h + 12, (scale ? '1/20 in = 1 ft at 100%  ·  ' : '') + 'Miami Innovation Exchange   /   Production 2B', 3, '#475651') + '</svg>';
  fs.writeFileSync(path.join(out, file), svg);
  drawings.push({
    file,
    title,
    building,
    kind
  });
}
function domains(r) {
  return r.scope ?? [r.ring];
}
function limits(rings) {
  const p = rings.flat(),
    xs = p.map(q => q[0]),
    zs = p.map(q => q[1]),
    x = Math.min(...xs),
    z = Math.min(...zs);
  return [x, z, Math.max(...xs) - x, Math.max(...zs) - z];
}
function slice(items, axis, level, project) {
  let lines = '';
  for (const el of items) {
    const {
        positions: p,
        indices: ix
      } = el.mesh,
      b = bounds(el.mesh);
    if (level < b.lo[axis] || level > b.hi[axis]) continue;
    let d = '';
    for (let i = 0; i < ix.length; i += 3) {
      const h = [];
      for (let j = 0; j < 3; j++) {
        const a = 3 * ix[i + j],
          b = 3 * ix[i + (j + 1) % 3];
        if (p[a + axis] < level === p[b + axis] < level) continue;
        const t = (level - p[a + axis]) / (p[b + axis] - p[a + axis]);
        const point = [0, 1, 2].map(k => p[a + k] + t * (p[b + k] - p[a + k]));
        h.push(project(point));
      }
      if (h.length === 2) d += 'M' + pt(h[0]) + 'L' + pt(h[1]);
    }
    if (d) lines += '<path fill="none" stroke="' + (el.role === 'retained' ? '#9b9b91' : el.material === 'leaf' ? '#52775b' : '#353c39') + '" stroke-width="' + (el.role === 'retained' ? .14 : .23) + '" d="' + d + '"/>';
  }
  return lines;
}
function raster(name, title, building, items, eye, target, perspective = false, width = 1200, frameBounds) {
  const W = width,
    H = Math.round(width * .65),
    im = new PNG({
      width: W,
      height: H
    }),
    depth = new Float32Array(W * H);
  depth.fill(-Infinity);
  for (let i = 0; i < W * H; i++) im.data.set([235, 237, 230, 255], i * 4);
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
      const col = color.map(v => Math.min(255, Math.round(v * light)));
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
  fs.writeFileSync(path.join(out, name), PNG.sync.write(im));
  drawings.push({
    file: name,
    title,
    building,
    kind: perspective ? 'Perspective' : 'Projection'
  });
}
function run() {
  const site = read('Site'),
    bs = ['Northern', 'Southern'].map(read),
    all = bs.map(b => elements(b.file)),
    shared = elements(site.shared.file),
    project = [...all.flat(), ...shared];
  for (const mode of ['Site plan', 'Gold locator', 'Program', 'Circulation and landscape', 'Structure and cores', 'Covered vertical openings']) {
    let body = '';
    for (const b of bs) {
      body += shape([b.polygon], '#e6e1d4', '#aa8644', .7);
      for (const r of b.rooms) {
        if (mode === 'Gold locator') {
          body += shape(domains(r), 'none', '#be9131', .6);
          const p = r.ring[0];
          body += '<text x="' + p[0] + '" y="' + p[1] + '" font-size="2.3">' + r.id.split('-').slice(0, 2).join('-') + '</text>';
          continue;
        }
        if (mode === 'Circulation and landscape') for (const g of r.garden) body += shape(g.rings, g.classification === 'planted' ? '#778e67' : '#c6ac7e', '#625f4c');else if (mode === 'Covered vertical openings') for (const a of r.air ?? []) body += shape(a.rings, '#85b2b0');else if (mode !== 'Structure and cores') for (const d of r.floors.slice(0, 1)) body += shape(d.rings, mode === 'Program' ? colors[r.program] ?? '#bfae89' : '#f8f6ec', '#666b62');
      }
      body += shape(b.schedule.wayRings, '#c9bc9b');
      if (mode === 'Structure and cores' || mode === 'Site plan') body += slice(mode === 'Structure and cores' ? all[bs.indexOf(b)].filter(p => /structure|core|service/.test(p.role)) : all[bs.indexOf(b)], 1, b.datum + 5, p => [p[0], p[2]]);
      if (mode === 'Covered vertical openings') {
        const samples = read(b.name.split(' ')[0] + '-samples'),
          seen = new Set();
        let cells = '';
        for (const [x,, z, height] of samples) {
          const key = x + ',' + z;
          if (height < 16 || seen.has(key)) continue;
          seen.add(key);
          cells += 'M' + (x - 1.5) + ' ' + (z - 1.5) + 'h3v3h-3Z';
        }
        body += '<path fill="#4e9998" d="' + cells + '"/>';
      }
    }
    for (const g of site.layers) body += shape(g.rings, g.classification === 'planted' ? '#8ca77f' : '#c9bc9b');
    const caption = {
      'Covered vertical openings': 'Teal: covered clear height of 16 ft or more, projected from all surveyed floors',
      'Structure and cores': 'Section at entrance level: structure, core and service walls',
      'Circulation and landscape': 'Ochre: pedestrian surfaces   /   green: planted terraces',
      'Program': 'Teal: technology   /   lilac: finance   /   pink: design   /   tan: fabrication   /   green: biotechnology   /   gold: shared or mixed',
      'Gold locator': 'Gold: architectural interventions and inherited site perimeters'
    }[mode];
    if (caption) {
      const [x, z,, h] = limits(bs.map(b => b.polygon));
      body += '<text x="' + x + '" y="' + (z + h + 5) + '" font-family="Arial,sans-serif" font-size="2.5" fill="#374742">' + esc(caption) + '</text>';
    }
    sheet('Campus-' + mode.replaceAll(' ', '-') + '.svg', mode, 'Campus', 'Plan', body, ...limits(bs.map(b => b.polygon)));
  }
  for (const [i, b] of bs.entries()) {
    const name = b.name.split(' ')[0],
      items = all[i],
      ext = limits([b.polygon]),
      levels = [...new Set(b.rooms.flatMap(r => r.floors.map(f => q(f.level))))].sort((a, b) => a - b);
    for (const [j, y] of levels.entries()) {
      const floors = b.rooms.flatMap(r => r.floors.filter(f => Math.abs(f.level - y) < .011));
      const schedule = read('Schedule')[i].schedule.find(f => Math.abs(f.level - y) < .011);
      const reservation = schedule?.corePlan ?? [], inheritedStairs = schedule?.inheritedCorePlan ?? [];
      const body = shape([b.polygon], 'none', '#af873f', .65) + floors.map(f => shape(f.rings, '#e8dfc8')).join('') + b.rooms.flatMap(r => r.garden.filter(g => Math.abs(g.level - y) < .02).map(g => shape(g.rings, g.classification === 'planted' ? '#789574' : '#ccbc9e'))).join('') + inheritedStairs.map(r=>shape(r.rings,'#869080','#535d52',.15)).join('') + reservation.map(r => shape(r.rings, '#c5c5b2', '#717866', .13)).join('') + slice(items, 1, y + 3.6, p => [p[0], p[2]]);
      sheet(name + '-floor-' + j + '.svg', name + ' · floor at ' + y.toFixed(2) + ' ft', name, 'Floor plan', body, ...ext);
    }
    for (const [j, r] of [b.rooms.find(r => r.kind === 'amphitheater'), b.rooms.find(r => r.garden.some(g => g.classification === 'open promenade')), b.rooms[0]].entries()) {
      if (!r) continue;
      const rr = r.garden?.find(g => g.classification === 'open promenade')?.rings?.[0] ?? r.ring;
      const z = rr.reduce((s, p) => s + p[1], 0) / rr.length;
      sheet(name + '-section-' + j + '.svg', name + ' · ' + r.id + ' · Z ' + z.toFixed(1) + ' ft', name, 'Section', slice(items, 2, z, p => [p[0], -p[1]]), ext[0], -67, ext[2], 68);
    }
    const x = ext[0] + ext[2] / 2,
      z = ext[1] + ext[3] / 2;
    raster(name + '-elevation.png', name + ' waterfront elevation', name, items, [x + 400, 20, z], [x, 20, z]);
    for (const [j, p] of [b.paths.find(p => p.length > 12 && p.name.includes('aisle')), b.paths.find(p => p.length > 12 && p.name.includes('terrace ascent')), b.paths.find(p => p.length > 12 && /garden|gallery/.test(p.name))].entries()) {
      if (p) raster(name + '-view-' + j + '.png', p.name, name, items, p.points[0], p.points.at(-1), true);
    }
  }
  raster('Campus-architecture.png', 'Combined architectural axonometric', 'Campus', project.filter(p => !/landscape/.test(p.role)), [1580, 330, -1800], [1200, 15, -2140]);
  raster('Campus-landscape.png', 'Combined architectural and landscape axonometric', 'Campus', project, [1580, 330, -1800], [1200, 15, -2140]);
  fs.writeFileSync(path.join(out, 'Drawings.json'), JSON.stringify(drawings));
  console.log(drawings.length + ' architectural drawings');
}
module.exports = { raster, slice, shape, limits };
if (require.main === module) run();
