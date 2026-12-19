import type { CascadePanelSeat } from "./cascaded-wall.rules";
import { advance, clipHalfPlane, distinct, length, rightOf } from "./cascaded-layout";
import { Euler, Vector3 } from "three";
import type { IntersectionPlacement } from "../architecturalConnections";
import type { CascadeWallGuide, OfficePlan, OfficePlate, OfficeSlot, Pt } from "./contracts";
import { GUIDE_CLEARANCE, letterBounds, rotate } from "./folded-undulating-guide-rules";
import { insideCascadeFace } from "./cascaded-roof";

export type WallGuideFit={startInset:number; endInset:number; centerDepth:number; letterDepth:number; key:string; offsets:[Pt,Pt]; pocketFace:boolean};
/** Seat all four Ls inside the usable thickness of this plate edge, including bevels. */
export function fitWallGuideSeat(seat: CascadePanelSeat, width: number) {
  const {edge:[a,b],boundary,key}=seat;
  const span=length(a,b);
  const inward:Pt=[(a[1]-b[1])/span,(b[0]-a[0])/span];
  const clip=(rectangle:Pt[])=>{
    // Clip the concave joined base against the convex wall strip. This
    // also picks up short bevels just beyond the ends of long base edges.
    return distinct(rectangle.reduce((pts,from,j)=>rightOf(pts,rectangle[(j+1)%rectangle.length],from),boundary));
  };
  const face=clip([a,b,advance(b,inward,width),advance(a,inward,width)]);
  const depthAt=(p:Pt)=>(p[0]-a[0])*inward[0]+(p[1]-a[1])*inward[1];
  const depth=Math.max(...face.map(depthAt));
  // On a bevel, reserve an interval that fits the entire thickness of
  // the letter. Its center sits halfway into the available wall depth.
  const chord=clipHalfPlane(face,-inward[0],-inward[1],-(a[0]*inward[0]+a[1]*inward[1]+depth*.75));
  const stations=chord.filter(p=>Math.abs(depthAt(p)-depth*.75)<1e-7)
    .map(p=>(p[0]-a[0])*inward[1]-(p[1]-a[1])*inward[0]);
  if(stations.length<2) throw Error("Cascaded edge wall cannot seat its corner Ls within the plate.");
  const endPad=Math.min(GUIDE_CLEARANCE,(Math.max(...stations)-Math.min(...stations))/8);
  const fit:WallGuideFit={key,offsets:[[0,0],[0,0]],startInset:Math.max(0,Math.min(...stations))+endPad,endInset:Math.max(0,span-Math.max(...stations))+endPad,
    centerDepth:depth/2,letterDepth:depth/2,pocketFace:!!seat.lowerReceiver};
  return {fit,clip,inward};
}

const rad=Math.PI/180, tolerance=1e-7;
type Tip = CascadeWallGuide["tip"];
type GuidePose = Pick<OfficeSlot,"scale"|"rx"|"ry"|"rz"|"x"|"y"|"z">;

export function wallTip(p:GuidePose): Tip {
  const {min}=letterBounds();
  const v=new Vector3(min.x*p.scale,min.y*p.scale,0).applyEuler(new Euler(p.rx*rad,p.ry*rad,p.rz*rad));
  return [p.x+v.x,p.y+v.y,p.z+v.z];
}

