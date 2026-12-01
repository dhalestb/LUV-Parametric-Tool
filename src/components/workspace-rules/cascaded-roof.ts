import { getLetterVolumeGeometry } from "../letterGeometry3d";
import type { CrossSection, Manifold, ManifoldToplevel } from "manifold-3d/manifold";
import type { OfficeCheck, OfficeField, OfficePlan, OfficePlate, OfficeSlot, OfficeVoid, Pt } from "./contracts";
import { outerCornerTip } from "./folded-undulating-guide-rules";

const tolerance = 1e-7;
const distance = (a: Pt, b: Pt) => Math.hypot(a[0]-b[0], a[1]-b[1]);
const side = (a: Pt, b: Pt, p: Pt) => (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);

export function insideCascadeFace(p: Pt, polygon: Pt[], includeBoundary=false, boundaryTolerance=tolerance) {
  let inside = false;
  for (let i=0; i<polygon.length; i++) {
    const a=polygon[i], b=polygon[(i+1)%polygon.length];
    if (Math.abs(side(a,b,p)) <= boundaryTolerance*distance(a,b)
      && p[0]>=Math.min(a[0],b[0])-boundaryTolerance && p[0]<=Math.max(a[0],b[0])+boundaryTolerance
      && p[1]>=Math.min(a[1],b[1])-boundaryTolerance && p[1]<=Math.max(a[1],b[1])+boundaryTolerance) return includeBoundary;
    if ((a[1]>p[1]) !== (b[1]>p[1]) && p[0]<a[0]+(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])) inside=!inside;
  }
  return inside;
}

/** Split plate edges at corners and crossings, including edited fork Ls that
 * carry a base extension across a tier rail. Keep the owning face of each piece. */
export function splitCascadeEdges(floors: OfficePlate[]) {
  const vertices: Pt[] = [];
  function vertex(point: Pt) {
    const existing = vertices.findIndex(p => distance(p, point) < tolerance);
    if (existing >= 0) return existing;
    vertices.push(point);
    return vertices.length-1;
  }
  const segments = floors.flatMap((floor,face) => floor.polygon.map((a,i) => {
    vertex(a);
    return {face,a,b:floor.polygon[(i+1)%floor.polygon.length]};
  }));
  for (let i=0; i<segments.length; i++) {
    const {face,a,b}=segments[i];
    for (const other of segments.slice(i+1)) {
      if (face===other.face) continue;
      const {a:c,b:d}=other;
      const s=side(a,b,c), t=side(a,b,d), u=side(c,d,a), v=side(c,d,b);
      if (s*t<0 && u*v<0 && Math.min(Math.abs(s),Math.abs(t))>tolerance*distance(a,b)
        && Math.min(Math.abs(u),Math.abs(v))>tolerance*distance(c,d)) {
        const fraction=u/(u-v);
        vertex([a[0]+fraction*(b[0]-a[0]),a[1]+fraction*(b[1]-a[1])]);
      }
    }
  }
  const pieces: {from:number; to:number; face:number; middle:Pt}[]=[];
  for (const {face,a,b} of segments) {
    const len = distance(a,b);
    if (len < tolerance) continue;
    const dx = (b[0]-a[0])/len, dy = (b[1]-a[1])/len;
    const along = vertices.map((p,index) => ({index, t: (p[0]-a[0])*dx+(p[1]-a[1])*dy}))
      .filter(({index,t}) => t >= -tolerance && t <= len+tolerance && Math.abs(side(a,b,vertices[index])) <= tolerance*len)
      .sort((u,v) => u.t-v.t);
    for (let j = 1; j < along.length; j++) {
      const from = along[j-1].index, to = along[j].index;
      const p=vertices[from], q=vertices[to];
      const middle: Pt=[(p[0]+q[0])/2,(p[1]+q[1])/2];
      pieces.push({from,to,face,middle});
    }
  }
  return {vertices,pieces};
}

function unionEdges(floors: OfficePlate[]) {
  const {vertices,pieces}=splitCascadeEdges(floors);
  const edges = new Map<string, {from:number; to:number; plate:OfficePlate}>();
  const internal=new Set<string>();
  for(const {from,to,face,middle} of pieces){
    if (floors.some((floor,k)=>k!==face && insideCascadeFace(middle,floor.polygon))) continue;
    const key=from+","+to;
    if(internal.has(key)) continue;
    const opposite=to+","+from;
    if(edges.delete(opposite)){
      internal.add(key);
      internal.add(opposite);
      continue;
    }
    edges.set(key,{from,to,plate:floors[face]});
  }
  return {vertices,edges};
}

/** Signed boundary segments count overlapping floor projections once, including holes. */
export function cascadeFootprintArea(floors:OfficePlate[]) {
  const {vertices,edges}=unionEdges(floors);
  let twiceArea=0;
  for(const {from,to} of edges.values()){
    const a=vertices[from], b=vertices[to];
    twiceArea+=a[0]*b[1]-a[1]*b[0];
  }
  return Math.abs(twiceArea)/2;
}

