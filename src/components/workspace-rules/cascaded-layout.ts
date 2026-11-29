import type { OfficeCheck, OfficeField, OfficePlate, Pt } from "./contracts";
import { cascadeConnectorShare, cascadeFitRule, cascadePlatformRule, cascadeSideLandingRule, type CascadeFitScore } from "./cascaded-runs";
import { anchorRunV, runFromV, runVBearing } from "./cascaded-v-guides";
import { GUIDE_CLEARANCE } from "./folded-undulating-guide-rules";

export const radians = Math.PI / 180;
export const vec = (a: number): Pt => [Math.cos(a*radians), Math.sin(a*radians)];
export const perpendicular = ([x,y]: Pt): Pt => [-y,x];
export const advance = (p: Pt, d: Pt, t: number): Pt => [p[0]+d[0]*t,p[1]+d[1]*t];
export const length = (a: Pt,b: Pt) => Math.hypot(a[0]-b[0],a[1]-b[1]);
export const bearing = (a: Pt,b: Pt) => Math.atan2(b[1]-a[1],b[0]-a[0])/radians;
export const midpoint = (a: Pt,b: Pt): Pt => [(a[0]+b[0])/2,(a[1]+b[1])/2];
export const area = (poly: Pt[]) => Math.abs(poly.reduce((sum,p,i) => {
  const q = poly[(i+1)%poly.length]; return sum + p[0]*q[1] - q[0]*p[1];
},0))/2;

function initialDescendingHeading(angle: number) {
  return 15 * Math.round(angle / 30);
}

export function resolveVHeadings(rising: Pt, descending: Pt, fitted: number[], eligible: {angle:number}[], fittedRotation: number, requested: OfficeField["cascadeBaseAngle"]) {
  const runHeading=(d:Pt)=>(Math.round(bearing([0,0],d)*1e8)/1e8+360)%360;
  const headings={positive:runHeading(rising),negative:runHeading(descending)};
  const angle=(headings.negative-headings.positive+360)%360;
  const eligibleAngle=eligible.some(f=>f.angle===angle);
  if(!eligibleAngle)
    throw Error("Cascaded rising and descending V edits must form an eligible base angle for these settings. Restore the previous settings or adjust the V directions.");
  if(headings.positive%15!==0 || headings.negative%15!==0)
    throw Error("Cascaded V arm headings must follow the 15° orientation increments.");
  const fittedHeadings=headings.positive===fitted[0] && headings.negative===fitted[1];
  const rotation=fittedHeadings ? fittedRotation : (headings.negative-initialDescendingHeading(angle)+360)%360;
  return {headings, angle, rotation, matchesRequest:requested==="auto" ? eligibleAngle : angle===requested};
}

/** The right side of a field-parallel rising run lies on the physical field edge. */
export function risingFieldEdge(positive: number, field: OfficeField, center: readonly number[]) {
  const axis = positive===0 || positive===180 ? 1 : positive===90 || positive===270 ? 0 : undefined;
  if (axis===undefined) return;
  const side = positive===90 || positive===180 ? 1 : -1;
  return {axis, side, coordinate: center[axis] + side * (axis===0 ? field.width : field.depth) / 2};
}

export function cascadeFloorCorners(field: OfficeField, center: readonly number[], edge: ReturnType<typeof risingFieldEdge>): Pt[] {
  const hx=field.width/2-GUIDE_CLEARANCE, hy=field.depth/2-GUIDE_CLEARANCE;
  return [[-hx,-hy],[hx,-hy],[hx,hy],[-hx,hy]].map(([x,y])=>{
    const point:Pt=[x+center[0],y+center[1]];
    if (edge && (point[edge.axis]-center[edge.axis])*edge.side>0) point[edge.axis]=edge.coordinate;
    return point;
  });
}

