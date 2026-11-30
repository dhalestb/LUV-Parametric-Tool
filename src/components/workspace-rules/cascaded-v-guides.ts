import { getLetterVolumeGeometry } from "../letterGeometry3d";
import type { IntersectionPlacement } from "../architecturalConnections";
import type { CascadeRunGuide, OfficeField, OfficeSlot, Pt } from "./contracts";
import { GUIDE_CLEARANCE, letterBounds, outerCornerTip, rotate } from "./folded-undulating-guide-rules";

type Run = CascadeRunGuide["run"];
type Edge = { foot: Pt; tip: Pt };
/** Horizontal letter pose anchored at the foot of its selected outer arm. */
type RunV = { run: Run; foot: Pt; rz: number };

// Read the longitudinal edge of the rendered V's outer side face. The
// bevel and centering of the extruded glyph are included in these points.
function outerArm(run: Run): Edge {
  const position = getLetterVolumeGeometry("V", 12).getAttribute("position");
  const side = run === "rising" ? 1 : -1;
  let best: Edge | undefined;
  for (let i = 0; i < position.count; i += 3) {
    const vertices = [i, i+1, i+2];
    const vertical = vertices.some((v,j) => {
      const w = vertices[(j+1)%3];
      return position.getX(v) === position.getX(w) && position.getY(v) === position.getY(w)
        && position.getZ(v) !== position.getZ(w);
    });
    if (!vertical) continue;
    const points = vertices.map((v): Pt => [position.getX(v), position.getY(v)]).sort((a,b)=>a[1]-b[1]);
    const [foot,,tip] = points;
    if (tip[1] <= foot[1] || foot[0]*side <= 0 || (tip[0]-foot[0])*side <= 0) continue;
    if (!best || tip[0]*side > best.tip[0]*side) best = {foot,tip};
  }
  if (!best) throw Error("Cannot read the outer arm of the Cascaded V guide.");
  return best;
}

const arms: Partial<Record<Run,Edge>> = {};

export function anchorRunV(run: Run, start: Pt, heading: number): RunV {
  const {foot,tip} = arms[run] ??= outerArm(run);
  const rz = heading - Math.atan2(tip[1]-foot[1],tip[0]-foot[0])*180/Math.PI;
  return {run,foot:start,rz};
}

function armVector(run: Run, rz: number) {
  const {foot,tip} = arms[run] ??= outerArm(run);
  return rotate([tip[0]-foot[0],tip[1]-foot[1]],rz);
}

export function runVBearing(v: RunV) {
  const [dx,dy]=armVector(v.run,v.rz);
  // The fitter tests discrete orientations. Remove trig roundoff at their boundaries.
  return Math.round(Math.atan2(dy,dx)*180/Math.PI*1e8)/1e8;
}

export function placeRunV(v: RunV, scale: number, z: number, layout: string, seed: number): OfficeSlot {
  const {foot} = arms[v.run] ??= outerArm(v.run);
  const offset = rotate([foot[0]*scale,foot[1]*scale],v.rz);
  return {prefer:"V",cascadeRunGuide:{run:v.run,layout,seed},x:v.foot[0]-offset[0],y:v.foot[1]-offset[1],z,rx:0,ry:0,rz:v.rz,scale};
}

export function worldArmFoot(slot: Pick<OfficeSlot,"x"|"y"|"rz"|"scale"|"cascadeRunGuide">): Pt {
  const run = slot.cascadeRunGuide!.run;
  const {foot} = arms[run] ??= outerArm(run);
  const offset = rotate([foot[0]*slot.scale,foot[1]*slot.scale],slot.rz);
  return [slot.x+offset[0],slot.y+offset[1]];
}

/** Use the beveled glyph and the same slab-depth scale as the emitted letter. */
export function checkRunVBounds(slot:OfficeSlot, field:OfficeField, center:[number,number,number], slab:number) {
  const position=getLetterVolumeGeometry("V",12).getAttribute("position"),box=letterBounds();
  const depth=(slab-2*GUIDE_CLEARANCE)/(box.max.z-box.min.z);
  const angle=slot.rz*Math.PI/180,c=Math.cos(angle)*slot.scale,s=Math.sin(angle)*slot.scale;
  const tolerance=8*Number.EPSILON*Math.max(field.width,field.depth);
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i);
    if(Math.abs(slot.x-center[0]+c*x-s*y)>field.width/2+tolerance ||
       Math.abs(slot.y-center[1]+s*x+c*y)>field.depth/2+tolerance ||
       Math.abs(slot.z-center[2]+depth*position.getZ(i))>field.height/2)
      throw Error(`Cascaded ${slot.cascadeRunGuide!.run} V extends outside the selected field. Reduce its size or move its outer-arm foot inward.`);
  }
}

