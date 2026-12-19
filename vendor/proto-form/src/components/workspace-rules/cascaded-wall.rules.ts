import { advance } from "./cascaded-layout";
import type { OfficePlan, OfficePlate, OfficeSlot, Pt } from "./contracts";
import { cascadedFloorEdges, cascadedPerimeterCorners, insideCascadeFace, splitCascadeEdges } from "./cascaded-roof";
import { cascadeWallKeys, wallTip } from "./cascaded-wall-guides";
import { outerCornerTip } from "./folded-undulating-guide-rules";

type Edge = [Pt, Pt];
type PlateFace = OfficePlate & { midplane: number };
type Seam = { edge: Edge; lower: PlateFace; higher: PlateFace; inward: Pt };
type Datum = NonNullable<OfficePlate["cascadeEdgeWall"]>["datum"];
export type CascadePanelSeat = {
  edge: Edge; boundary: Pt[]; receiver: string; lowerReceiver?: string;
  upperReceiver?: "roof";
  datum: Datum; bottom: number; top: number; key: string;
  parent?: {key: string; start: number; end: number};
  roofJoints?: [boolean,boolean];
};

const tolerance=1e-7;
const distance=(a:Pt,b:Pt)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const edges=(polygon:Pt[]):Edge[]=>polygon.map((a,i)=>[a,polygon[(i+1)%polygon.length]]);
const heading=([a,b]:Edge)=>Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI;

function onEdge(p:Pt,[a,b]:Edge) {
  return Math.abs((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]))<=tolerance*distance(a,b)
    && [0,1].every(k=>p[k]>=Math.min(a[k],b[k])-tolerance && p[k]<=Math.max(a[k],b[k])+tolerance);
}

/** The plate supplies only identity and slab depth. All plan coordinates and heights come from its ordered Ls. */
function readPlate(slots:OfficeSlot[], plate:Pick<OfficePlate,"id"|"role"|"thickness">, loop:number[]):PlateFace {
  const letters=loop.map(i=>slots[i]);
  const midplane=letters[0]?.z;
  if(letters.length<3 || !Number.isFinite(midplane) || letters.some(s=>!s || s.prefer!=="L" || s.rx!==0 || s.ry!==0
    || ![s.x,s.y,s.z,s.rz,s.scale].every(Number.isFinite) || s.scale<=0 || Math.abs(s.z-midplane)>tolerance))
    throw Error(`Cascaded walls need a level loop of horizontal plate Ls for ${plate.id}.`);
  return {id:plate.id,role:plate.role,thickness:plate.thickness,midplane,zTop:midplane+plate.thickness/2,
    polygon:letters.map(outerCornerTip)};
}

/** Each tier meets its neighbor toward base level on a pair of matching, opposite-facing L edges. */
function sharedSteps(base:PlateFace, tiers:PlateFace[]):Seam[] {
  const floors=[base,...tiers];
  return tiers.map(tier=>{
    const rising=tier.midplane>base.midplane;
    const matches:Seam[]=[];
    for(const neighbor of floors){
      if(rising ? neighbor.midplane<base.midplane || neighbor.midplane>=tier.midplane :
        neighbor.midplane>base.midplane || neighbor.midplane<=tier.midplane) continue;
      for(const [a,b] of edges(tier.polygon)){
        if(!edges(neighbor.polygon).some(([c,d])=>distance(a,d)<tolerance && distance(b,c)<tolerance)) continue;
        const edge:Edge=rising?[b,a]:[a,b];
        const [from,to]=edge, span=distance(from,to);
        const inward:Pt=[(to[1]-from[1])/span,(from[0]-to[0])/span];
        matches.push({edge,inward,lower:rising?neighbor:tier,higher:rising?tier:neighbor});
      }
    }
    if(matches.length!==1) throw Error(`Cascaded tier ${tier.id} needs one shared plate-L edge toward the base.`);
    return matches[0];
  });
}

