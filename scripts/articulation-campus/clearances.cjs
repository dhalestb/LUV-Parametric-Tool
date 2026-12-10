const assert = require('node:assert/strict');
const path = require('node:path');
const { out, bounds, overlaps } = require('./model.cjs');
const { frame } = require('../articulation-refinement-solids.cjs');
const { archived } = require('./build.cjs');

// Test archived air volumes at their approved design elevations on the complete
// exported mesh. Production 2A.1 replaced the upper studio and suite probes.
function inspectClearances(api, building, geometry) {
  const areas = require(path.resolve(out, '../../production-2a1/v1/index.json')).entries;
  const items = geometry.map(el => ({...el, box: bounds(el.mesh)}));
  const verified = [];
  for (const entry of areas.filter(e => e.study.parent === building.parent)) {
    const source = archived(entry, 'production-2a1');
    const choice = source.forms.find(s => s.id === entry.recommended);
    const probes = choice.validation.air.map(p => ({id:p.id, rings:p.rings, y:p.y, height:p.height}));
    if (['shop','forum'].includes(entry.study.kind)) {
      for (const p of entry.study.probes) probes.push({id:p.id, rings:p.points, y:entry.study.level, height:p.height});
    }
    for (const p of probes) {
      const owned = [], f = frame(api, {center:entry.study.center,angle:0}, owned);
      try {
        const prism = f.prism(f.rings(p.rings),p.y+.022,p.height-.044);
        const box = bounds(f.mesh(prism));
        const blocked = items.filter(el=>overlaps(el.box,box)).reduce((total,el)=>total+f.clip(f.solid(el.mesh),prism).volume(),0);
        assert.ok(blocked < .025,entry.study.field+' '+p.id+' has '+blocked+' ft³ of intersections');
        verified.push({field:entry.study.field,probe:p.id,height:p.height,blockedCubicFeet:Math.round(blocked*1000)/1000});
      } finally {
        owned.reverse().forEach(s=>s.delete());
      }
    }
  }
  return verified;
}
module.exports = {inspectClearances};