export function runFromV(slot: OfficeSlot, width: number, reach: number) {
  const run = slot.cascadeRunGuide!.run;
  const start = worldArmFoot(slot);
  const [dx,dy] = armVector(run,slot.rz);
  const norm = Math.hypot(dx,dy);
  const direction: Pt = [dx/norm,dy/norm];
  const inward = run === "rising" ? width : -width;
  function section(distance: number): [Pt,Pt] {
    const outer: Pt = [start[0]+direction[0]*distance,start[1]+direction[1]*distance];
    const inner: Pt = [outer[0]-direction[1]*inward,outer[1]+direction[0]*inward];
    return run === "rising" ? [outer,inner] : [inner,outer];
  }
  return {start,direction,reach,section};
}

/** Stored layouts include the guide size after the feet, headings, width and reaches. */
export function sameRunFit(saved: string | undefined, current: string) {
  if (!saved) return false;
  if (saved === current) return true;
  try {
    const previous=JSON.parse(saved), next=JSON.parse(current);
    return Array.isArray(previous) && previous.length===5 && Number.isFinite(previous[4])
      && JSON.stringify(previous.slice(0,4))===JSON.stringify(next.slice(0,4));
  } catch { return false; }
}

export function restoreRunVs(placed: OfficeSlot[], source: IntersectionPlacement[]) {
  const saved = source.filter(p=>p.cascadeRunGuide);
  if (!saved.length) return placed; // New designs and earlier L-only studies.
  if (saved.length !== 2 || !placed.every(s=>saved.some(p=>p.cascadeRunGuide!.run===s.cascadeRunGuide!.run)))
    throw Error("Cascaded needs one rising V and one descending V.");
  if (saved.some(p=>p.letter!=="V" || p.rx!==0 || p.ry!==0 || p.scaleX!==1 || p.scaleY!==1 || !Number.isFinite(p.scale) || p.scale<=0))
    throw Error("Both Cascaded run guides must be horizontal V letters with uniform plan scale.");
  if (saved[0].cascadeRunGuide!.layout !== saved[1].cascadeRunGuide!.layout)
    throw Error("Both Cascaded V guides must belong to the same layout.");
  const previous=saved[0].cascadeRunGuide!.layout, current=placed[0].cascadeRunGuide!.layout;
  // A refit can rotate a run or resize its default glyph. Transfer only the authored
  // displacement, angle and in-plane size factor from the original fitted arm.
  let fit;
  try { fit=JSON.parse(previous); } catch { /* validated below */ }
  if(!Array.isArray(fit) || !Number.isFinite(fit[4]) || fit[4]<=0 ||
    ![0,1].every(i=>Array.isArray(fit[0]?.[i]) && fit[0][i].length===2 && fit[0][i].every(Number.isFinite) && Number.isFinite(fit[1]?.[i])))
    throw Error("Cascaded cannot transfer the saved V edits without their original fitted arms. Reopen the original study or choose New Design.");
  const baseRef=source.find(p=>p.undulatingPlateRole==="ground" && p.cascadeGuideReference?.size)?.cascadeGuideReference;
  const tolerance=1e-7;
  const angleDelta=(a:number,b:number)=>((a-b)%360+540)%360-180;
  const frames=placed.map((s,i)=>{
    const run=s.cascadeRunGuide!.run, p=saved.find(v=>v.cascadeRunGuide!.run===run)!;
    const before:Pt=fit[0][i], oldYaw=anchorRunV(run,before,fit[1][i]).rz;
    const foot=p.cascadeGuideReference?.foot??before;
    const heading=source.find(q=>q.cascadeCorner?.key===run+":0/1")?.cascadeCorner?.heading??fit[1][i];
    const savedYaw=anchorRunV(run,foot,heading).rz;
    const shift=rotate([foot[0]-before[0],foot[1]-before[1]],s.rz-oldYaw);
    const start=worldArmFoot(s);
    const entered=worldArmFoot(p);
    const edited=Math.abs(angleDelta(p.rz,savedYaw))>tolerance || Math.hypot(entered[0]-foot[0],entered[1]-foot[1])>tolerance;
    return {p,before,oldYaw,start,entered,edited,savedYaw,targetYaw:savedYaw+(s.rz-oldYaw),target:[start[0]+shift[0],start[1]+shift[1]] as Pt};
  });
  // A rigid edit of both refitted Vs has one turn and preserves the vector
  // between their feet. Read that pair in its common frame, including 180° turns.
  const [a,b]=frames, pairTurn=angleDelta(a.p.rz,a.targetYaw);
  const axis=rotate([b.target[0]-a.target[0],b.target[1]-a.target[1]],pairTurn);
  const refittedPair=previous!==current && frames.some(f=>f.edited)
    && Math.abs(angleDelta(b.p.rz-b.targetYaw,pairTurn))<=tolerance
    && Math.hypot(b.entered[0]-a.entered[0]-axis[0],b.entered[1]-a.entered[1]-axis[1])<=tolerance;
  return placed.map((s,index)=>{
    const {run,layout,seed}=s.cascadeRunGuide!;
    const {p,before,oldYaw,start,entered,savedYaw,targetYaw,target:refitted}=frames[index];
    const turn=angleDelta(p.rz,oldYaw);
    // The V and ground L share a physical slab depth. This recovers the saved
    // V size even for archives written before it had an editable size control.
    const ref=p.cascadeGuideReference;
    const savedSize=baseRef?.size && baseRef.scaleZ && ref?.scaleZ ? baseRef.size*baseRef.scaleZ/ref.scaleZ : fit[4];
    const resized=Math.abs(p.scale-savedSize)>tolerance;
    const size=previous===current||resized ? p.scale : p.scale===fit[4]?s.scale:s.scale*(p.scale/fit[4]);
    let foot=entered;
    if(resized && ref?.foot){
      const original=worldArmFoot({...p,scale:savedSize});
      if(Math.hypot(original[0]-ref.foot[0],original[1]-ref.foot[1])<=tolerance) foot=ref.foot;
    }
    if(previous===current){
      if(foot!==entered && Math.hypot(foot[0]-entered[0],foot[1]-entered[1])>tolerance)
        return placeRunV({run,foot,rz:p.rz},size,s.z,layout,seed);
      return {...s,x:p.x,y:p.y,rz:p.rz,scale:p.scale};
    }
    if(refittedPair) return size===p.scale?{...s,x:p.x,y:p.y,rz:p.rz,scale:size}
      :placeRunV({run,foot:entered,rz:p.rz},size,s.z,layout,seed);
    const moved:Pt=[foot[0]-before[0],foot[1]-before[1]];
    if(Math.hypot(...moved)<=1e-7 && Math.abs(turn)<=1e-7 && size===s.scale) return s;
    if(sameRunFit(previous,current)) return placeRunV({run,foot,rz:p.rz},size,s.z,layout,seed);
    const delta=rotate(moved,s.rz-oldYaw);
    let target:Pt=[start[0]+delta[0],start[1]+delta[1]], yaw=s.rz+turn;
    if(ref?.foot){
      const saved=ref.foot;
      const fromSaved=Math.hypot(foot[0]-saved[0],foot[1]-saved[1]);
      const fromRefit=Math.hypot(foot[0]-refitted[0],foot[1]-refitted[1]);
      const refitArm=armVector(run,targetYaw);
      const across=(foot[0]-refitted[0])*refitArm[1]-(foot[1]-refitted[1])*refitArm[0];
      const sharedLanding=fromSaved>tolerance && Math.abs(across)<=tolerance*Math.hypot(...refitArm) && source.some(q=>{
        const corner=q.cascadeCorner;
        if(q.undulatingPlateRole!=="ground" || corner?.key!==run+":0/1" ||
           Math.hypot(corner.tip[0]-saved[0],corner.tip[1]-saved[1])>tolerance) return false;
        const tip=outerCornerTip(q);
        return Math.hypot(tip[0]-foot[0],tip[1]-foot[1])<=tolerance;
      });
      // An edit can be made in the saved frame or at the new landing. Use the
      // nearer reference; an unchanged saved anchor retains its authored offset.
      if(sharedLanding || fromRefit+tolerance<fromSaved) target=fromRefit<=tolerance?refitted:foot;
      if(Math.abs(angleDelta(p.rz,targetYaw))+tolerance<Math.abs(angleDelta(p.rz,savedYaw))) yaw=p.rz;
    }
    if(Math.hypot(target[0]-start[0],target[1]-start[1])<=tolerance && Math.abs(angleDelta(yaw,s.rz))<=tolerance && size===s.scale) return s;
    return placeRunV({run,foot:target,rz:yaw},size,s.z,layout,seed);
  });
}