export function cascadedFloorEdges(floors: OfficePlate[]) {
  const {vertices,edges}=unionEdges(floors);
  const next = new Map(Array.from(edges.values(),edge=>[edge.from,edge] as const));
  const first = next.keys().next().value;
  if (first === undefined || next.size !== edges.size)
    throw Error("Cascaded roof needs a single continuous outer floor perimeter.");
  const outline: {a:Pt; b:Pt; plate:OfficePlate}[] = [];
  let index = first;
  do {
    const edge = next.get(index);
    if (!edge) throw Error("Cascaded roof found an open floor perimeter.");
    outline.push({a:vertices[index],b:vertices[edge.to],plate:edge.plate});
    next.delete(index);
    index = edge.to;
  } while (index !== first);
  if (next.size) throw Error("Cascaded roof found additional floor perimeter loops.");
  return outline;
}

export function cascadedPerimeterCorners(edges: ReturnType<typeof cascadedFloorEdges>): Pt[] {
  const outline=edges.map(edge=>edge.a);
  // Crossing a tier seam on a straight exterior rail does not make a roof corner.
  return outline.filter((p,i) => {
    const prev = outline[(i+outline.length-1)%outline.length], after = outline[(i+1)%outline.length];
    return Math.abs(side(prev,after,p)) > tolerance*distance(prev,after);
  });
}

export function cascadedRoofPerimeter(floors: OfficePlate[]): Pt[] {
  return cascadedPerimeterCorners(cascadedFloorEdges(floors));
}

const roofRuns=["rising","descending"] as const;
function runTiers(steps:OfficePlate[], baseZ:number, run:typeof roofRuns[number]) {
  return steps.filter(p=>p.role==="working" && (run==="rising"?p.zTop>baseZ:p.zTop<baseZ));
}

export function checkCascadeRoofGuides(roof:OfficePlate, steps:OfficePlate[], baseZ:number, slots:OfficeSlot[], cuts:OfficeVoid[]):OfficeCheck {
  const failures:string[]=[];
  for(const run of roofRuns){
    const tiers=runTiers(steps,baseZ,run);
    const matches=cuts.filter(c=>c.id===`cascade-roof-cut-${run}`);
    const cut=matches[0];
    if(!tiers.length || matches.length!==1 || !cut.cut || cut.roles?.length!==1 || cut.roles[0]!=="roof"
      || cut.plateIds?.length!==1 || cut.plateIds[0]!==roof.id){
      failures.push(`The ${run} run needs one enabled cut targeting the roof slab.`);
      continue;
    }
    const outline=cascadedRoofPerimeter(tiers);
    const first=outline.findIndex(p=>cut.polygon.length>0 && distance(p,cut.polygon[0])<tolerance);
    const tracesRun=first>=0 && outline.length===cut.polygon.length && [1,-1].some(direction=>
      cut.polygon.every((p,i)=>distance(p,outline[(first+direction*i+outline.length)%outline.length])<tolerance));
    const registered=cut.guideIndices?.length===cut.polygon.length && cut.guideIndices.every((index,i)=>{
      const s=slots[index];
      return s?.prefer==="L" && s.undulatingPlateRole==="roof" && s.rx===0 && s.ry===0
        && Math.abs(s.z-(roof.zTop-roof.thickness/2))<tolerance && distance(outerCornerTip(s),cut.polygon[i])<tolerance;
    });
    if(!tracesRun || !registered) failures.push(`The ${run} roof Ls must trace the complete finished ${run} tier outline.`);
  }
  if(cuts.length!==roofRuns.length) failures.push("The roof requires exactly two run cuts.");
  return {label:"Roof run cuts",status:failures.length?"fail":"pass",
    detail:failures.length?failures.join(" "):"Each run has an enabled roof cut traced by its roof Ls along its finished tier perimeter."};
}

