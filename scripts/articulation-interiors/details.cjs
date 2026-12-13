const {
  out,
  meshes,
  read,
  save
} = require('./project.cjs');
const {
  bounds
} = require('../articulation-campus/model.cjs');
const {
  surveyMesh
} = require('./survey.cjs');
const {
  perspective
} = require('./views.cjs');
const {
  boundary
} = require('../articulation-height-review.cjs');
const T = require('three');
const focus = {
  biotech: /research island|resin bench cap|service cabinet/,
  finance: /consultation table top/,
  technology: /collaboration bench top|project seat/,
  manufacturing: /test arm|robot base|tool head/,
  design: /sample panel|sample rack/,
  shared: /forum bench|reception desk top/
};
function detail(name) {
  const survey = read(out, name + '-measure'),
    items = meshes(out, name + '.glb'),
    scene = surveyMesh(items),
    files = [];
  const selected = survey.regions.filter(r => r.suspended || r.bays >= 3 && !survey.regions.some(q => q.sector === r.sector && q.bays >= 3 && q.id < r.id));
  selected.push(...[survey.gardens[0], survey.gardens.at(-1)].filter(Boolean));
  for (const region of selected) {
    const targets = items.filter(e => e.space === region.id && (region.suspended ? /writing shelf/.test(e.id) : region.sector === 'landscape' || region.beds ? /understory|timber seat|clustered stem/.test(e.id) : focus[region.sector]?.test(e.id)));
    if (!targets.length) continue;
    const domain = region.footprint && boundary(region.footprint);
    let best;
    for (const target of targets.slice(0, 40)) {
      const box = bounds(target.mesh),
        at = box.lo.map((v, i) => (v + box.hi[i]) / 2);
      for (const radius of region.suspended ? [3, 4] : [8, 12.5, 18]) for (let j = 0; j < 16; j++) {
        const a = j * Math.PI / 8,
          x = at[0] + Math.cos(a) * radius,
          z = at[2] + Math.sin(a) * radius;
        if (domain && !domain.inside(x, z)) continue;
        const sc = scene.floor(x, z, region.level);
        if (sc.foot == null || sc.height < 6.8) continue;
        const eye = [x, sc.foot + 5.2, z],
          d = new T.Vector3(...at).sub(new T.Vector3(...eye)).normalize();
        if ([0, 1, 2, 3].some(i => scene.view(eye, [Math.cos(i * Math.PI / 2), 0, Math.sin(i * Math.PI / 2)], 1.05))) continue;
        const central = scene.view(eye, d.toArray());
        if (!central || scene.items[scene.lookup[central.faceIndex]].id !== target.id) continue;
        const seen = new Set();
        let openness = 0;
        const side = new T.Vector3(d.z, 0, -d.x).normalize();
        for (const s of [-.5, -.23, 0, .23, .5]) for (const y of [-.21, .02, .21]) {
          const test = d.clone().addScaledVector(side, s);
          test.y += y;
          const h = scene.view(eye, test.toArray(), 90);
          if (h) {
            const part = scene.items[scene.lookup[h.faceIndex]];
            if (part.space === region.id) seen.add(part.material);
            openness += Math.min(32, h.distance) / 36;
          }
        }
        const score = seen.size * 1.6 + openness - Math.abs(radius - 12) * .12;
        if (!best || score > best.score) best = {
          eye,
          at,
          score
        };
      }
    }
    const camera = best ?? region.camera,
      file = name + '-' + region.id + '-detail.png';
    if (!camera) continue;
    perspective(scene, camera, file, 800, true);
    files.push({
      file,
      building: name,
      caption: region.id + ' · ' + region.title + ' · interior detail',
      room: region.id,
      eye: camera.eye,
      target: camera.at
    });
    console.log(name, region.id);
  }
  save(name + '-details', files);
}
detail(process.argv[2]);
