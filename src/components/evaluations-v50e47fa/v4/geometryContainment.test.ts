
import assert from "node:assert/strict";
import { test } from "node:test";
import { projectLayers } from "../boardEvidence";
import { planeFromOrientation } from "../meshSection";
import type { DescriptorSource } from "../objDescriptorAnalysis";
import { buildV4Context, evaluateOpenVolumeDescriptor, V4_EVALUATORS } from "./evaluateV4";
import type { VolumeCell } from "./evidence";
import { containedCells } from "./containedVolume";
import { buildRefinementContext, refinementResults } from "./refinedEvaluations";
import type { RegionReview } from "./spatialVerification";
import { directedApproaches } from "./verifiedCentralizedResult";

type Box = [number, number, number, number, number, number];
function sourceFor(...boxes: Box[]): DescriptorSource {
  const positions:number[] = [], faces:DescriptorSource["faces"] = [];
  for (const [x0,y0,z0,x1,y1,z1] of boxes) {
    const start = positions.length / 3;
    positions.push(x0,y0,z0,x1,y0,z0,x1,y1,z0,x0,y1,z0,x0,y0,z1,x1,y0,z1,x1,y1,z1,x0,y1,z1);
    for (const face of [[3,2,1,0],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])
      faces.push({vertices:face.map(i=>i+start)});
  }
  return {positions,faces,up:"z",unitScale:1};
}
const base:Box=[0,0,-.5,24,20,0], roof:Box=[0,0,30,24,20,30.5];
const divider:Box=[0,0,9,12,20,9.5];
const hall = (source:DescriptorSource) => {
  const ctx = buildRefinementContext(source,"contained");
  const results = refinementResults(ctx,[]);
  const vertical = results.find(item=>item.id==="verticallyIntegrated")?.evidence?.layers.find(layer=>layer.id==="ref-vi-air");
  return {ctx,vertical};
};
const pierces = (cell:VolumeCell, slab:Box) => [0,1,2].every(i=>cell.max[i]>slab[i]+1e-5 && cell.min[i]<slab[i+3]-1e-5);

test("first obstruction clips full-cell volumes and an uninterrupted shaft stays tall",()=>{
  const source = sourceFor(base,roof,divider);
  const {ctx,vertical}=hall(source);
  assert(vertical?.volumeCells?.length);
  assert(vertical.volumeCells.every(cell=>!pierces(cell,divider)));
  assert(vertical.volumeCells.some(cell=>cell.min[0]>=12 && cell.min[2]===0 && cell.max[2]>=30-1e-5));
  assert(vertical.volumeCells.some(cell=>cell.max[0]<=12 && cell.min[2]>=9.5-1e-5));
  const historical = V4_EVALUATORS.find(e=>e.name==="verticallyIntegrated")!(ctx.ctx);
  const legacy = historical.evidence.layers.find(layer=>layer.id==="vi-double-volume");
  assert(legacy?.volumeCells?.length);
  assert(legacy.volumeCells.every(cell=>!pierces(cell,divider)));

  const makeSection = (x:number)=>projectLayers([vertical],p=>[p[1],p[2]],planeFromOrientation("section-x",[x,0,0]))[0];
  assert(makeSection(5).polygons.every(poly=>poly.every(p=>p[1]>=9.5-1e-5)));
  assert(makeSection(16).polygons.some(poly=>poly.some(p=>p[1]===0)));
  const plan = projectLayers([vertical],p=>[p[0],p[1]],null)[0];
  assert(plan.perimeterOnly);
});

test("a small slab between center and edge probes is caught by triangle clipping",()=>{
  const obstruction:Box=[10.15,10.15,5.5,10.25,10.25,5.75];
  const source = sourceFor(base,roof,obstruction);
  const context = buildV4Context(source,"thin-slab");
  const floor = context.field.samples.find(sample=>sample.position.join(",")==="10.5,10.5,0");
  assert(floor && floor.clearance===30);
  const cells = containedCells(context.field,context.grid,context.mesh.bounds.planDiagonal,7);
  assert(!cells.has(floor.id));
  const baseline=evaluateOpenVolumeDescriptor(source,"thin-slab");
  const layer=baseline.evidence.layers.find(item=>item.id==="ov-regions-volume");
  assert(layer?.volumeCells?.length);
  assert(layer.volumeCells.every(cell=>!pierces(cell,obstruction) && Math.abs(cell.max[2]-cell.min[2]-7)<1e-5));
  assert(Number(baseline.evidence.measurements.largestSampledClearFt3)>Number(baseline.evidence.measurements.continuousFieldVolumeFt3));
});

test("open sky and consistently wound solids cannot supply a covered clear volume",()=>{
  for (const source of [sourceFor(base), sourceFor([0,0,0,24,20,18])]) {
    assert.equal(hall(source).vertical,undefined);
    assert.equal(evaluateOpenVolumeDescriptor(source,"excluded").absoluteScore,0);
  }
});

test("verified independent approaches point toward a unique focal destination",()=>{
  const region=(id:number,x:number):RegionReview=>({id,sampleIds:[id],boundaryCells:[[x,0,0]],levelFeet:0,area:100,
    clearHeight:16,openSky:false,width:10,role:id===2?"gathering":"occupied",note:"Control"});
  const left=region(1,-4), focal=region(2,0), right=region(3,4);
  const approaches=directedApproaches([
    {from:2,to:1,state:"connected",type:"passage",path:[[0,0,0],[-4,0,0]],note:"reversed order"},
    {from:3,to:2,state:"connected",type:"passage",path:[[4,0,0],[0,0,0]],note:"forward order"},
  ],focal,new Map([[1,left],[2,focal],[3,right]]),"connected");
  assert.equal(approaches.length,2);
  assert(approaches.every(path=>path.at(-1)?.join(",")==="0,0,0"));
});