/** Measure the built solid independently of the cut flags, polygons and guide report. */
export function checkFinishedCascadeRoof(wasm:ManifoldToplevel, plan:OfficePlan, solid:Manifold, own:(s:Manifold)=>Manifold):OfficeCheck[] {
  const roof=plan.plates.find(p=>p.role==="roof"), base=plan.plates.find(p=>p.id==="ground");
  if(!roof || !base) return [{label:"Roof openings",status:"fail",detail:"The base and roof are required to measure both openings."}];
  const sections:CrossSection[]=[];
  const keep=(s:CrossSection)=>{sections.push(s);return s;};
  const prism=(s:CrossSection)=>own(own(s.extrude(roof.thickness)).translate([0,0,roof.zTop-roof.thickness]));
  const checks:OfficeCheck[]=[];
  try {
    const perimeter=keep(new wasm.CrossSection([roof.polygon]));
    let remaining=perimeter;
    for(const run of roofRuns){
      const tiers=runTiers(plan.plates,base.zTop,run);
      const label=`${run==="rising"?"Rising":"Descending"} roof opening`;
      if(!tiers.length){checks.push({label,status:"fail",detail:`No ${run} tier footprint to measure.`});continue;}
      const projected=keep(wasm.CrossSection.union(tiers.map(p=>keep(new wasm.CrossSection([p.polygon])))));
      const outside=keep(projected.subtract(perimeter)).area();
      const blocked=own(solid.intersect(prism(projected)));
      const area=projected.area(), volume=blocked.volume();
      const clear=area>0 && outside<=1e-5 && blocked.status()==="NoError" && Math.abs(volume)<=Math.max(1e-6,area*roof.thickness*1e-7);
      checks.push({label,status:clear?"pass":"fail",detail:clear
        ? `The finished ${run} opening clears ${area.toFixed(2)} sq ft through all ${roof.thickness} ft of roof thickness.`
        : `The ${run} opening has ${volume.toFixed(6)} cu ft of obstruction and ${outside.toFixed(6)} sq ft outside the roof perimeter.`});
      remaining=keep(remaining.subtract(projected));
    }
    const missing=own(prism(remaining).subtract(solid));
    const volume=missing.volume(), expected=remaining.area()*roof.thickness;
    const intact=expected>0 && missing.status()==="NoError" && Math.abs(volume)<=Math.max(1e-6,expected*1e-7);
    checks.push({label:"Retained roof",status:intact?"pass":"fail",detail:intact
      ? `The remaining ${remaining.area().toFixed(2)} sq ft of roof is present at full thickness.`
      : `Expected ${expected.toFixed(6)} cu ft of retained roof. Missing volume is ${volume.toFixed(6)} cu ft.`});
    return checks;
  } finally {for(const section of sections) section.delete();}
}

/** Turn a horizontal corner L about its plate tip if either leg crosses the field. */
export function fitCascadeCornerL(guide:OfficeSlot, field:OfficeField, center:[number,number,number]):OfficeSlot {
  const vertices=getLetterVolumeGeometry("L",12).getAttribute("position");
  const roundoff=8*Number.EPSILON*Math.max(field.width,field.depth);
  function fits(slot:OfficeSlot) {
    const angle=slot.rz*Math.PI/180, cos=Math.cos(angle)*slot.scale, sin=Math.sin(angle)*slot.scale;
    for(let i=0;i<vertices.count;i++){
      const x=vertices.getX(i), y=vertices.getY(i);
      if(Math.abs(slot.x-center[0]+cos*x-sin*y)>field.width/2+roundoff ||
         Math.abs(slot.y-center[1]+sin*x+cos*y)>field.depth/2+roundoff) return false;
    }
    return true;
  }
  if(fits(guide)) return guide;
  const tip=outerCornerTip(guide);
  const nearest=Math.round(guide.rz/90)*90;
  const turn=guide.rz<nearest?-90:90;
  for(const yaw of [nearest,nearest+turn,nearest-turn,nearest+180]){
    const [dx,dy]=outerCornerTip({x:0,y:0,scale:guide.scale,rz:yaw});
    const candidate={...guide,x:tip[0]-dx,y:tip[1]-dy,rz:yaw};
    if(fits(candidate)) return candidate;
  }
  throw Error("Cascaded corner L cannot fit inside the field at its plate tip.");
}

/** Project the finished outline of each run, sharing Ls at coincident roof
 * corners and retaining the source tier L's orientation at new cut corners. */
export function cascadedRoofCuts(
  steps: OfficePlate[], groups: number[][], risingCount: number, slots: OfficeSlot[], perimeterGuides: number[],
): OfficeVoid[] {
  const roofGuides = [...perimeterGuides];
  const z = slots[roofGuides[0]].z;
  return roofRuns.map(run => {
    const start = run === "rising" ? 0 : risingCount;
    const end = run === "rising" ? risingCount : steps.length;
    const tierGuides = groups.slice(start,end).flat();
    const outline = cascadedRoofPerimeter(steps.slice(start,end));
    const guideIndices = outline.map(point => {
      const atCorner = (index: number) => distance(outerCornerTip(slots[index]), point) < tolerance;
      const existing = roofGuides.find(atCorner);
      if (existing !== undefined) return existing;
      const source = tierGuides.find(atCorner);
      if (source === undefined) throw Error(`Cascaded ${run} roof cut is missing its tier corner L.`);
      const { x, y, rz, scale } = slots[source];
      const index = slots.push({x,y,z,rx:0,ry:0,rz,scale,prefer:"L",undulatingPlateRole:"roof"})-1;
      roofGuides.push(index);
      return index;
    });
    return {id:`cascade-roof-cut-${run}`, cut:true, roles:["roof"], plateIds:["roof"], guideIndices,
      polygon:guideIndices.map(index=>outerCornerTip(slots[index]))};
  });
}