function edgeSeats(base:PlateFace, tiers:PlateFace[], fills:PlateFace[], roof:PlateFace, seams:Seam[],
  headings:{positive:number;negative:number}):CascadePanelSeat[] {
  const outline=cascadedFloorEdges([base,...tiers,...fills]);
  const baseBoundary=cascadedPerimeterCorners(cascadedFloorEdges([base,...fills]));
  const floor=Math.min(...tiers.map(p=>p.midplane-p.thickness/2));
  const keyFor=cascadeWallKeys(tiers,base,headings);
  const panels:CascadePanelSeat[]=[];
  function seat(edge:Edge,host:PlateFace,datum:Datum,lower?:PlateFace,key?:string,parent?:CascadePanelSeat["parent"],underOpening=false){
    const bottom=lower?lower.zTop:datum==="base"?base.zTop:floor;
    const upper=host===base && datum==="field-floor" && !underOpening ? roof : host;
    if(upper.midplane-upper.thickness/2<=bottom+tolerance) return;
    panels.push({edge,boundary:host===base?baseBoundary:host.polygon,receiver:host.id,lowerReceiver:lower?.id,
      upperReceiver:upper===roof?"roof":undefined,datum,bottom,top:upper.midplane,key:key??keyFor(host.id,heading(edge),lower?.id),parent,
      roofJoints:host===base && parent?[parent.start>0,parent.end<1]:undefined});
  }

  // A straight run of coplanar base/extension edges is one exterior wall.
  const breaks=outline.filter(({a,b,plate},i)=>{
    const prev=outline[(i+outline.length-1)%outline.length];
    return (plate.role==="ground")!==(prev.plate.role==="ground") ||
      Math.abs((a[0]-prev.a[0])*(b[1]-a[1])-(a[1]-prev.a[1])*(b[0]-a[0]))>tolerance*distance(prev.a,b);
  });
  breaks.forEach(({a,plate},i)=>{
    if(plate.role!=="ground") return;
    const b=breaks[(i+1)%breaks.length].a, edge:Edge=[a,b];
    // The floor outline already splits at every tier contact. Raise only the
    // portions backed by solid roof, keeping the full lower wall at the base.
    const pieces=outline.filter(p=>onEdge(p.a,edge) && onEdge(p.b,edge))
      .sort((p,q)=>distance(a,p.a)-distance(a,q.a));
    const spans:{edge:Edge;opening:boolean}[]=[];
    for(const part of pieces){
      const mid:Pt=[(part.a[0]+part.b[0])/2,(part.a[1]+part.b[1])/2];
      const opening=tiers.some(t=>insideCascadeFace(mid,t.polygon,true));
      const last=spans[spans.length-1];
      if(last && last.opening===opening) last.edge[1]=part.b;
      else spans.push({edge:[part.a,part.b],opening});
    }
    if(spans.length<=1){
      seat(edge,base,"field-floor",undefined,undefined,undefined,spans[0]?.opening);
      return;
    }
    const key=keyFor(base.id,heading(edge)), length=distance(a,b);
    spans.forEach((span,j)=>seat(span.edge,base,"field-floor",undefined,`${key}/roof-${j}`,
      {key,start:distance(a,span.edge[0])/length,end:distance(a,span.edge[1])/length},span.opening));
  });
  for(const tier of tiers) for(const edge of edges(tier.polygon)){
    const [a,b]=edge;
    if(seams.some(s=>(s.lower.id===tier.id || s.higher.id===tier.id) && onEdge(a,s.edge) && onEdge(b,s.edge))) continue;
    if(tier.midplane<base.midplane){seat(edge,tier,"field-floor");continue;}
    const exposed=outline.filter(p=>p.plate===tier && onEdge(p.a,edge) && onEdge(p.b,edge));
    if(!exposed.length){seat(edge,tier,"base");continue;}
    // Where a moved landing covers part of a rail, split it at the L-defined contact.
    const span=distance(a,b), segments:{start:number;end:number;datum:Datum}[]=[];
    function add(start:number,end:number,datum:Datum){
      if(end-start<tolerance) return;
      const last=segments[segments.length-1];
      if(last?.datum===datum) last.end=end;
      else segments.push({start,end,datum});
    }
    let cursor=0;
    for(const part of exposed.sort((p,q)=>distance(a,p.a)-distance(a,q.a))){
      const start=distance(a,part.a),end=distance(a,part.b);
      add(cursor,start,"base");add(start,end,"field-floor");cursor=end;
    }
    add(cursor,span,"base");
    const key=keyFor(tier.id,heading(edge));
    const at=(t:number):Pt=>t<tolerance?a:span-t<tolerance?b:[a[0]+(b[0]-a[0])*t/span,a[1]+(b[1]-a[1])*t/span];
    segments.forEach(({start,end,datum},i)=>{
      const parent=segments.length>1?{key,start:start/span,end:end/span}:undefined;
      seat([at(start),at(end)],tier,datum,undefined,parent?`${key}/span-${i}`:key,parent);
    });
  }

  // A base edge over a descending terrace is exposed in elevation even when internal in plan.
  const descending=tiers.filter(p=>p.midplane<base.midplane);
  const {vertices,pieces}=splitCascadeEdges([{...base,polygon:baseBoundary},...descending]);
  for(const {from,to,face,middle} of pieces){
    if(face!==0) continue;
    const lower=descending.find(p=>insideCascadeFace(middle,p.polygon,true));
    if(!lower || seams.some(s=>s.higher.id===base.id && s.lower.id===lower.id && onEdge(middle,s.edge))) continue;
    seat([vertices[from],vertices[to]],base,"terrace",lower);
  }
  return panels;
}

