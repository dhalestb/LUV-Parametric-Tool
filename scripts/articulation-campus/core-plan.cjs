const path = require('node:path'),
  fs = require('node:fs');
const {
    out,
    bounds,
    r3
  } = require('./model.cjs'),
  {
    elements
  } = require('./inspect.cjs'),
  {
    frame
  } = require('../articulation-refinement-solids.cjs');
const read = file => JSON.parse(fs.readFileSync(path.join(out, file)));
async function run() {
  const k = await require('manifold-3d/manifold.js').default();
  k.setup();
  const totals = read('Schedule.json');
  const sources = require(path.resolve(out, '../../production-2a1/v1/index.json')).entries;
  const {archived} = require('./build.cjs'), {stroke} = require('./layout.cjs');
  const protectedByRoom = new Map(sources.map(entry => {
    const record = archived(entry, 'production-2a1');
    const form = record.forms.find(option => option.id === entry.recommended);
    const air = form.validation.air.map(p=>({rings:p.rings, y:p.y, height:p.height}));
    if (['forum','shop'].includes(entry.study.kind)) {
      for (const p of entry.study.probes) air.push({rings:p.points, y:entry.study.level, height:p.height});
    }
    return [entry.study.id, air];
  }));
  for (const t of totals) {
    const b = read(t.name + '.json'),
      mesh = elements(b.file),
      origin = [1200, b.datum, t.name === 'Northern' ? -1910 : -2370],
      bag = [],
      f = frame(k, {
        center: origin,
        angle: 0
      }, bag);
    const measuredColumns = read(t.name+'-samples.json');
    for (const s of t.schedule) {
      // Older floor ledgers grouped stair obstructions with unclassified deductions.
      const previousCore = s.inheritedCore ?? 0;
      s.core = r3(s.core - previousCore);
      s.unclassified = r3(s.unclassified + previousCore);
      s.inheritedCore = 0;
      s.inheritedCorePlan = [];
      const y = s.level, candidates = [];
      const appliesOnlyToInheritedRooms = b.rooms.filter(r=>r.floors.some(l=>Math.abs(l.level-y)<.011)).every(r=>r.kind==='provisional study');
      const step = appliesOnlyToInheritedRooms ? 1 : 3, unit = step*step;
      for (const room of b.rooms) {
        const floor = room.floors.find(x => Math.abs(x.level - y) < .011);
        if (!floor) continue;
        let available = f.inset(f.rings(floor.rings), -.6);
        const upper = room.floors.filter(l => l.level > y + 6).sort((a, b) => a.level - b.level)[0];
        if (upper && room.kind === 'provisional study') {
          // Permit expansion below an upper slab or in measured single-height
          // pockets. Protect double-height columns and their floor-facing edges.
          const lowCovered = measuredColumns.filter(([x,top,z,headroom,field,id])=>
            id===room.id && Math.abs(top-y)<.011 && headroom>=7 && headroom<15);
          const pockets = lowCovered.map(([x,,z])=>f.rings([[[x-1.5,z-1.5],[x+1.5,z-1.5],[x+1.5,z+1.5],[x-1.5,z+1.5]]]));
          available = f.clip(available, f.join([f.rings(upper.rings),...pockets]));
        }
        const existing = mesh.filter(p => p.space === room.id);
        const anchors = [],
          block = [];
        for (const p of existing) {
          const bb = bounds(p.mesh);
          if (bb.lo[1] > y + 7 || bb.hi[1] < y - .2) continue;
          const core = /shaft|service|stair|riser|receiv|duct|loading|land(ing)/i.test(p.id);
          if (core) anchors.push([(bb.lo[0] + bb.hi[0]) / 2, (bb.lo[2] + bb.hi[2]) / 2]);
          if (bb.hi[1] < y + .13 && !core) continue;
          if (p.role === 'roof' || p.role === 'landscape') continue;
          const solid = f.solid(p.mesh);
          const layer = f.clip(solid, f.prism(available, y + .14, 6.65));
          if (!layer.isEmpty()) block.push(f.project(layer));
        }
        for (const p of protectedByRoom.get(room.id) ?? []) {
          if (y < p.y + p.height && y + 7 > p.y) block.push(f.rings(p.rings));
        }
        if (room.kind==='provisional study') {
          const legs = [];
          for (const route of b.paths.filter(p=>p.space===room.id)) {
            for(let i=1;i<route.points.length;i++){
              const pair = route.points.slice(i-1,i+1);
              if(pair.every(point=>Math.abs(point[1]-5.2-y)<.8))legs.push(pair.map(point=>[point[0],point[2]]));
            }
          }
          if(legs.length)block.push(stroke(f,legs,3.6));
        }
        for (const portal of room.doors ?? []) {
          const [a] = portal;
          block.push(f.rings([[[a[0] - 3, a[1] - 3], [a[0] + 3, a[1] - 3], [a[0] + 3, a[1] + 3], [a[0] - 3, a[1] + 3]]]));
        }
        if (room.kind==='provisional study') {
          const floorShape=f.rings(floor.rings), exclusion=f.prism(floorShape, floor.level+.05, 7.45);
          const stairs=existing.filter(p=>p.role==='stair').map(p=>f.clip(f.solid(p.mesh),exclusion)).filter(s=>!s.isEmpty());
          if(stairs.length){
            const footprint=f.join(stairs.map(s=>f.project(s)));
            const area=r3(footprint.area());
            if(area>floor.area-floor.net+.05)throw Error('Stair footprint exceeds existing floor deductions for '+room.id);
            block.push(footprint);
            s.inheritedCore=r3(s.inheritedCore+area);
            s.inheritedCorePlan.push({id:room.id,rings:f.contours(footprint)});
          }
        }
        if (block.length) available = f.cut(available, f.inset(f.join(block), .7));
        const rings = f.contours(available),
          pts = rings.flat();
        if (!pts.length) continue;
        const xs = pts.map(p => p[0]),
          zs = pts.map(p => p[1]),
          minX = Math.min(...xs),
          maxX = Math.max(...xs),
          minZ = Math.min(...zs),
          maxZ = Math.max(...zs);
        if (!anchors.length) anchors.push(room.entry ?? [minX, (minZ + maxZ) / 2]);
        const cells = [];
        for (let x = Math.ceil(minX / step) * step; x + step < maxX; x += step) for (let z = Math.ceil(minZ / step) * step; z + step < maxZ; z += step) {
          const q = f.rings([[[x, z], [x + step, z], [x + step, z + step], [x, z + step]]]);
          if (f.cut(q, available).area() > .001) continue;
          const d = Math.min(...anchors.map(([a, b]) => Math.hypot(x + step/2 - a, z + step/2 - b)));
          cells.push({
            q,
            d
          });
        }
        cells.sort((a, b) => a.d - b.d);
        const cap = Math.max(0, Math.floor((floor.net ?? 0) / unit));
        for (const [i, cell] of cells.slice(0, cap).entries()) candidates.push({
          ...cell,
          room: room.id,
          weight: i / Math.max(1, floor.area)
        });
      }
      s.core=r3(s.core+s.inheritedCore);
      s.unclassified=r3(s.unclassified-s.inheritedCore);
      const measured=s.core+s.services,goal=Math.max(0,s.gross*.25-measured);
      candidates.sort((a, b) => a.weight - b.weight || a.d - b.d);
      const chosen = candidates.slice(0, Math.round(goal / unit)),
        rooms = [...new Set(chosen.map(p => p.room))];
      s.coreReserve = r3(chosen.length * unit);
      s.plannedCorePercent = r3((measured + s.coreReserve) / s.gross * 100);
      s.corePlan = rooms.map(id => ({
        id,
        rings: f.contours(f.join(chosen.filter(x => x.room === id).map(x => x.q)))
      }));
    }
    bag.reverse().forEach(v => v.delete());
  }
  fs.writeFileSync(path.join(out, 'Schedule.json'), JSON.stringify(totals));
  console.log(totals.map(t => [t.name, t.schedule.map(r => r.plannedCorePercent)]));
}
run().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
