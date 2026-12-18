const fs = require('node:fs'),
  path = require('node:path');
const {
  base,
  digest
} = require('../articulation-refinement-solids.cjs');
const {
    out: old,
    writeGlb,
    palette
  } = require('../articulation-campus/model.cjs'),
  {
    elements
  } = require('../articulation-campus/inspect.cjs');
const {
    shape,
    slice,
    raster,
    limits
  } = require('../articulation-campus/drawings.cjs'),
  {
    verifyRoutes
  } = require('../articulation-campus/validation.cjs');
const {
  obj
} = require('./build.cjs');
const out = path.join(base, 'production-2b1/v1'),
  dir = path.relative(old, out),
  load = (where, n) => JSON.parse(fs.readFileSync(path.join(where, n + '.json')));
const priorSite = load(old, 'Site'),
  bs = ['Northern', 'Southern'].map(n => load(out, n));
const final = bs.map(b => elements(path.join(dir, b.file))),
  court = elements(priorSite.shared.file);
const files = [],
  series = [],
  versions = ['final', 'original', '2b', 'removed', 'retained', 'adapted'];
function png(id, caption, building, items, eye, at, perspective = false) {
  if (!items.length) return;
  const rings = bs.filter(b => building === 'Both' || b.name === building).map(b => b.polygon),
    [x, z, w, h] = limits(rings);
  raster(path.join(dir, id + '.png'), caption, building, items, eye, at, perspective, 1920, {
    lo: [x, 0, z],
    hi: [x + w, 61, z + h]
  });
  files.push({
    file: id + '.png',
    caption,
    building
  });
}
function svg(id, caption, rings, body) {
  const [x, y, w, h] = limits(rings),
    margin = 10;
  const source = '<svg xmlns="http://www.w3.org/2000/svg" width="' + (w + 2 * margin) / 20 + 'in" height="' + (h + 31) / 20 + 'in" viewBox="' + [x - margin, y - 21, w + 2 * margin, h + 31].join(' ') + '"><title>' + caption + '</title><rect x="' + (x - margin) + '" y="' + (y - 21) + '" width="' + (w + 2 * margin) + '" height="' + (h + 31) + '" fill="#f4f1e8"/><text x="' + x + '" y="' + (y - 7) + '" font-family="Arial" font-size="5" fill="#28413e">' + caption + '</text>' + body + '</svg>';
  fs.writeFileSync(path.join(out, id + '.svg'), source);
  files.push({
    file: id + '.svg',
    caption
  });
}
const siteEye = [1580, 330, -1800],
  siteTarget = [1200, 15, -2140],
  projects = final.flat();
const all = [...final.flatMap((items, i) => items.map(e => ({
  ...e,
  id: bs[i].name + '/' + e.id,
  space: bs[i].name + '/' + e.space
}))), ...court];
const combined = writeGlb('Campus', all, {
  generator: 'The Interface / Production 2B.1',
  source: bs.map(v => v.sourceGeometry)
}, out);
const landscape = e => ['walk', 'soil', 'leaf', 'canopy', 'membrane'].includes(e.material) || e.id.includes('terrace seat');
writeGlb('Architecture', projects.filter(e => !landscape(e)), {
  generator: 'The Interface / Production 2B.1'
}, out);
obj('Campus', all);
const site = {
    shared: priorSite.shared
  },
  buildings = [];