type ExpectedPanel = {id:string; edge:Edge; receivers:(string|undefined)[]; polygon:Pt[]; bottom:number; top:number};

// The receiving plate clips the panel on its outer face. Measure contact
// along that original edge, independently of any edits to the upright Ls.
function uncoveredLength([a,b]:Edge, polygon:Pt[]) {
  const span=distance(a,b), dx=(b[0]-a[0])/span, dy=(b[1]-a[1])/span;
  const station=(p:Pt)=>(p[0]-a[0])*dx+(p[1]-a[1])*dy;
  const onLine=(p:Pt)=>Math.abs((p[1]-a[1])*dx-(p[0]-a[0])*dy)<=tolerance;
  const intervals=edges(polygon).filter(([p,q])=>onLine(p) && onLine(q)).map(([p,q])=>{
    const x=station(p),y=station(q);
    return [Math.max(0,Math.min(x,y)),Math.min(span,Math.max(x,y))];
  }).sort((left,right)=>left[0]-right[0]);
  let end=0, covered=0;
  for(const [from,to] of intervals){
    covered+=Math.max(0,to-Math.max(end,from));
    end=Math.max(end,to);
  }
  return span-covered;
}

/** Partition the actual line between the two upright L tips, which sits inside the plate edge. */
function roofSpans([a,b]:Edge, openings:Pt[][]) {
  const dx=b[0]-a[0], dy=b[1]-a[1], span=distance(a,b);
  const stations=[0,1];
  function record(t:number) { if(t*span>tolerance && (1-t)*span>tolerance) stations.push(t); }
  for(const polygon of openings) for(const [p,q] of edges(polygon)){
    const ex=q[0]-p[0], ey=q[1]-p[1], px=p[0]-a[0], py=p[1]-a[1];
    const cross=dx*ey-dy*ex;
    if(Math.abs(cross)<=Number.EPSILON*span*distance(p,q)*8){
      if(Math.abs(dx*py-dy*px)<=tolerance*span && span>tolerance){
        record((px*dx+py*dy)/(span*span));
        record(((q[0]-a[0])*dx+(q[1]-a[1])*dy)/(span*span));
      }
      continue;
    }
    const u=(px*dy-py*dx)/cross;
    if(u>=0 && u<=1) record((px*ey-py*ex)/cross);
  }
  stations.sort((u,v)=>u-v);
  const spans:{start:number; end:number; opening:boolean}[]=[];
  let start=0;
  for(const end of stations.slice(1)){
    if(end<1 && (end-start)*span<=tolerance) continue;
    const mid=(start+end)/2;
    const opening=openings.some(p=>insideCascadeFace([a[0]+dx*mid,a[1]+dy*mid],p,true));
    const last=spans[spans.length-1];
    if(last && last.opening===opening) last.end=end;
    else if(end>start) spans.push({start,end,opening});
    start=end;
  }
  return spans;
}

