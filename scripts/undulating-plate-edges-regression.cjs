require('./ts-test-register.cjs');
const assert = require('node:assert/strict');
const { registerUndulatingPlateEdges, undulatingStepSeams, measureUndulatingLevelJoins } = require('../src/components/workspace-rules/folded-undulating-plate-edges.ts');
const { arrangeOfficeLetters, resolveOfficePlan } = require('../src/components/workspace-rules/folded-undulating-starter.ts');
const { buildOfficeWorkspace } = require('../src/components/workspace-rules/folded-undulating-work-surface.geometry.ts');
const { workspaceDualReports } = require('../src/components/workspaceDualRulesets.ts');
const { reportRules } = require('../src/components/workspace-rules/folded-undulating-work-surface.report.ts');
const { sectionsForTypology } = require('../src/components/workspaceRulesetCatalog.ts');
const { undulatingGuideEditError } = require('../src/components/workspace-rules/folded-undulating-starter.ts');
const { savedTierOrigin } = require('../src/components/workspace-rules/saved-workspace-settings.ts');

const rectangle = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const plate = (id, zTop, polygon) => ({ id, zTop, polygon, thickness: 0.75, role: 'working' });
const close = (a, b) => Math.abs(a - b) < 1e-6;

{
  const typology = 'folded-undulating-work-surface';
  for (const seed of [0, 19, undefined]) {
    const origin = savedTierOrigin({workspaceTypology: typology, undulatingCutSeed: seed});
    const draftSeed = origin.undulatingCutSeed;
    assert.equal(draftSeed, seed);
    assert.equal(savedTierOrigin({workspaceTypology:'void-edge-workspace'}), undefined);
    const field = {width: 60, depth: 60, height: 40, undulatingColumnGridSpacing: 15, undulatingCutSeed: seed};
    const arrange = (guides, settings) => arrangeOfficeLetters(guides, typology, 12, [0, 0, 0], settings);
    const original = arrange([], field);
    const source = original.placements;
    const resized = {...field, undulatingColumnGridSpacing: 12};
    const heading = guides => guides.map(p => p.undulatingPlateRole === 'ground' ? {...p, rz:p.rz+90} : p);
    const draft = heading(source).reverse();
    const combined = arrange(draft, {...resized, undulatingCutSeed: draftSeed});
    const refit = arrange(source, resized);
    const staged = arrange(heading(refit.placements), resized);
    assert.equal(undulatingGuideEditError(draft, combined.placements, original.officePlan), undefined);
    assert.equal(combined.officePlan.rotation, 90);
    assert.deepEqual(combined.officePlan.plates, staged.officePlan.plates);
    for (const role of ['column','cut','offset','wall','roof','ground']) {
      const changed = draft.map(p => p.undulatingPlateRole === role ? {...p,x:p.x+1} : p);
      assert.match(undulatingGuideEditError(changed, combined.placements, original.officePlan), new RegExp(role));
    }
    const roleEdit = source.map((g,i) => i===0 ? {...g,architecturalRole:'interior'} : g);
    assert.match(undulatingGuideEditError(roleEdit,source,original.officePlan), /guide 1/);
    assert.match(undulatingGuideEditError(draft.slice(1), combined.placements, original.officePlan), /count/);
  }
}

// Edit the registered rules in this process and exercise the normal planner and reports.
function verifyRuleOwnership() {
  const carve = reportRules.architectureBindings[4];
  const clearance = reportRules.architectureBindings[6];
  const wall = reportRules.architectureBindings[9];
  const target = carve.targetRemoval, minimum = clearance.minimum, seat = wall.seat;
  const plan = width => resolveOfficePlan('folded-undulating-work-surface', [0, 0, 0], 0, {
    width, depth: width, height: 20, undulatingColumnGridSpacing: 15, undulatingPlateOffset: 4, undulatingCutSeed: 1,
  });
  const report = p => workspaceDualReports(p).architecturalGeneration.rules;
  const headroom = p => {
    const roof = p.plates.find(plate => plate.role === 'roof');
    const floors = p.plates.filter(plate => plate.role === 'working' || plate.role === 'ground');
    return roof.zTop - roof.thickness - Math.max(...floors.map(plate => plate.zTop));
  };
  try {
    const original = plan(20);
    carve.targetRemoval = 0.45;
    const revised = plan(20);
    assert.notDeepEqual(original.voids, revised.voids);
    assert.match(report(revised)[4].evidence.join(' '), /55\.00%/);
    assert.match(report(revised)[4].requirements.join(' '), /45% removal/);
    carve.targetRemoval = target;

    assert.equal(headroom(plan(60)), 10.75);
    clearance.minimum = 12;
    const lifted = plan(60);
    assert.equal(headroom(lifted), 14.75);
    assert.equal(report(lifted)[6].status, 'pass');
    assert.match(report(lifted)[6].requirements.join(' '), /12 ft/);
    clearance.minimum = minimum;

    // Simulate a misplaced panel. Its L tips agree with each other, but miss the plate edge.
    wall.seat = (...args) => seat(...args).map(value => value + 0.25);
    assert.equal(report(plan(60))[9].status, 'fail');
  } finally {
    carve.targetRemoval = target;
    clearance.minimum = minimum;
    wall.seat = seat;
  }
}
verifyRuleOwnership();