export function checkRisingEdge(ground: OfficePlate, steps: OfficePlate[], risingPlates: OfficePlate[],
  edge: ReturnType<typeof risingFieldEdge>, center: readonly number[], fromSavedGuides: boolean): OfficeCheck {
  const unextended=[...ground.polygon,...steps.flatMap(p=>p.polygon)];
  const centerOffset=([0,1] as const).map(k=>{
    const coordinates=unextended.map(p=>p[k]);
    const delta=(Math.min(...coordinates)+Math.max(...coordinates))/2-center[k];
    return Math.abs(delta)<1e-7?0:delta;
  });
  const centered=centerOffset.every(delta=>delta===0);
  const passes=edge ? risingPlates.every(p=>
    p.polygon.slice(0,2).every(q=>Math.abs(q[edge.axis]-edge.coordinate)<1e-7)) : centered || fromSavedGuides;
  return {label:"Rising edge placement",status:passes?"pass":"fail",detail:
    edge?"The outer side of every rising plate is flush with the parallel field edge.":centered
      ?"The rising run is oblique to the field edges and uses the centered placement."
      :`The oblique connector and tiers are offset from field center by X ${centerOffset[0].toFixed(2)} ft, Y ${centerOffset[1].toFixed(2)} ft before extensions.`};
}

// Place the trial Vs in units of one platform width. Their outer arms define the two rails.
export function trialRunVs(angle: number) {
  const upper=initialDescendingHeading(angle), across=perpendicular(vec(upper-angle/2));
  return [anchorRunV("rising",[-across[0],-across[1]],upper-angle),anchorRunV("descending",[0,0],upper)];
}

function measureVPair(pair:ReturnType<typeof trialRunVs>, gap:number, landingRatios:number[], stagger:number | {descending:number}) {
  const bearings=pair.map(runVBearing);
  const half=(bearings[1]-bearings[0])*radians/2;
  const shoulder = (gap + 2*Math.cos(half) - 1)/(2*Math.sin(half));
  const landings = typeof stagger==="number" ? landingRatios.map(r=>r*shoulder*stagger)
    : [stagger.descending*landingRatios[0]/landingRatios[1],stagger.descending];
  const runs = pair.map((v,i)=>{
    const direction=vec(bearings[i]), inward=v.run==="rising"?1:-1;
    const normal = perpendicular(direction);
    const atStation=(distance:number)=>advance(v.foot,direction,shoulder+landings[i]+distance);
    const guide={...v,foot:atStation(0)};
    const fork = advance(advance(v.foot,direction,shoulder),normal,inward);
    function section(distance: number): [Pt,Pt] {
      const outer = distance===0 ? guide.foot : atStation(distance);
      const inner = advance(outer,normal,inward);
      return v.run==="rising" ? [outer,inner] : [inner,outer];
    }
    return {guide,direction,fork,section};
  });
  const contacts = [pair[0].foot,...runs[0].section(0),runs[0].fork,runs[1].fork,...runs[1].section(0),pair[1].foot];
  return {contacts,runs,landings,baseArea:area(contacts),baseLength:(shoulder+Math.min(...landings))*Math.cos(half)};
}

// Opposite rotations have the same envelope. Test each distinct 15° orientation,
// preferring the smaller turn on ties.
const turns = cascadeFitRule.turns.map(degrees=>({degrees,axis:vec(degrees)}));
// A point in this polygon is a pair of dimensions in feet: platform width and
// total run length. Each field edge puts a linear limit on those dimensions.
export function clipHalfPlane(points: Pt[], xFactor: number, yFactor: number, limit: number): Pt[] {
  const clipped: Pt[] = [];
  let prev = points[points.length-1];
  let prevDistance = prev ? xFactor*prev[0] + yFactor*prev[1] - limit : 0;
  for (const point of points) {
    const distance = xFactor*point[0] + yFactor*point[1] - limit;
    const inside = distance <= 1e-10, wasInside = prevDistance <= 1e-10;
    if (inside !== wasInside) {
      const t = Math.max(0,Math.min(1,prevDistance/(prevDistance-distance)));
      clipped.push([prev[0]+t*(point[0]-prev[0]), prev[1]+t*(point[1]-prev[1])]);
    }
    if (inside) clipped.push(point);
    prev = point;
    prevDistance = distance;
  }
  return clipped;
}