/** On a clipped return the letter may need to shrink around its fixed tip when the panel turns. */
export function fitEditedWallGuide(s:OfficeSlot, polygon:Pt[]) {
  const tip=s.cascadeWallGuide!.tip, box=letterBounds();
  const rotation=new Euler(s.rx*rad,s.ry*rad,s.rz*rad);
  const offsets:Vector3[]=[];
  for(const x of [0,box.max.x-box.min.x]) for(const y of [0,box.max.y-box.min.y]) for(const z of [box.min.z,box.max.z]){
    offsets.push(new Vector3(x*s.scale,y*s.scale,z*s.scale*s.scaleZ!).applyEuler(rotation));
  }
  const fits=(fraction:number)=>offsets.every(v=>insideCascadeFace([tip[0]+fraction*v.x,tip[1]+fraction*v.y],polygon,true,1e-14));
  if(fits(1)) return;
  let lo=0,hi=1;
  for(let i=0;i<32;i++){
    const mid=(lo+hi)/2;
    if(fits(mid)) lo=mid;
    else hi=mid;
  }
  if(!fits(0) || s.scale*lo<1e-6) throw Error("Keep each edited Cascaded wall L beneath its receiving plate and within the wall ends.");
  s.scale*=lo;
  const offset=new Vector3(box.min.x*s.scale,box.min.y*s.scale,0).applyEuler(rotation);
  s.x=tip[0]-offset.x; s.y=tip[1]-offset.y; s.z=tip[2]-offset.z;
}

/** Tier numbers are local to their run. Splitting the other run never renumbers these panels. */
export function cascadeWallKeys(steps:OfficePlate[],base:OfficePlate,headings:{positive:number;negative:number}) {
  const hosts=new Map<string,{name:string;heading:number}>([[base.id,{name:"base",heading:headings.positive}]]);
  let positive=0, negative=0;
  for(const step of steps){
    const rising=step.zTop>base.zTop;
    hosts.set(step.id,{name:rising?`rising-${++positive}`:`descending-${++negative}`,heading:rising?headings.positive:headings.negative});
  }
  const occurrences=new Map<string,number>();
  return (receiver:string,heading:number,lowerReceiver?:string)=>{
    const host=hosts.get(lowerReceiver??receiver)!;
    const angle=(Math.round((heading-host.heading)*1e6)%360000000+360000000)%360000000;
    const rail=`${lowerReceiver?"base-return/":""}${host.name}/${angle}`, ordinal=occurrences.get(rail)??0;
    occurrences.set(rail,ordinal+1);
    return `${rail}/${ordinal}`;
  };
}

/** v3.19 saved the exact four slot indices and poses, before guides carried panel identities. */
export function identifySavedWallGuides<T extends IntersectionPlacement>(source:T[],plan:OfficePlan):T[] {
  if(source.some(p=>p.cascadeWallGuide) || source.length!==plan.slots.length || !plan.cascadeHeadings) return source;
  const walls=plan.plates.filter(p=>p.cascadeEdgeWall);
  if(!walls.length) return source;
  const keyFor=cascadeWallKeys(plan.plates.filter(p=>p.role==="working"),plan.plates.find(p=>p.id==="ground")!,plan.cascadeHeadings);
  const result=source.slice();
  for(const wall of walls){
    const {receiver,guides,lowerReceiver,pocketGuides=[]}=wall.cascadeEdgeWall!;
    const [a,b]=guides.slice(0,2).map(i=>wallTip(plan.slots[i]));
    const heading=Math.atan2(b[1]-a[1],b[0]-a[0])/rad;
    const key=keyFor(receiver,heading,lowerReceiver);
    [...guides,...pocketGuides].forEach((index,i)=>{
      const slot=plan.slots[index];
      result[index]={...source[index],cascadeWallGuide:slot.cascadeWallGuide??{key,corner:i%4,...(i>=4?{face:"pocket" as const}:{}),heading,tip:wallTip(slot),offset:[0,0]}};
    });
  }
  return result;
}

type RebuiltWallTips = (key:string, saved:[Pt,Pt])=>{heading:number; tips:Tip[]};