function verifyFinalPlan() {
  const typology = 'folded-undulating-work-surface';
  const field = { width: 60, depth: 60, height: 40, undulatingColumnGridSpacing: 15, undulatingPlateOffset: 4 };
  const generate = (settings, source = []) => arrangeOfficeLetters(source, typology, 12, [0, 0, 0], { ...field, ...settings });
  for (const circulation of [false, true]) {
    const a = generate({ undulatingCutSeed: 9, undulatingPositiveTiers: 5, undulatingNegativeTiers: 0,
      undulatingPreserveCirculation: circulation });
    assert.ok(a.supported);
    const main = a.officePlan.plates.find(p => p.role === 'ground');
    const tiers = a.officePlan.plates.filter(p => p.role === 'working').map(p => (p.zTop - main.zTop) / 4);
    assert.deepEqual([...new Set(tiers)].sort(), [1, 2, 3, 4, 5]);
  }
  const settings = { undulatingCutSeed: 0, undulatingPreserveCirculation: true };
  const final = generate(settings);
  assert.equal(final.officePlan.undulatingCutGuideGroups.length, 4);
  const plates = final.officePlan.plates.filter(p => p.role === 'working');
  const steppedBay = plates.findIndex(p => p.polygon.length === 6);
  assert.ok(steppedBay >= 0);
  assert.equal(final.officePlan.undulatingOffsetGuideGroups[steppedBay].length, 4);
  assert.equal(workspaceDualReports(final.officePlan).architecturalGeneration.overall, 'pass');
  for (const rotation of [-90, 0, 90, 180, 270]) {
    const original = generate(settings, [{ undulatingPlateRole: 'ground', rz: rotation }]);
    const reversed = generate(settings, [...original.placements].reverse());
    assert.equal(reversed.officePlan.rotation, rotation);
    assert.deepEqual(reversed.placements, original.placements);
    assert.deepEqual(reversed.officePlan, original.officePlan);
  }
}
verifyFinalPlan();

// Two bays leave a two-foot strip on x=0 inside an opening bordering the main slab.
for (const [leftHeight, rightHeight] of [[4, 4], [4, -4], [-4, 4]]) {
  const ground = plate('ground', 0, rectangle(-12, -8, 12, 8));
  const bays = [plate('left', leftHeight, rectangle(-10, -5, -1, 5)),
    plate('right', rightHeight, rectangle(1, -5, 10, 5))];
  const original = bays.map(bay => bay.polygon);
  const grid = registerUndulatingPlateEdges(ground, [{ polygon: rectangle(-10, -5, 10, 5) }], bays, [[0], []], 2);
  const joins = measureUndulatingLevelJoins(grid, original, bays, [[0], []], 2);
  assert.equal(joins.pairs, Number(leftHeight === rightHeight));
  assert.equal(joins.missedLength, 0);
  if (leftHeight === rightHeight) {
    assert.equal(joins.length, 10);
    const broken = { ...grid, owner: grid.owner.slice() };
    const row = grid.lines[1].indexOf(-5), col = grid.lines[0].indexOf(0);
    broken.owner[row * grid.width + col] = -1;
    assert.ok(measureUndulatingLevelJoins(broken, original, bays, [[0], []], 2).missedLength > 0);
  }
  const boundary = leftHeight === rightHeight ? 0 : leftHeight > rightHeight ? 1 : -1;
  assert.equal(Math.max(...bays[0].polygon.map(p => p[0])), boundary);
  assert.equal(Math.min(...bays[1].polygon.map(p => p[0])), boundary);
  const seams = undulatingStepSeams(grid, [ground, ...bays], 1.5);
  const between = seams.filter(s => s.lower !== ground && s.upper !== ground);
  assert.equal(between.length, Number(leftHeight !== rightHeight));
  for (const s of between) {
    assert.equal(s.lowerOnNearSide ? s.near : s.far, boundary);
    assert.equal(s.far - s.near, 1.5);
  }
}

// Check the finished mesh and actual upper footprint along every generated wall.
function contains(poly, x, y) {
  let inside = false;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if ((a[1] > y) !== (b[1] > y) && x < a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])) inside = !inside;
  }
  return inside;
}

