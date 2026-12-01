require('./ts-test-register.cjs');
const assert = require('node:assert/strict');
const { arrangeOfficeLetters } = require('../src/components/workspace-rules/folded-undulating-starter.ts');
const { buildOfficeWorkspace } = require('../src/components/officeWorkspaceGeometry.ts');
const { cascadeCarvingRule, cascadeColumnGrid, cascadeRunRule, cascadeTargetForField } = require('../src/components/workspace-rules/cascaded-runs.ts');

const id = 'cascaded-terraced-plates';
const close = (a, b) => Math.abs(a - b) < 1e-5;
function facesMeet(a, b) {
  return [0, 1].some(axis => {
    const span = (poly, k) => [Math.min(...poly.map(p => p[k])), Math.max(...poly.map(p => p[k]))];
    const [al, ar] = span(a, axis), [bl, br] = span(b, axis);
    const [ab, at] = span(a, 1 - axis), [bb, bt] = span(b, 1 - axis);
    return (close(ar, bl) || close(br, al)) && Math.min(at, bt) - Math.max(ab, bb) > 0.01;
  });
}

async function verify() {
  const wasm = await require('manifold-3d/manifold.js').default();
  wasm.setup();
  await require('./cascaded-angles-regression.cjs')(wasm);
  // The previous grid planner and its stored geometry remain covered for saved studies.
  let checked = 0, panels = 0;
  const variants = new Set();
  const generate = (field, source = []) => arrangeOfficeLetters(source, id, 12, [0, 0, 0], field);
  const fixtures = [
    [20,20,20,8,4], [20,60,40,12,4], [20,60,40,13.5,4],
    [60,40,20,15,2], [60,40,20,12,1.5], [60,40,20,12,2], [60,40,20,12,4],
    [60,40,40,12,6], [60,40,60,12,6], [60,40,40,12,3], [40,60,40,12,4],
    [60,40,20,15,4], [60,40,40,15,6], [60,40,20,17.5,4], [60,40,40,13.5,6],
    [40,60,40,15,4], [60,60,20,20,4], [60,60,60,12,4],
    [60,60,60,13.5,4], [60,60,60,15,4], [60,60,60,20,6],
  ];
  for (const [width,depth,height,spacing,offset] of fixtures) {
    for (const seed of [0,3,19,3450908695]) {
      const field = {width,depth,height,undulatingCutSeed:seed,undulatingColumnGridSpacing:spacing,
        undulatingPlateOffset:offset,undulatingPreserveCirculation:true,
        undulatingDimensions:{floorThickness:0.75,wallThickness:1.5}};
      const source = seed === 3 ? [{undulatingPlateRole:'ground',rz:90}] : [];
      const a = generate(field,source), plan = a.officePlan;
      assert.ok(a.supported, JSON.stringify({width,depth,height,spacing,seed,checks:plan.checks.filter(c=>c.status!=='pass')}));
      assert.deepEqual(generate(field,a.placements).officePlan,plan);
      assert.ok(a.placements.every(p => p.letter === 'L'));
      const floors = plan.plates.filter(p => p.role === 'working');
      const ground = plan.plates.find(p => p.role === 'ground');
      const roof = plan.plates.find(p => p.role === 'roof');
      const walls = plan.plates.filter(p => p.undulatingWall);
      const neighbors = (first, second) => walls.some(w =>
        w.undulatingWall.receivers.includes(first.id) && w.undulatingWall.receivers.includes(second.id));
      const columns = plan.slots.filter(s => s.undulatingPlateRole === 'column');
      const lines = [0,1].map(axis => {
        const values = [...new Set(columns.map(c => Number((axis ? c.y : c.x).toFixed(5))))].sort((a,b)=>a-b);
        return [Math.min(...ground.polygon.map(p=>p[axis])), ...values.slice(1,-1), Math.max(...ground.polygon.map(p=>p[axis]))];
      });
      const footprints = new Set();
      const tiers = floors.map(p => (p.zTop-ground.zTop)/offset);
      assert.equal(new Set(tiers).size, floors.length, 'Every signed tier must have exactly one plate');
      for (const p of floors) {
        const cell = lines.map((edges,axis) => {
          const lo=Math.min(...p.polygon.map(q=>q[axis])), hi=Math.max(...p.polygon.map(q=>q[axis]));
          return edges.findIndex((v,i)=>close(v,lo)&&close(edges[i+1],hi));
        });
        assert.ok(cell.every(i=>i>=0),'Plate must fill exactly one bay, including its perimeter overhang');
        assert.ok(!footprints.has(cell.join(','))); footprints.add(cell.join(','));
      }
      for (const sign of [1,-1]) {
        const run = floors.filter((_,i) => tiers[i]*sign > 0)
          .sort((a,b) => sign*(a.zTop-b.zTop));
        assert.ok(run.length > 0);
        run.forEach((plate,i) => {
          assert.ok(close(plate.zTop-ground.zTop,sign*(i+1)*offset));
          const previous = i ? run[i-1] : ground;
          assert.ok(neighbors(previous,plate),'Consecutive tiers must share a finished wall');
          if (i) assert.ok(facesMeet(plate.polygon,previous.polygon));
        });
      }
      assert.ok(floors.every(p => roof.zTop-roof.thickness-p.zTop >= 9-1e-6));
      assert.equal(plan.undulatingCutGuideGroups.length,floors.length);
      assert.ok(plan.undulatingOffsetGuideGroups.every(group => group.length === 4));
      assert.ok(walls.every(w => w.undulatingWall.guides.length === 4));
      if (width===60 && height===20 && spacing===15) variants.add(JSON.stringify(floors.map(p=>p.polygon)));
      const owned = [];
      try {
        const mesh = buildOfficeWorkspace(wasm,plan,s => (owned.push(s),s));
        assert.equal(mesh.combined.status(),'NoError');
        assert.ok(mesh.mainPlateRoute);
        const retained = mesh.basePlateArea.retained / mesh.basePlateArea.original;
        assert.ok(retained >= .3-1e-6 && retained <= .85+1e-6);
        const preview = cascadeTargetForField(field);
        assert.equal(preview.error,undefined);
        const {min,max} = preview.target;
        assert.ok(retained*100 >= min-1e-5 && retained*100 <= max+1e-5, `Expected ${min}–${max}% at ${offset} ft, got ${100*retained}`);
        const expected = cascadeCarvingRule.targetDescription(preview.target);
        assert.ok(plan.checks.find(check=>check.label==='Base plate retained area').detail.includes(expected));

        panels += walls.length;
      } finally { for (const s of new Set(owned)) s.delete(); }
      checked++;
    }
  }
  assert.ok(variants.size > 1);
  // A seed may put either sign in every cell, including the central bay and the four overhang corners.
  const stations = [-22.5, -7.5, 7.5, 22.5];
  const grid = {anchors: stations.flatMap(x => stations.map(y => [x,y]))};
  const aboveBays = new Set(), belowBays = new Set();
  for (let seed=0; seed<128; seed++) {
    const layout = cascadeRunRule.plan(grid,[29.9999,29.9999],{
      width:60,depth:60,height:40,undulatingPlateOffset:2,undulatingCutSeed:seed,
    },0);
    layout.guideBays.forEach((bay,i) => (layout.assignedTiers[i]>0 ? aboveBays : belowBays).add(bay[0].join('/')));
  }
  assert.equal(aboveBays.size,9);
  assert.deepEqual(aboveBays,belowBays);

  const base = {width:60,depth:40,height:20,undulatingCutSeed:3450908695};
  assert.ok(generate(base).supported,'A fresh Cascaded study must generate with the default settings');
  const field = {...base,undulatingColumnGridSpacing:12,undulatingPlateOffset:2,
    undulatingPositiveTiers:2,undulatingNegativeTiers:2};
  for (const [spacing,min,max] of [[1,30,50],[1.5,30,50],[1.75,45,60],[2,60,70],
    [3,65,75],[4,70,80],[5,75,82.5],[6,80,85],[8,80,85]]) {
    assert.deepEqual(cascadeCarvingRule.tierPreference(spacing), {min,max});
  }
  assert.deepEqual(cascadeCarvingRule.retainedRange,[0.3,0.85]);
  for (const [gridSpacing,tierSpacing,height,expectedMin,expectedMax] of [
    [12,4,20,79,79], [13.5,4,20,72.5,77.5], [13.5,6,40,77.5,77.5],
    [15,2,20,62.5,68.75], [15,4,20,68.75,68.75], [15,6,40,68.75,68.75],
    [17.5,4,20,67.71,67.71], [11,2,20,69.34,69.34], [12.5,6,60,80.86,83.46],
  ]) {
    const settings={...base,height,undulatingColumnGridSpacing:gridSpacing,undulatingPlateOffset:tierSpacing};
    const {grid,halves}=cascadeColumnGrid(settings);
    const {target,error}=cascadeTargetForField(settings);
    assert.equal(error,undefined);
    assert.deepEqual([target.min,target.max].map(x=>Number(x.toFixed(2))),[expectedMin,expectedMax]);
    for (const seed of [...Array(128).keys(),base.undulatingCutSeed]) {
      const layout=cascadeRunRule.plan(grid,halves,{...settings,undulatingCutSeed:seed},0);
      assert.equal(layout.error,undefined);
      const pct=100*(1-layout.removed/(4*halves[0]*halves[1]));
      assert.ok(pct>=target.min-1e-8 && pct<=target.max+1e-8, `Grid ${gridSpacing}, tier ${tierSpacing}, seed ${seed}: ${pct}%`);
    }
  }
  // A 12 ft grid on the study footprint has four columns of bays and three rows.
  const studyGrid = {anchors:[-24,-12,0,12,24].flatMap(x=>[-18,-6,6,18].map(y=>[x,y]))};
  const halves = [29.9999,19.9999];
  for (const seed of [...Array(128).keys(), base.undulatingCutSeed]) {
    for (const [offset,height,above,below,min,max] of [
      [1.5,20,3,3,30,50],[2,20,2,2,60,70],[4,20,1,1,70,80],
      [3,40,undefined,undefined,65,75],[6,40,undefined,undefined,80,85],
      [6,60,undefined,undefined,80,85],[2,20,1,1,79,80],
    ]) {
      const layout = cascadeRunRule.plan(studyGrid,halves,{...field,height,undulatingCutSeed:seed,
        undulatingPlateOffset:offset,undulatingPositiveTiers:above,undulatingNegativeTiers:below},0);
      assert.equal(layout.error,undefined);
      const pct = 100*(1-layout.removed/(4*halves[0]*halves[1]));
      assert.ok(pct >= min-1e-4 && pct <= max+1e-4, `Seed ${seed}, ${offset} ft: ${pct}% outside ${min}–${max}%`);
    }
  }
  for (const [settings, diagnostic] of [
    [{...field,depth:60,undulatingColumnGridSpacing:8,undulatingPositiveTiers:1,undulatingNegativeTiers:1},/30–85%/],
    [{...field,height:60,undulatingPositiveTiers:5,undulatingNegativeTiers:5},/30–85%/],
    [{...base,undulatingColumnGridSpacing:12,undulatingPlateOffset:6},/9 ft of roof clearance/],
    [{...field,undulatingPositiveTiers:0},/one rising run and one descending run/],
    [{...field,undulatingNegativeTiers:0},/one rising run and one descending run/],
    [{...field,undulatingPositiveTiers:3},/roof clearance/],
    [{...base,width:20,depth:20,undulatingColumnGridSpacing:15},/1 × 1 column-bay grid/],
    [{...base,undulatingColumnGridSpacing:20,undulatingPlateOffset:6},/2 × 1 column-bay grid has 2 bays.*at least 3 bays/],
    [{...base,undulatingColumnGridSpacing:15,undulatingPlateOffset:1.5,undulatingPositiveTiers:3,undulatingNegativeTiers:3},/6 bays.*at least 7/],
  ]) {
    const rejected=generate(settings);
    assert.equal(rejected.supported,false);
    const detail=rejected.officePlan.checks.find(c=>c.label==='Base plate retained area').detail;
    assert.match(detail,diagnostic);
    const preview=cascadeTargetForField(settings);
    assert.equal(preview.target,undefined);
    assert.equal(preview.error,detail);
  }
  for (const [above,below] of [[3,3],[3,undefined],[undefined,3]]) {
    const a = generate({...field,undulatingPlateOffset:1.5,undulatingPositiveTiers:above,undulatingNegativeTiers:below});
    assert.ok(a.supported);
    const working=a.officePlan.plates.filter(p=>p.role==='working');
    const ground=a.officePlan.plates.find(p=>p.role==='ground');
    if (above) assert.equal(working.filter(p=>p.zTop>ground.zTop).length,above);
    if (below) assert.equal(working.filter(p=>p.zTop<ground.zTop).length,below);
  }
  console.log(`Passed ${checked} two-run solids and regenerations, ${panels} wall panels, manual counts and range/clearance diagnostics.`);

}
verify().catch(error => { console.error(error); process.exitCode = 1; });