/** Upper and lower Ls share a plumb end. Either copy can edit it, including undoing an earlier edit. */
export function savedWallOffsets(source:IntersectionPlacement[],available:ReadonlySet<string>, rebuiltTips:RebuiltWallTips) {
  const groups=new Map<string,Map<number,{ref:CascadeWallGuide; tip:Tip; moved:boolean; heightChanged:boolean}>>();
  for(const p of source){
    const ref=p.cascadeWallGuide;
    if(!ref) continue;
    if(p.letter!=="L" || p.scaleX!==1 || p.scaleY!==1 || (p.rotationOrder??"XYZ")!=="XYZ"
      || ![p.x,p.y,p.z,p.rx,p.ry,p.rz,p.scale].every(Number.isFinite) || p.scale<=0
      || !Number.isInteger(ref.corner) || ref.corner<0 || ref.corner>3 || !Number.isFinite(ref.heading)
      || !Array.isArray(ref.tip) || ref.tip.length!==3 || !ref.tip.every(Number.isFinite)
      || !Array.isArray(ref.offset) || ref.offset.length!==2 || !ref.offset.every(Number.isFinite))
      throw Error("Cascaded edge walls require four upright Ls with valid saved corner references.");
    const tip=wallTip(p);
    const heightChanged=Math.abs(tip[2]-ref.tip[2])>tolerance;
    const delta=rotate([tip[0]-ref.tip[0],tip[1]-ref.tip[1]],-ref.heading);
    const moved=Math.hypot(...delta)>tolerance;
    if((moved || heightChanged || Math.hypot(...ref.offset)>tolerance) && !available.has(ref.key))
      throw Error(`Cascaded edited wall L on ${ref.key} has no receiving panel in this layout. Restore the previous settings or use New Design for a fresh layout.`);
    const corners=groups.get(ref.key)??new Map();
    const index=ref.corner+(ref.face==="pocket"?4:0);
    if(corners.has(index)) throw Error("A Cascaded edge wall has duplicate corner Ls.");
    corners.set(index,{ref,tip,moved,heightChanged});
    groups.set(ref.key,corners);
  }
  return (key:string,inherited:[Pt,Pt]=[[0,0],[0,0]]):[Pt,Pt]=>{
    const corners=groups.get(key);
    if(!corners) return inherited;
    const hasFace=[...corners.keys()].some(i=>i>=4);
    if(corners.size!==(hasFace?8:4)) throw Error("A saved Cascaded edge wall needs all four corner Ls in each guide set.");
    // Read all tips against one receiving wall, before applying any of its L edits.
    const rebuilt=[...corners.values()].some(p=>p.moved || p.heightChanged)
      ? rebuiltTips(key,[corners.get(0)!.ref.offset,corners.get(1)!.ref.offset]) : undefined;
    for(const [j,p] of corners){
      if(p.heightChanged && (!rebuilt?.tips[j] || Math.abs(p.tip[2]-rebuilt.tips[j][2])>tolerance))
        throw Error("Move the Cascaded wall L in plan. Its height is set by the receiving plate and reference elevation.");
    }
    function end(i:number):Pt {
      const indices=hasFace?[i,3-i,i+4,7-i]:[i,3-i];
      const edited=indices.filter(j=>corners!.get(j)!.moved);
      const positions=(edited.length?edited:indices).map((j):Pt=>{
        const {ref,tip,moved}=corners!.get(j)!;
        if(!moved) return ref.offset;
        const origin=rebuilt?rebuilt.tips[j]:ref.tip;
        if(!origin) throw Error(`Cascaded edited wall L on ${key} has no corresponding receiving face.`);
        const delta=rotate([tip[0]-origin[0],tip[1]-origin[1]],-(rebuilt?.heading??ref.heading));
        if(Math.hypot(...delta)<=tolerance) return ref.offset;
        return [ref.offset[0]+delta[0],ref.offset[1]+delta[1]];
      });
      const offset=positions[0];
      if(positions.some(p=>Math.hypot(p[0]-offset[0],p[1]-offset[1])>tolerance))
        throw Error("The upper and lower Cascaded wall Ls give conflicting positions for the same end.");
      return Math.hypot(...offset)<tolerance?[0,0]:offset;
    }
    return [end(0),end(1)];
  };
}