for (const [i, b] of bs.entries()) {
  const name = b.name,
    e = final[i],
    original = elements(path.join(dir, name + '-original.glb')),
    previous = elements(name + '.glb');
  const [x, z, w, h] = limits([b.polygon]),
    target = [x + w / 2, 15, z + h / 2],
    eye = [target[0] + 210, 195, target[2] + 135];
  const models = {
    final: b.file,
    original: name + '-original.glb',
    '2b': name + '.glb',
    removed: name + '-difference.glb',
    retained: name + '-retained.glb',
    adapted: name + '-adapted.glb'
  };
  const assets = Object.fromEntries(versions.map(v => {
    const directory = v === '2b' ? old : out,
      file = models[v];
    return [v, {
      file: path.relative(old, path.join(directory, file)).replaceAll('\\', '/'),
      sha256: digest(fs.readFileSync(path.join(directory, file)))
    }];
  }));
  buildings.push({
    name,
    assets,
    polygon: b.polygon,
    scale: b.scale,
    rooms: [],
    source: b.sourceGeometry,
    components: b.sourceCount,
    adapted: b.ledger.filter(e => e.operations.length).length,
    triangles: b.triangles
  });
  for (const [tag, items] of [['original', original], ['2b', previous], ['final', e]]) png(name + '-' + tag, name + ' · ' + tag, name, items, eye, target);
  const review = elements(path.join(dir, name + '-pieces.glb')).map(p => ({
    ...p,
    material: {
      adapted: 'timber',
      reconstructed: 'steel',
      added: 'leaf',
      retained: 'retained'
    }[p.role] ?? p.material
  }));
  png(name + '-operations', name + ' · retained mineral, adapted timber, reconstructed steel, added green', name, review, eye, target);
  const d = load(out, name + '-measure'),
    levels = [...new Set(b.surfaces.filter(s => !s.category.includes('performance')).map(s => s.level))].sort((a, b) => a - b);
  for (const [j, y] of levels.entries()) {
    const layer = b.surfaces.filter(s => Math.abs(s.level - y) < .1).map(s => shape(s.rings, s.category.includes('exterior') ? '#8da88a' : s.category.includes('protected') ? '#c2cdd1' : '#decfb0')).join('');
    svg(name + '-floor-' + j, name + ' · floor at ' + y.toFixed(2) + ' ft', [b.polygon], layer + slice(e, 1, y + 3.5, p => [p[0], p[2]]) + shape([b.polygon], 'none', '#af853a', .5));
  }
  const types = ['vertical-walls', 'linear-edge-gallery', i ? 'vertical-void-lobby' : 'room-within-volume', 'flat-deep-plan-plate'];
  for (const [j, type] of types.entries()) {
    if (!b.members.some(m => m.typology === type)) continue;
    const room = b.paths.filter(p => p.space === type && p.points.length > 1).sort((p, q) => q.length - p.length)[0];
    const at = !i && type === 'room-within-volume' ? -1902 : room?.points[Math.floor(room.points.length / 2)]?.[2] ?? target[2];
    svg(name + '-section-' + j, name + ' · ' + type + ' · section at Z ' + at.toFixed(1) + ' ft', [[[x, -66], [x + w, 1]]], slice(e, 2, at, p => [p[0], -p[1]]));
  }
  const routeSvg = b.paths.filter(p => p.length > 0).map(p => '<polyline fill="none" stroke="' + (p.kind === 'stair' ? '#ba713c' : '#367b77') + '" stroke-width=".7" points="' + p.points.map(v => v[0].toFixed(2) + ',' + v[2].toFixed(2)).join(' ') + '"/>').join('');
  svg(name + '-gardens', name + ' · terraces, elevated galleries and tested walking segments', [b.polygon], shape([b.polygon], '#e1ddd0') + b.surfaces.filter(s => /terrace|exterior/.test(s.category)).map(s => shape(s.rings, '#99b299', '#748e71', .18)).join('') + routeSvg);
  const gold = b.volumeAudit.filter(r => r.selected || r.id.includes('recovery')).map(r => shape(r.scope, 'none', '#a57d28', 1.25)).join('');
  svg(name + '-studies', name + ' · gold study boundaries on the architectural plan', [b.polygon], slice(e, 1, 4, p => [p[0], p[2]]) + gold);
  const offered = b.paths.filter(p => p.length >= 6);
  const pick = test => offered.filter(test).sort((p, q) => Number(q.complete) - Number(p.complete) || q.length - p.length)[0];
  const choices = [['Interior', pick(p => i ? p.name.includes('robotics work cell') || p.name.includes('interior circulation aisle') : p.name.includes('N001 to N008') || p.name.includes('Technology and collaborative'))], ['Room', pick(p => p.name.includes('Suspended room'))], ['Room approach', pick(p => p.name.includes('hall stair'))], ['Terrace', pick(p => p.name.includes('garden ascent'))], ['Gallery', pick(p => p.name.includes('Upper landscaped'))], ['Stair', pick(p => p.kind === 'stair' && p.space === 'linear-edge-gallery')], ['Arrival', pick(p => p.name.includes('Exchange court to source'))]];
  for (const [tag, route] of choices) {
    if (!route) continue;
    const code = tag.startsWith('Room') ? 'D' : tag === 'Terrace' ? 'E' : tag === 'Gallery' ? 'F' : i ? 'C' : 'B';
    series.push({
      ...route,
      name: code + ' · ' + name + ' · ' + tag + ' · ' + route.length.toFixed(1) + ' ft',
      originalRoute: route.name,
      building: name
    });
    const pts = route.points,
      start = pts[0],
      at = pts.find(p => Math.hypot(p[0] - start[0], p[2] - start[2]) > 7) ?? pts.at(-1);
    png(name + '-inside-' + tag, route.name, name, e, start, at, true);
  }
  png(name + '-elevation', name + ' · bay elevation', name, e, [target[0] + 400, 20, target[2]], target);
}
const threshold = bs.map(b => b.paths.find(p => p.name.includes('Exchange court to source')));
const connected = threshold.every(p => p?.complete) && priorSite.route.complete;
const composed = connected ? [...threshold[0].points.slice().reverse(), ...priorSite.route.points, ...threshold[1].points] : priorSite.route.points;
const siteWalk = verifyRoutes(all, [{
  ...priorSite.route,
  points: composed.filter((p, i) => !i || Math.hypot(...p.map((v, k) => v - composed[i - 1][k])) > .02)
}])[0];
if (siteWalk.length >= 6) series.push({
  ...siteWalk,
  name: 'G · Exchange court and both arrivals · ' + siteWalk.length.toFixed(1) + ' ft',
  building: 'Both'
});
series.unshift(...priorSite.aerial.map((r, i) => ({
  ...r,
  name: i ? 'G · Waterfront panorama' : 'A · Exterior aerial approach',
  building: 'Both'
})));
const domains = bs.map(b => b.polygon);
const studyRings = bs.flatMap(b => b.volumeAudit.filter(v => v.selected || v.id.includes('recovery')).map(r => r.scope));
svg('Campus-ground', 'Miami waterfront · ground plan and five study boundaries · 1/20 in = 1 ft', domains, domains.map(r => shape([r], '#e7e2d7')).join('') + slice(all, 1, 4, p => [p[0], p[2]]) + studyRings.map(r => shape(r, 'none', '#af832e', 1.35)).join(''));
for (const [v, set] of [['final', all], ['original', bs.flatMap(b => elements(path.join(dir, b.name + '-original.glb')))], ['2b', [...bs.flatMap(b => elements(b.name + '.glb')), ...court]]]) png('Campus-' + v, 'Both Miami clusters · ' + v, 'Both', set, siteEye, siteTarget);
async function complete() {
  const {
      NodeIO,
      Document
    } = require('@gltf-transform/core'),
    {
      mergeDocuments,
      unpartition
    } = require('@gltf-transform/functions'),
    {
      ALL_EXTENSIONS
    } = require('@gltf-transform/extensions');
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS),
    target = await io.read(path.join(out, 'Campus.glb')),
    context = await io.read(path.join(base, '../samples/miami-waterfront.glb'));
  const scene = target.getRoot().listScenes()[0],
    other = context.getRoot().listScenes()[0],
    map = mergeDocuments(target, context),
    copy = map.get(other);
  const scale = .3048 * bs[0].scale,
    root = target.createNode('Miami waterfront context').setScale([scale, scale, scale]);
  scene.addChild(root);
  for (const child of [...copy.listChildren()]) root.addChild(child);
  copy.dispose();
  target.getRoot().setDefaultScene(scene);
  await target.transform(unpartition());
  await io.write(path.join(out, 'Miami-site.glb'), target);
  fs.writeFileSync(path.join(out, 'Review.json'), JSON.stringify({
    version: '2B.1',
    buildings,
    site,
    files,
    series,
    combined,
    contextScale: scale
  }));
  console.log(files.length + ' drawings and views; ' + series.length + ' camera routes');
}
complete().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
