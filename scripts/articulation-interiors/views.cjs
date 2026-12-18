const fs = require('node:fs'),
  path = require('node:path'),
  T = require('three');
const {
  PNG
} = require('pngjs');
const {
  out,
  previous,
  read,
  meshes,
  save,
  palette
} = require('./project.cjs');
const {
  surveyMesh
} = require('./survey.cjs');
const {
  bounds,
  overlaps
} = require('../articulation-campus/model.cjs');
const {
  raster,
  limits,
  shape
} = require('../articulation-campus/drawings.cjs');
const {
  campus
} = require('./project.cjs');
const rgb = key => {
  const color = palette[key]?.[0] ?? '#cdc6b8';
  return [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
};
const q = n => Number(n.toFixed(2));
const xml = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;');
function perspective(mesh, camera, file, width = 720, detail = false, directory = out) {
  const h = Math.round(width * .61),
    pic = new PNG({
      width,
      height: h
    }),
    eye = new T.Vector3(...camera.eye);
  const forward = new T.Vector3(...camera.at).sub(eye).normalize(),
    side = forward.clone().cross(new T.Vector3(0, 1, 0)).normalize(),
    up = side.clone().cross(forward);
  const colors = mesh.items.map(e => rgb(e.material));
  const ray = new T.Ray(),
    d = ray.direction,
    pt = new T.Vector3();
  const sun = new T.Vector3(-.43, .79, .42).normalize(),
    normal = new T.Vector3(),
    light = new T.Ray();
  function paint(p, depth) {
    const hit = mesh.tree.raycastFirst(ray, T.DoubleSide, .035, 1800);
    if (!hit) {
      const t = Math.max(0, d.y);
      return [202 - 70 * t, 215 - 50 * t, 218 - 20 * t];
    }
    const i = mesh.lookup[hit.faceIndex],
      mat = mesh.items[i].material,
      base = colors[i],
      pos = hit.point;
    normal.copy(hit.face.normal);
    if (normal.dot(d) > 0) normal.negate();
    const facing = Math.max(0, normal.dot(sun)),
      sky = Math.max(0, normal.y);
    light.origin.copy(pos).addScaledVector(normal, .055);
    light.direction.copy(sun);
    const shade = facing > .1 && mesh.tree.raycastFirst(light, T.DoubleSide, .06, 45) ? 0.65 : 1;
    let k = .51 + .15 * sky + facing * .37 * shade + .10 * Math.max(0, -normal.dot(d));
    if (detail && mat !== 'glass') {
      let occlusion = 0;
      for (const dir of [[.63, .74, .24], [-.61, .64, -.42], [.23, .36, -.90], [-.72, .32, .61]]) {
        light.direction.set(...dir);
        if (light.direction.dot(normal) < 0) light.direction.reflect(normal);
        const ao = mesh.tree.raycastFirst(light, T.DoubleSide, .025, 6);
        if (ao) occlusion += 1 - ao.distance / 6;
      }
      k = (k + .09) * (1 - .095 * occlusion);
    }
    if (mat === 'light') k = 1.15;
    if (['ash', 'timber', 'acoustic'].includes(mat)) k += .033 * Math.sin(pos.x * 11 + Math.sin(pos.z * 1.7) + pos.y * .25);
    if (mat === 'terrazzo' || mat === 'resin') k += .018 * Math.sin(pos.x * 25.1 + pos.z * 7.3) * Math.cos(pos.z * 31);
    const result = base.map(v => Math.min(253, v * k + 8));
    if (mat === 'glass' && depth < 3) {
      ray.origin.copy(pos).addScaledVector(d, .08);
      const through = paint(p, depth + 1);
      return result.map((v, j) => v * .24 + through[j] * .76);
    }
    return result;
  }
  const t = Math.tan(35 * Math.PI / 180);
  for (let y = 0; y < h; y++) for (let x = 0; x < width; x++) {
    d.copy(forward).addScaledVector(side, (2 * (x + .5) / width - 1) * t * width / h).addScaledVector(up, (1 - 2 * (y + .5) / h) * t).normalize();
    ray.origin.copy(eye);
    const c = paint(pt, 0),
      j = 4 * (y * width + x);
    pic.data[j] = c[0];
    pic.data[j + 1] = c[1];
    pic.data[j + 2] = c[2];
    pic.data[j + 3] = 255;
  }
  fs.writeFileSync(path.join(directory, file), PNG.sync.write(pic));
}
function sheet(items, r, axis, name, directory = out) {
  const points = r.footprint.flat(),
    xs = points.map(p => p[0]),
    zs = points.map(p => p[1]);
  const box = {
    lo: [Math.min(...xs) - .2, r.level - .6, Math.min(...zs) - .2],
    hi: [Math.max(...xs) + .2, r.level + r.clearHeight + 1.8, Math.max(...zs) + .2]
  };
  const section = axis !== 1;
  let cut = section ? r.camera.eye[axis] : r.level + 3.55;
  const project = p => section ? [p[axis === 2 ? 0 : 2], -p[1]] : [p[0], p[2]];
  const x = box.lo[section && axis === 0 ? 2 : 0],
    w = box.hi[section && axis === 0 ? 2 : 0] - x;
  const y = section ? -box.hi[1] : box.lo[2],
    h = section ? box.hi[1] - box.lo[1] : box.hi[2] - y;
  const paths = [];
  for (const e of items) {
    const b = e.box ??= bounds(e.mesh);
    if (!overlaps(b, box) || cut < b.lo[axis] || cut > b.hi[axis]) continue;
    const m = e.mesh,
      p = m.positions,
      ix = m.indices,
      segments = [];
    for (let i = 0; i < ix.length; i += 3) {
      const hits = [];
      for (let k = 0; k < 3; k++) {
        const a = 3 * ix[i + k],
          b = 3 * ix[i + (k + 1) % 3],
          v = p[a + axis],
          end = p[b + axis];
        if (v < cut === end < cut) continue;
        const t = (cut - v) / (end - v);
        hits.push([0, 1, 2].map(j => p[a + j] + (p[b + j] - p[a + j]) * t));
      }
      if (hits.length !== 2) continue;
      const line = hits.map(project);
      if (line.every(v => v[0] < x) || line.every(v => v[0] > x + w) || line.every(v => v[1] < y) || line.every(v => v[1] > y + h)) continue;
      segments.push('M' + line[0].map(q).join(' ') + 'L' + line[1].map(q).join(' '));
    }
    if (segments.length) paths.push('<path d="' + segments.join('') + '" fill="none" stroke="' + (e.role === 'adapted' ? '#423d37' : e.material === 'glass' ? '#479096' : '#8f6143') + '" stroke-width=".14"/>');
  }
  const top = Math.max(3, Math.min(7, w * .055)),
    margin = Math.max(1, w * .025);
  const meta = section ? 'Section through eye position · ' + (axis === 2 ? 'Z' : 'X') + ' ' + q(cut) + ' ft' : 'Occupied plan · cut ' + q(cut) + ' ft';
  const bg = section ? '' : shape(r.footprint, '#e4ddce', '#b39769', .2);
  const s = '<svg xmlns="http://www.w3.org/2000/svg" width="900" viewBox="' + [x - margin, y - top - margin, w + 2 * margin, h + top + 2 * margin].join(' ') + '"><rect x="' + (x - margin) + '" y="' + (y - top - margin) + '" width="100%" height="100%" fill="#f5f2e9"/><text x="' + x + '" y="' + (y - margin) + '" font-family="Arial" font-size="' + Math.min(w / 58, 2.9) + '">' + xml(r.id + ' · ' + meta) + '</text><svg x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" viewBox="' + [x, y, w, h].join(' ') + '">' + bg + paths.join('') + '</svg></svg>';
  fs.writeFileSync(path.join(directory, name), s);
}
function make(name) {
  const m = read(out, name + '-measure'),
    meta = read(out, name),
    files = [],
    sets = [['original', previous, name + '-original.glb'], ['previous', previous, name + '.glb'], ['final', out, name + '.glb']];
  const add = (file, caption) => files.push({
    file,
    caption,
    building: name
  });
  for (const [stage, dir, filename] of sets) {
    const items = meshes(dir, filename),
      scene = surveyMesh(items);
    for (const r of m.regions) {
      if (!r.camera) throw Error(r.id + ' has no plausible eye position');
      const stem = name + '-' + r.id + '-' + stage,
        coords = r.footprint.flat(),
        extent = limits(r.footprint);
      const axis = extent[2] > extent[3] ? 2 : 0;
      for (const [kind, k] of [['plan', 1], ['section', axis]]) {
        const file = stem + '-' + kind + '.svg';
        sheet(items, r, k, file);
        add(file, r.id + ' · ' + r.title + ' · ' + stage + ' ' + kind);
      }
      const file = stem + '.png';
      perspective(scene, r.camera, file, stage === 'final' ? 800 : 480);
      add(file, r.id + ' · ' + r.title + ' · ' + stage + ' eye-level');
    }
    if (stage === 'final') {
      for (const g of m.gardens) {
        if (!g.camera) continue;
        const file = name + '-' + g.id + '.png';
        perspective(scene, g.camera, file, 800);
        add(file, g.title + ' · ' + g.id + ' · garden eye-level');
      }
    }
    scene.g.dispose();
    console.log(name, stage, 'views complete');
  }
  save(name + '-drawings', files);
}
module.exports = {
  perspective, sheet
};
if (require.main === module) make(process.argv[2]);