/** A panel under an opening ends at the base. Its neighbor seats against the solid roof. */
function splitAtRoofOpenings(seat: CascadePanelSeat, frame: {midEdge:Pt[]; span:number; along:Pt},
  startInset: number, openings: Pt[][], baseMidplane: number): CascadePanelSeat[] {
  if(!seat.upperReceiver) return [seat];
  const {midEdge,span,along}=frame;
  const spans=roofSpans([midEdge[0],midEdge[1]],openings);
  if(!spans.some(s=>s.opening)) return [seat];
  const [a,b]=seat.edge;
  const at=(t:number):Pt=>t===0?a:t===1?b:advance(a,along,t*span);
  // Project the tip-line intersections back to the exterior edge. Each child
  // spans its full share of that edge, including the original corner insets.
  const fraction=(t:number)=>t===0?0:t===1?1:(startInset+t*distance(midEdge[0],midEdge[1]))/span;
  return spans.map(({start,end,opening},i)=>{
    const from=fraction(start),to=fraction(end);
    const key=spans.length===1?seat.key:`${seat.key}/inset-${i}`;
    return {...seat,key,edge:[at(from),at(to)],top:opening?baseMidplane:seat.top,
      ...(key!==seat.key?{parent:{key:seat.key,start:from,end:to}}:{}),
      roofJoints:[start>0 || !!seat.roofJoints?.[0],end<1 || !!seat.roofJoints?.[1]],
      upperReceiver:opening?undefined:seat.upperReceiver};
  });
}

function roofSeatConflict(tip:Pt, roof:Pt[], cuts:{id:string;polygon:Pt[]}[]) {
  const opening=cuts.find(c=>insideCascadeFace(tip,c.polygon,true));
  if(opening) return `at the ${opening.id.includes("descending")?"descending":"rising"} roof opening`;
  if(!insideCascadeFace(tip,roof)) return "at or beyond the roof perimeter";
}

/** Keep the plate-defined cross-section at each shared end while allowing the Ls to slide within the panel. */
function editedJointClip(seat:CascadePanelSeat, before:Pt[], after:Pt[], cuts:OfficePlan["voids"],
  nominalStrip:Pt[], clipToPlate:(strip:Pt[])=>Pt[]) {
  const joints=seat.roofJoints!;
  const [a,b]=seat.edge, length=distance(a,b);
  const dx=(b[0]-a[0])/length, dy=(b[1]-a[1])/length;
  const station=(p:Pt,origin:Pt)=>(p[0]-origin[0])*dx+(p[1]-origin[1])*dy;
  const name=`Cascaded wall ${seat.key}`;
  const letters=(end:number)=>`lower L ${end+1} / upper L ${4-end}`;
  after.forEach((tip,i)=>{
    const crossed=joints.some((joint,j)=>joint && (j===0?1:-1)*station(tip,seat.edge[j]) < -tolerance);
    if(crossed || cuts.some(c=>insideCascadeFace(tip,c.polygon,true)!==insideCascadeFace(before[i],c.polygon,true)))
      throw Error(`${name}, ${letters(i)}, crosses the roof-opening edge. Keep the tip on its panel’s side or move the defining plate L to relocate the split.`);
  });
  const openings=cuts.map(c=>c.polygon);
  const previous=roofSpans([before[0],before[1]],openings);
  if(previous.length===1 && roofSpans([after[0],after[1]],openings).some(s=>s.opening!==previous[0].opening))
    throw Error(`${name}: the span between upper Ls 3 and 4 crosses the roof-opening edge. Keep both ends on the same receiving span.`);

  function endFace(polygon:Pt[],origin:Pt) {
    const depths=polygon.filter(p=>Math.abs(station(p,origin))<=tolerance)
      .map(p=>-(p[0]-origin[0])*dy+(p[1]-origin[1])*dx);
    return depths.length>=2?[Math.min(...depths),Math.max(...depths)]:undefined;
  }
  const nominal=clipToPlate(nominalStrip);
  const runX=after[1][0]-after[0][0], runY=after[1][1]-after[0][1];
  const advance=runX*dx+runY*dy; // wallFrame already enforces a positive span.
  return (strip:Pt[])=>{
    const capped=strip.slice();
    joints.forEach((joint,j)=>{
      if(!joint) return;
      // Extend or trim both parallel sides to the same plane as the neighboring panel.
      for(const i of [j,3-j]){
        const t=station(strip[i],seat.edge[j])/advance;
        capped[i]=[strip[i][0]-t*runX,strip[i][1]-t*runY];
      }
    });
    const polygon=clipToPlate(capped);
    joints.forEach((joint,j)=>{
      if(!joint) return;
      const expected=endFace(nominal,seat.edge[j]),actual=endFace(polygon,seat.edge[j]);
      if(!actual || !expected || expected.some((d,k)=>Math.abs(d-actual[k])>tolerance))
        throw Error(`${name}: the saved wall Ls leave an unmatched end face at the roof-opening edge (${letters(j)}). Keep the full wall thickness in contact with the adjoining panel.`);
    });
    return polygon;
  };
}