function fitAlongAxis(sizes: Pt[], outline: ReturnType<typeof measureVPair>, axis: Pt, share: number, span: number) {
  const project = (p: Pt) => p[0]*axis[0] + p[1]*axis[1];
  // Each run end translates along its bearing as its length grows. The base stays fixed.
  const groups = [outline.contacts, ...outline.runs.map(run=>run.section(0))];
  const bands = groups.map((group,i)=>{
    const values = group.map(project);
    const speed = i===0 ? 0 : project(outline.runs[i-1].direction)*(i===1 ? share : 1-share);
    return {min:Math.min(...values),max:Math.max(...values),speed};
  });
  for (const high of bands) for (const low of bands) {
    sizes = clipHalfPlane(sizes,high.max-low.min,high.speed-low.speed,span);
    if (!sizes.length) return sizes;
  }
  return sizes;
}

type PlatformSize = { minimumWidth:number; minimumTierLength:number; fixedWidth?:number };

export function fitCascadePlatforms(field: OfficeField, center: Pt, pair: ReturnType<typeof trialRunVs>, wall: number,
  layout: ReturnType<typeof cascadeFitRule.layout>, size: PlatformSize, gapRatios: readonly number[], exactWallLanding: boolean) {
  const {above,below,landings,shares,seededFraction,equivalentTurn}=layout;
  const {minimum:minRetained,preferredMaximum,constrainedMaximum:maxRetained}=cascadeConnectorShare;
  const {minimumWidth,minimumTierLength}=size;
  const fieldDiagonal=Math.hypot(field.width,field.depth);
  let best: (CascadeFitScore & {outline:ReturnType<typeof measureVPair>; turn:typeof turns[number]; reaches:number[]; width:number; preferenceError:number}) | undefined;
  // Include tight and open forks. Each candidate has a strictly positive gap
  // between the inner rails, increasing away from the back of the fork.
  const candidates=gapRatios.flatMap(gap=>{
    if(exactWallLanding){
      // Fix the width for this trial so the descending landing stays exactly one wall thick.
      const fixedWidth=size.fixedWidth??Math.max(minimumWidth,(field.cascadeMinimumGap??0)/gap);
      const outline=measureVPair(pair,gap,landings,{descending:wall/fixedWidth});
      return [{gap,fixedWidth,outline}];
    }
    return cascadeFitRule.staggerFactors.map(factor=>({
      gap,fixedWidth:size.fixedWidth,outline:measureVPair(pair,gap,landings,factor)
    }));
  });
  for(const {gap,fixedWidth,outline} of candidates){
    const maxWidth=fixedWidth??fieldDiagonal;
    // The normalized fork gap scales with the finished platform width.
    const smallestWidth=Math.max(minimumWidth,cascadePlatformRule.minimum/outline.baseLength,wall/outline.landings[1],(field.cascadeMinimumGap??0)/gap);
    const minWidth=fixedWidth??smallestWidth;
    if(minWidth<smallestWidth-1e-9 || minWidth>maxWidth) continue;
    const shortRatio=outline.baseArea*(1/maxRetained-1), longRatio=outline.baseArea*(1/minRetained-1);
    const preferredRatio=outline.baseArea*(1/preferredMaximum-1);
    const sizes: Pt[]=[[minWidth,minWidth*shortRatio],[maxWidth,maxWidth*shortRatio],
      [maxWidth,maxWidth*longRatio],[minWidth,minWidth*longRatio]];
    for(const share of shares){
      const minReach=Math.max(minimumTierLength*above/share,minimumTierLength*below/(1-share));
      const eligible=clipHalfPlane(sizes,0,-1,-minReach);
      if(!eligible.length) continue;
      for(const turn of turns){
        const [c,s]=turn.axis;
        const across=fitAlongAxis(eligible,outline,[c,-s],share,field.width-2*GUIDE_CLEARANCE);
        if(!across.length) continue;
        const fits=fitAlongAxis(across,outline,[s,c],share,field.depth-2*GUIDE_CLEARANCE);
        // Floor area = baseArea * width² + width * reach. It increases in
        // both dimensions, so its maximum lies on the boundary. On each
        // edge check the endpoints and the quadratic's interior maximum.
        const consider=(width:number,reach:number)=>{
          const baseArea=outline.baseArea*width*width;
          const floorArea=baseArea+width*reach;
          const baseShare=baseArea/floorArea;
          const score={floorArea,excessShare:Math.max(0,baseShare-preferredMaximum),preferenceError:Math.abs(baseShare-seededFraction)};
          if(cascadeFitRule.prefers(score,best)){
            best={outline,turn,width,reaches:[share*reach/width,(1-share)*reach/width],...score};
          }
        };
        fits.forEach(([width,reach],i)=>{
          consider(width,reach);
          const next=fits[(i+1)%fits.length], dw=next[0]-width, dr=next[1]-reach;
          // Also test the new boundary at the preferred share. Along that
          // line area increases with width. Outside it, reach/width has
          // its extrema at the vertices of the feasible-size polygon.
          const start=reach-preferredRatio*width, end=next[1]-preferredRatio*next[0];
          if(start*end<0) {
            const t=start/(start-end);
            consider(width+t*dw,reach+t*dr);
          }
          const quadratic=dw*(outline.baseArea*dw+dr);
          if(quadratic>=0) return;
          const t=-(2*outline.baseArea*width*dw+width*dr+reach*dw)/(2*quadratic);
          if(t>0 && t<1) consider(width+t*dw,reach+t*dr);
        });
      }
    }
  }
  if(best) return place(best);

  function place(candidate: NonNullable<typeof best>) {
    const {outline,turn,reaches,width}=candidate;
    const rotation=equivalentTurn ? (turn.degrees+equivalentTurn+360)%360 : turn.degrees;
    const [c,s]=vec(rotation);
    const rotate=([x,y]:Pt):Pt=>[x*c-y*s,x*s+y*c];
    const points=[...outline.contacts,...outline.runs.flatMap((run,i)=>run.section(reaches[i]))].map(rotate);
    const xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
    const midX=(Math.min(...xs)+Math.max(...xs))/2, midY=(Math.min(...ys)+Math.max(...ys))/2;
    const headings=outline.runs.map(({guide})=>(runVBearing(guide)+rotation+360)%360);
    const edge=risingFieldEdge(headings[0],field,center);
    const origin:Pt=[center[0],center[1]];
    if(edge) {
      const mid=edge.axis===0?midX:midY;
      origin[edge.axis]=edge.coordinate-(rotate(outline.contacts[0])[edge.axis]-mid)*width;
    }
    const toField=(p:Pt):Pt=>{
      const [x,y]=rotate(p);
      return [origin[0]+(x-midX)*width,origin[1]+(y-midY)*width];
    };
    const angle=(headings[1]-headings[0]+360)%360;
    return {angle,floorArea:candidate.floorArea,excessShare:candidate.excessShare,rotation,width,
      gap:length(outline.runs[0].fork,outline.runs[1].fork)*width,
      vs:outline.runs.map(({guide},i)=>anchorRunV(guide.run,toField(guide.foot),headings[i])),
      reaches:reaches.map(reach=>reach*width)};
  }
}