async function verify() {
  const wasm = await require('manifold-3d/manifold.js').default();
  wasm.setup();
  // Final pre-migration meshes (Manifold version pinned by the project).
  for (const [field, expected] of [
    [{ undulatingCutSeed: 0, undulatingPlateOffset: 2 },
      'd82f29f6d48371f7fae025c3030b0fcf6f566343027ed254d77014c9bf94c097'],
    [{ undulatingCutSeed: 9, undulatingPlateOffset: 4, undulatingPositiveTiers: 5, undulatingNegativeTiers: 0 },
      '661567bd83b491568be10972a9c50e8eefb7ffbd77c3e7600bc4192ee4839669'],
  ]) {
    const plan = resolveOfficePlan('folded-undulating-work-surface', [0, 0, 0], 0, {
      width: 60, depth: 60, height: 40, undulatingColumnGridSpacing: 15, undulatingPreserveCirculation: true, ...field,
    });
    const owned = [];
    try {
      const mesh = buildOfficeWorkspace(wasm, plan, solid => (owned.push(solid), solid)).combined.getMesh();
      const digest = require('node:crypto').createHash('sha256');
      for (const data of [mesh.vertProperties, mesh.triVerts]) {
        digest.update(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
      }
      assert.equal(digest.digest('hex'), expected);
    } finally {
      for (const solid of new Set(owned)) solid.delete();
    }
  }
  let layouts = 0, walls = 0;
  for (const spacing of [12, 15, 20, 13.5]) for (const seed of [2692831684, 1363838257, 1]) {
    for (const rotation of [0, 90]) {
      const field = { width: 60, depth: 60, height: 20, undulatingColumnGridSpacing: spacing,
        undulatingCutSeed: seed, undulatingPreserveCirculation: rotation === 90,
        undulatingDimensions: rotation === 90 ? { floorThickness: 0.5, wallThickness: 0.8 } : undefined };
      const plan = resolveOfficePlan('folded-undulating-work-surface', [0, 0, 0], rotation, field);
      assert.ok(plan.checks.every(c => c.status === 'pass'));
      const { letterArrangement, architecturalGeneration } = workspaceDualReports(plan);
      const sections = sectionsForTypology(plan.typology);
      for (const [report, prefix] of [[letterArrangement, 'LA'], [architecturalGeneration, 'AG']]) {
        const section = sections.find(s => s.stage === report.stage);
        assert.equal(section.rulesetVersion, report.rulesetVersion);
        assert.equal(section.requirements.length, 10);
        assert.deepEqual(report.rules.map(r => r.id), Array.from({ length: 10 }, (_, i) => prefix + '-' + String(i + 1).padStart(2, '0')));
        report.rules.forEach((r, i) => {
          assert.ok(section.requirements[i].startsWith(r.title));
          assert.equal(r.status, 'pass');
          assert.ok(r.requirements.length && r.evidence.some(s => s.includes('[pass]')));
        });
      }
      const byId = new Map(plan.plates.map(p => [p.id, p]));
      const owned = [];
      try {
        const { combined } = buildOfficeWorkspace(wasm, plan, solid => (owned.push(solid), solid));
        assert.equal(combined.status(), 'NoError');
        for (const wall of plan.plates.filter(p => p.undulatingWall)) {
          const { receivers, outward } = wall.undulatingWall;
          const upper = byId.get(receivers[1]);
          const loops = upper.id === 'ground' ? [upper.polygon, ...plan.voids.map(v => v.polygon)]
            : [upper.polygon, ...(upper.undulatingAdditionalLoops ?? [])];
          const normal = outward[0] ? 0 : 1, along = 1 - normal;
          const face = Math.max(...wall.polygon.map(p => p[normal] * outward[normal])) * outward[normal];
          const coords = wall.polygon.map(p => p[along]);
          for (const t of [0.1, 0.5, 0.9]) {
            const point = [0, 0];
            point[along] = Math.min(...coords) + t * (Math.max(...coords) - Math.min(...coords));
            for (const side of [-1, 1]) {
              point[normal] = face + side * outward[normal] * 1e-5;
              assert.equal(loops.filter(loop => contains(loop, ...point)).length % 2, Number(side < 0), wall.id);
            }
          }
          walls++;
        }
        const columns = plan.plates.filter(p => p.role === 'column');
        const guides = plan.slots.filter(s => s.undulatingPlateRole === 'column');
        assert.equal(columns.length, guides.length);
        columns.forEach((p, i) => {
          for (const [axis, coord] of ['x', 'y'].entries())
            assert.ok(close(p.polygon.reduce((n, v) => n + v[axis] / 4, 0), guides[i][coord]));
        });
        layouts++;
      } finally {
        for (const solid of new Set(owned)) solid.delete();
      }
    }
  }
  console.log(`Passed level and stepped bay fixtures, ${layouts} generated layouts and ${walls} flush wall faces.`);
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
