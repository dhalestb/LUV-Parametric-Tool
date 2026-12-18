const fs = require('node:fs'),
  path = require('node:path'),
  T = require('three'),
  {
    MeshBVH
  } = require('three-mesh-bvh');
const {
    NodeIO
  } = require('@gltf-transform/core'),
  {
    ALL_EXTENSIONS
  } = require('@gltf-transform/extensions');
const {
    base,
    frame
  } = require('../articulation-refinement-solids.cjs'),
  {
    out: old,
    join
  } = require('../articulation-campus/model.cjs'),
  {
    elements
  } = require('../articulation-campus/inspect.cjs');
const source = path.join(base, 'production-2b1/v1'),
  out = process.argv.includes('--detail') ? require('../articulation-detail/project.cjs').out : process.argv.includes('--interiors') ? require('../articulation-interiors/project.cjs').out : source,
  read = n => JSON.parse(fs.readFileSync(path.join(out, n + '.json')));
async function check() {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS),
    scene = (await io.read(path.join(out, 'Miami-site.glb'))).getRoot().getDefaultScene(),
    meshes = [];
  scene.traverse(node => {
    const mesh = node.getMesh();
    if (!mesh) return;
    const matrix = new T.Matrix4().fromArray(node.getWorldMatrix());
    for (const p of mesh.listPrimitives()) {
      const pos = p.getAttribute('POSITION'),
        idx = p.getIndices(),
        points = new Float32Array(pos.getCount() * 3),
        v = new T.Vector3(),
        arr = [];
      for (let i = 0; i < pos.getCount(); i++) {
        v.fromArray(pos.getElement(i, arr)).applyMatrix4(matrix).multiplyScalar(1 / .3048).toArray(points, i * 3);
      }
      meshes.push({
        positions: points,
        indices: idx?.getArray() ?? Uint32Array.from({
          length: pos.getCount()
        }, (_, j) => j)
      });
    }
  });
  const combined = join(meshes),
    g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(combined.positions, 3));
  g.setIndex(new T.Uint32BufferAttribute(combined.indices, 1));
  const bvh = new MeshBVH(g);
  const review = read('Review'),
    checks = [];
  for (const s of review.series.filter(p => p.kind === 'cinematic')) {
    const verify = points => {
      const ray = new T.Ray(),
        box = new T.Box3();
      let tested = 0,
        blocked = 0;
      for (let i = 1; i < points.length; i++) {
        const a = new T.Vector3(...points[i - 1]),
          b = new T.Vector3(...points[i]),
          n = Math.ceil(a.distanceTo(b));
        for (let j = 0; j <= n; j++) {
          const p = a.clone().lerp(b, j / n);
          box.setFromCenterAndSize(p, new T.Vector3(3, 3, 3));
          tested++;
          if (bvh.shapecast({
            intersectsBounds: v => v.intersectsBox(box),
            intersectsTriangle: t => box.intersectsTriangle(t)
          })) blocked++;
        }
      }
      return {
        tested,
        blocked
      };
    };
    const original = s.points;
    let res;
    for (const lift of [0, 10, 30, 60, 100, 180]) {
      s.points = original.map(p => [p[0], p[1] + lift, p[2]]);
      res = verify(s.points);
      if (!res.blocked) break;
    }
    if (res.blocked) throw Error('Cinematic camera intersects site ' + s.name);
    checks.push({
      name: s.name,
      ...res
    });
  }
  fs.writeFileSync(path.join(out, 'Review.json'), JSON.stringify(review));
  g.dispose();
  const k = await require('manifold-3d/manifold.js').default();
  k.setup();
  const bands = [];
  for (const b of review.buildings) {
    const m = read(b.name),
      items = elements(path.relative(old, path.join(out, m.file))),
      bag = [],
      f = frame(k, {
        center: [1200, m.datum, b.name === 'Northern' ? -1920 : -2350],
        angle: 0
      }, bag);
    const raw = f.solid(items[0].mesh),
      orig = f.solid(elements(path.relative(old, path.join(source, b.name + '-original.glb')))[0].mesh);
    for (const b of m.bands) {
      const p = f.inset(f.rings(b.contours), -.002),
        above = f.prism(p, m.datum + b.cap + .02, 80);
      const newer = f.clip(raw, above),
        ref = f.clip(orig, above),
        added = items.slice(1).filter(e => {
          const p = e.mesh.positions;
          for (let i = 1; i < p.length; i += 3) if (p[i] > m.datum + b.cap + .02) return true;
          return false;
        });
      let openSurfaceExcessFt2=0;
      const extras=[];
      for(const e of added) {
        if(e.material!=='frond'){
          const excess=f.clip(f.solid(e.mesh),above);
          if(excess.volume()>.000001)extras.push(excess);
          continue;
        }
        // Leaves are open surfaces. Intersect their above-limit projection with the interior of this exact height polygon.
        const verts=e.mesh.positions,ids=e.mesh.indices,cap=m.datum+b.cap+.02;
        for(let k=0;k<ids.length;k+=3){
          const tri=[0,1,2].map(j=>Array.from(verts.slice(3*ids[k+j],3*ids[k+j]+3))),ring=[];
          for(let j=0;j<3;j++){
            const a=tri[j],v=tri[(j+1)%3];if(a[1]>cap)ring.push([a[0],a[2]]);
            if((a[1]>cap)!==(v[1]>cap)){const t=(cap-a[1])/(v[1]-a[1]);ring.push([a[0]+(v[0]-a[0])*t,a[2]+(v[2]-a[2])*t]);}
          }
          if(ring.length>=3)openSurfaceExcessFt2+=f.clip(p,f.rings([ring])).area();
        }
      }
      bands.push({
        name: m.name,
        region: b.role,
        cap: b.cap,
        edgeInsetFeet: .002,
        zToleranceFeet: .02,
        baselineExcessFt3: ref.volume(),
        openSurfaceExcessFt2,
        totalExcessFt3: newer.volume() + extras.reduce((a, v) => a + v.volume(), 0),
        addedExcessFt3: extras.reduce((a, v) => a + v.volume(), 0)
      });
    }
    bag.reverse().forEach(v => v.delete());
  }
  fs.writeFileSync(path.join(out, 'Site-checks.json'), JSON.stringify({
    cinematic: checks,
    bands
  }));
  console.log(checks, bands.map(b => [b.name, b.region, b.totalExcessFt3]));
}
check().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