export function rightOf(points: Pt[], start: Pt, end: Pt) {
  const normal=perpendicular([end[0]-start[0],end[1]-start[1]]);
  return clipHalfPlane(points,normal[0],normal[1],normal[0]*start[0]+normal[1]*start[1]);
}
export const distinct=(points:Pt[])=>points.filter((p,i)=>length(p,points[(i+1)%points.length])>1e-7);

// Keep the wall seat and both guide-defined side rails. The free end follows
// the field perimeter, including its corner if the two rails hit different sides.
export function finishTerminalPlate(plate: OfficePlate, fieldCorners: Pt[]): OfficePlate {
  const [a,b,c,d]=plate.polygon;
  const footprint=distinct(rightOf(rightOf(rightOf(fieldCorners,b,a),d,c),a,d));
  if (Math.abs(area(footprint)-area(plate.polygon))<1e-8) return plate;
  const first=footprint.findIndex(p=>length(p,a)<1e-7);
  if(first<0 || length(footprint[(first+footprint.length-1)%footprint.length],d)>1e-7)
    throw Error("Cascaded terminal plate must retain both receiving edge guides.");
  const ordered=[...footprint.slice(first),...footprint.slice(0,first)];
  return {...plate,polygon:[a,...ordered.slice(1,-1),d]};
}