/** Check even a previously saved plan against the profile actually extruded for the roof. */
export function assertCascadeRoofSeats(plan:OfficePlan, roof:OfficePlate, loops:Pt[][]) {
  for(const wall of plan.plates){
    const seat=wall.cascadeEdgeWall;
    if(seat?.upperReceiver!=="roof") continue;
    for(const [corner,index] of seat.guides.slice(2).entries()){
      const [x,y,z]=wallTip(plan.slots[index]);
      const onSlab=loops.filter(loop=>insideCascadeFace([x,y],loop)).length%2===1;
      if(!onSlab || z<roof.zTop-roof.thickness || z>roof.zTop)
        throw Error(`Cascaded ${wall.id}, upper L ${corner+3} (slot ${index}), cannot meet solid roof. Check its position against the carved roof.`);
    }
  }
}

function followsBoundary(points:Pt[], outline:Pt[]) {
  const boundary=edges(outline);
  return points.length>=3 && edges(points).every(([a,b])=>
    [a,[(a[0]+b[0])/2,(a[1]+b[1])/2] as Pt].every(p=>boundary.some(edge=>onEdge(p,edge))));
}

/** Compare the built panels to the complete list of plate-L seats, including clipped, edited ends. */
function comparePanels(plates:OfficePlate[], expected:ExpectedPanel[]) {
  const actual=plates.filter(p=>p.role==="wall");
  const unmatched=new Set(actual);
  const failures:string[]=[];
  for(const seat of expected){
    const wall=actual.find(p=>p.id===seat.id);
    if(!wall){failures.push(seat.id+" missing");continue;}
    unmatched.delete(wall);
    const missing=uncoveredLength(seat.edge,wall.polygon);
    if(missing>tolerance) failures.push(`${seat.id} leaves ${Number(missing.toPrecision(4))} ft of its plate edge uncovered`);
    const edge=wall.cascadeEdgeWall;
    const receivers=edge?[edge.receiver,edge.datum,edge.lowerReceiver,edge.upperReceiver]:wall.undulatingWall?.receivers;
    if(!receivers || receivers.length!==seat.receivers.length || !receivers.every((r,i)=>r===seat.receivers[i])
      || !(Math.abs(wall.zTop-seat.top)<=tolerance && Math.abs(wall.zTop-wall.thickness-seat.bottom)<=tolerance)
      || !followsBoundary(seat.polygon,wall.polygon) || !followsBoundary(wall.polygon,seat.polygon))
      failures.push(seat.id+" endpoints, outline or receiving elevation");
  }
  return [...failures,...Array.from(unmatched,p=>p.id+" unexpected")];
}

export const cascadeWallRules = {
  readPlate, sharedSteps, edgeSeats, comparePanels, roofSpans, splitAtRoofOpenings, roofSeatConflict, editedJointClip,
  buildBinding: {title:"Build step and edge walls",labels:["Wall edge coverage"],requirements:[
    "Match opposite edges of the horizontal plate L loops to make one riser per tier seam. Trace the exposed perimeter of the base, extensions and tiers. Split a rail wherever its adjoining plate changes. Draw each wall from its upright Ls and trim its selected thickness to the receiving plate. Verify continuous wall contact along the entire edge defined by the plate Ls, including after a wall-guide edit."
  ]},
  seatBinding: {title:"Seat the walls at their reference elevations",labels:["Wall seats","Edge wall seats"],requirements:[
    "Seat risers between adjoining plate L midplanes. Split exposed base and extension walls where the line between their inset upright Ls crosses a roof opening. Raise the covered spans to the roof midplane and stop the spans under an opening at the base midplane. After a saved wall L edit, terminate both panels at the plate-defined split and verify full-thickness contact across their shared end face. Flag the L pair if a tip crosses the opening edge, or if the edited rails cannot close the joint. Each upper roof L must land on retained roof material. Flag the wall and L if a saved edit prevents that contact. Trim wall thickness at the roof underside to keep both openings clear. Keep terrace walls seated on their receiving floors. Start exterior walls at the field floor, covered rising edges at the base surface, and pocket walls at the adjoining terrace surface. Omit panels already seated on their lower reference."
  ]},
};