export function workspaceExtensions(ground: OfficePlate, fieldCorners: Pt[]): OfficePlate[] {
  const base=ground.polygon;
  const across=bearing(base[0],base[7]);
  const forward=vec(across-90);
  const exterior=(i:number)=>rightOf(fieldCorners,base[i],base[(i+1)%base.length]);
  // At base level the fill runs from the fork's back edge all the way to
  // the field boundary, between the two inner edges of the stepped runs.
  const pocket=distinct(rightOf(rightOf(exterior(2),base[3],base[4]),base[4],base[5]));
  const first=pocket.findIndex(p=>length(p,base[3])<1e-7);
  if(first<0 || length(pocket[(first+pocket.length-1)%pocket.length],base[4])>1e-7)
    throw Error("Cascaded base fill must reach both inner fork guides.");
  const ordered=[...pocket.slice(first),...pocket.slice(0,first)];
  const infill={...ground,id:"cascade-fork-infill",polygon:[base[3],...ordered.slice(1,-1),base[4]]};

  // Keep an existing outside landing when the original area rule selected it.
  // A landing inside the fork is already contained in the complete infill.
  const outside=[exterior(0),exterior(6),exterior(7)];
  const sideIndex=cascadeSideLandingRule.select([area(outside[0]),area(outside[1]),area(outside[2]),
    area(rightOf(exterior(2),base[3],advance(base[3],forward,1))),
    area(rightOf(exterior(4),base[4],advance(base[4],forward,-1)))]);
  const extensions=[infill];
  // A selected side landing ends at the line through the two back L tips.
  const side=sideIndex===undefined ? [] : distinct(rightOf(outside[sideIndex],base[0],base[7]));
  const hasSide=area(side)>1e-7;
  if(hasSide) extensions.push({...ground,id:"cascade-workspace-extension",polygon:side});

  // Continue the exposed plate edges behind their back Ls. Where a side
  // landing already reaches the field, its field edge bounds the return.
  let rear=outside[2];
  if(!hasSide || sideIndex!==0) rear=rightOf(rear,base[1],base[0]);
  if(!hasSide || sideIndex!==1) rear=rightOf(rear,base[7],base[6]);
  rear=distinct(rear);
  if(area(rear)>1e-7) extensions.push({...ground,id:"cascade-rear-extension",polygon:rear});
  return extensions;
}

type Run = ReturnType<typeof runFromV>;

export function forkOffset(gap: number, width: number, halfAngle: number) {
  return (gap + width * (2 * Math.cos(halfAngle) - 1)) / (2 * Math.sin(halfAngle));
}

export function connectorCorners(rise: Run, fall: Run, risingHeading: number, angle: number, width: number, shoulder: number): Pt[] {
  // Recover the two back corners on the V rails where they are one platform
  // width apart, measured perpendicular to the bisector of the fork.
  const transverse=perpendicular(vec(risingHeading+angle/2));
  const other=advance(fall.start,transverse,-width);
  const cross2=(a:Pt,b:Pt)=>a[0]*b[1]-a[1]*b[0];
  const backDistance=cross2([other[0]-rise.start[0],other[1]-rise.start[1]],fall.direction)/cross2(rise.direction,fall.direction);
  const back=advance(rise.start,rise.direction,backDistance), otherBack=advance(back,transverse,width);
  const fork=(p:Pt,d:Pt,inward:number)=>advance(advance(p,d,shoulder),perpendicular(d),inward);
  return [back,...rise.section(0),fork(back,rise.direction,width),
    fork(otherBack,fall.direction,-width),...fall.section(0),otherBack];
}

export function tierSections(runs: Run[], counts: number[]) {
  return runs.map((run,i) => Array.from({length: counts[i]+1}, (_,j) => run.section(run.reach*j/counts[i])));
}
