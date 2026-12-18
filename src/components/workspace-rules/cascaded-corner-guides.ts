import type { IntersectionPlacement } from "../architecturalConnections";
import type { CascadeCornerGuide, OfficePlan, OfficeSlot, Pt } from "./contracts";
import { outerCornerTip, rotate } from "./folded-undulating-guide-rules";
import { identifySavedWallGuides } from "./cascaded-wall-guides";
import { attachCascadeReferences, cascadePoseKey, bindSavedCascadeGuides } from "./cascaded-derived-guides";
import { tierGuidePlacements } from "./folded-undulating-starter";
import { runVBearing, worldArmFoot } from "./cascaded-v-guides";

type Edge = [Pt,Pt];
const tolerance = 1e-7;
const zero: Pt = [0,0];
const distance = (a: Pt,b: Pt) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const shift = (p: Pt,d: Pt): Pt => [p[0]+d[0],p[1]+d[1]];
const difference = (a: Pt,b: Pt): Pt => [a[0]-b[0],a[1]-b[1]];
const roles = ["rising","descending"] as const;
function simpleBase(points:Pt[]) {
  const turn=(a:Pt,b:Pt,p:Pt)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
  for(let i=0;i<points.length;i++) {
    const a=points[i], b=points[(i+1)%points.length];
    if(distance(a,b)<tolerance) return false;
    for(let j=i+2;j<points.length;j++){
      if(i===0 && j===points.length-1) continue;
      const c=points[j],d=points[(j+1)%points.length];
      if(([0,1] as const).some(k=>Math.max(a[k],b[k])+tolerance<Math.min(c[k],d[k])
        || Math.max(c[k],d[k])+tolerance<Math.min(a[k],b[k]))) continue;
      if(turn(a,b,c)*turn(a,b,d)<=0 && turn(c,d,a)*turn(c,d,b)<=0) return false;
    }
  }
  return true;
}
function station(run: number,index: number,count: number) {
  // Common fractional stations survive a change in the number of tiers.
  let a=index,b=count;
  while(b) [a,b]=[b,a%b];
  return `${roles[run]}:${index/a}/${count/a}`;
}
const baseKeys = ["base:back-rising","rising:0/1","rising:0/1","base:fork-rising",
  "base:fork-descending","descending:0/1","descending:0/1","base:back-descending"];

function tierCornerKeys(start:string,end:string) { return [start,end,end,start]; }

/** The six-corner connector predates corner IDs. Its actual transverse edges
 * identify the two landings; the remaining base vertices have no unique successor. */
function tagSixCornerPlan(source:IntersectionPlacement[],plan:OfficePlan,base:number[],cuts:number[][],copies:number[][]){
  const result=source.slice(), datum=source[base[0]].z;
  const tip=(i:number)=>outerCornerTip(plan.slots[i]);
  const tags=(i:number,key:string,heading:number)=>{
    result[i]={...source[i],cascadeCorner:{key,heading,tip:tip(i),offset:[0,0]}};
  };
  roles.forEach((_,run)=>{
    const heading=run===0?plan.cascadeHeadings!.positive:plan.cascadeHeadings!.negative;
    const tiers=copies.map((group,i)=>({group,cut:cuts[i],dz:source[group[0]].z-datum}))
      .filter(t=>run===0?t.dz>0:t.dz<0).sort((a,b)=>Math.abs(a.dz)-Math.abs(b.dz));
    let previous=base;
    for(const [j,{group,cut}] of tiers.entries()){
      if(group.length!==4 || cut.length!==4) break;
      const ordered=[...group].sort((a,b)=>rotate(tip(a),-heading)[0]-rotate(tip(b),-heading)[0]);
      const start=ordered.slice(0,2),end=ordered.slice(2);
      const sameXY=(i:number,k:number)=>distance(tip(i),tip(k))<=tolerance;
      const transverse=(pair:number[])=>Math.abs(rotate(difference(tip(pair[1]),tip(pair[0])),-heading)[0])<=tolerance;
      if(!transverse(start) || !transverse(end) || !start.every(i=>previous.some(k=>sameXY(i,k))) ||
        !ordered.every(i=>cut.filter(k=>sameXY(i,k)).length===1)) break;
      for(const [side,pair] of [start,end].entries()){
        const key=station(run,j+side,tiers.length);
        for(const i of pair){
          tags(i,key,heading);
          tags(cut.find(k=>sameXY(i,k))!,key,heading);
          if(j===0 && side===0) base.filter(k=>sameXY(i,k)).forEach(k=>tags(k,key,heading));
        }
      }
      previous=end;
    }
  });
  return result;
}

/** Only the original plan defines the order of its indexed corner and wall groups. */
function tagOrderedCorners(source:IntersectionPlacement[],plan:OfficePlan) {
  if(!plan.cascadeHeadings) return source;
  source=identifySavedWallGuides(source,plan);
  if(source.some(p=>p.cascadeCorner) || source.length!==plan.slots.length) return source;
  const cuts=plan.undulatingCutGuideGroups, copies=plan.undulatingOffsetGuideGroups;
  const base=plan.slots.flatMap((p,i)=>p.undulatingPlateRole==="ground"?[i]:[]);
  if(!cuts || !copies || cuts.length!==copies.length) return source;
  if(base.length===6 && !plan.cascadeBaseEndWidth) return tagSixCornerPlan(source,plan,base,cuts,copies);
  if(base.length!==8 || !plan.cascadeBaseEndWidth) return source;
  const positive=copies.filter(g=>plan.slots[g[0]].z>plan.slots[base[0]].z).length;
  const result=source.slice(), headings=[plan.cascadeHeadings.positive,plan.cascadeHeadings.negative];
  function tag(indices:number[],keys:string[]) {
    indices.forEach((index,i)=>{
      const key=keys[i],heading=key.startsWith("rising:")?headings[0]:key.startsWith("descending:")?headings[1]:0;
      result[index]={...source[index],cascadeCorner:{key,tip:outerCornerTip(plan!.slots[index]),offset:[0,0],heading}};
    });
  }
  tag(base,baseKeys);
  cuts.forEach((g,i)=>{
    const run=i<positive?0:1,count=run===0?positive:cuts.length-positive,j=run===0?i:i-positive;
    const keys=tierCornerKeys(station(run,j,count),station(run,j+1,count));
    tag(g,keys); tag(copies[i],keys);
  });
  return result;
}

export function identifySavedCascadeCorners<T extends IntersectionPlacement>(source:T[],plan?:OfficePlan):T[] {
  if(plan?.typology!=="cascaded-terraced-plates") return source;
  const base=plan.plates.find(p=>p.id==="ground");
  if(!base){
    if(source.every(p=>p.cascadeGuideReference?.legacyPose)) return source;
    throw Error("Cascaded needs the original composition to check these legacy guides. Reopen the saved study before editing.");
  }
  const placements=tierGuidePlacements(plan.slots,base.thickness);
  const tagged=tagOrderedCorners(placements,plan);
  const baseline=plan.cascadeHeadings && plan.cascadeBaseEndWidth?attachCascadeReferences(tagged,plan):
    tagged.map(p=>({...p,cascadeGuideReference:p.cascadeCorner?{z:p.z,scaleZ:p.scaleZ,size:p.scale,rotation:[p.rx,p.ry,p.rz] as [number,number,number]}:{z:p.z,legacyPose:cascadePoseKey(p)}}));
  return bindSavedCascadeGuides(source,baseline);
}

/** Keep the archive seed and original guide identities through any number of draft edits. */
export function openCascadeSource<T extends IntersectionPlacement>(source:T[],plan?:OfficePlan,seed?:number) {
  // These studies stored a composition with a different number of letters from the generated plan.
  const guides=plan?.typology==="cascaded-terraced-plates" && !plan.plates.some(p=>p.id==="ground")
    ?source.map((p,i)=>({...p,cascadeGuideReference:{z:p.z,legacyPose:cascadePoseKey(p),savedSlot:i}}))
    :identifySavedCascadeCorners(source,plan);
  return {guides,seed:seed??guides.find(p=>p.cascadeRunGuide)?.cascadeRunGuide?.seed};
}

const stationKeys=(sections:Edge[][])=>sections.map((run,i)=>run.map((_,j)=>station(i,j,run.length-1)));
const tierKeysFor=(keys:string[][])=>keys.flatMap(run=>run.slice(1).map((end,i)=>tierCornerKeys(run[i],end)));
const runHeading=(key:string,headings:number[])=>key.startsWith("rising:")?headings[0]:key.startsWith("descending:")?headings[1]:0;

/** Read duplicated Ls once, before Auto decides how many stations to lay out. */
export function savedCascadeCornerOffsets(base:Pt[], sections:Edge[][], headings:number[], source:IntersectionPlacement[],
  legacyFits:boolean, auto:boolean[], countsForOffsets:(offsets:Map<string,Pt>)=>number[]) {
  const offsets=new Map<string,{value:Pt;edited:boolean}>();
  const refittedTips=new Map<CascadeCornerGuide,{tip:Pt;heading:number}>();
  // Every station inherits its V's rigid motion. Measure only the L's residual in the new frame.
  const movedRuns=new Map<string,{before:Pt;after:Pt;turn:number}>();
  roles.forEach((role,i)=>{
    const key=station(i,0,1), v=source.find(p=>p.cascadeRunGuide?.run===role);
    const corners=source.filter(p=>p.cascadeCorner?.key===key).map(p=>p.cascadeCorner!);
    if(!corners.length) return;
    const heading=corners[0].heading;
    // Older source-only records also carry the two original transverse tips.
    const across=(p:Pt)=>rotate(p,-heading)[1]*(i===0?1:-1);
    const before=v?.cascadeGuideReference?.foot??corners.reduce((a,b)=>across(a.tip)<=across(b.tip)?a:b).tip;
    // The transverse coordinate identifies the same rail after a turn or resize.
    // Each surviving fractional station keeps its authored slide on that rail.
    const midRail=(across(before)+Math.max(...corners.map(c=>across(c.tip))))/2;
    const edges=sections[i],last=edges.length-1;
    for(const p of source){
      const corner=p.cascadeCorner;
      if(!corner || !corner.key.startsWith(role+":")) continue;
      const [n,d]=corner.key.slice(role.length+1).split("/").map(Number);
      if(!Number.isInteger(n) || !Number.isInteger(d) || d<1 || n<0 || n>d)
        throw Error("Cascaded corner L has an invalid saved station.");
      const side=across(corner.tip)<=midRail ? i : 1-i;
      const index=n*last/d;
      const a=edges[0][side],b=edges[last][side];
      const point:Pt=Number.isInteger(index)?edges[index][side]:[a[0]+(b[0]-a[0])*n/d,a[1]+(b[1]-a[1])*n/d];
      refittedTips.set(corner,{tip:shift(point,rotate(corner.offset,headings[i])),heading:headings[i]});
    }
    if(!v?.cascadeRunGuide) return;
    const after=worldArmFoot(v);
    const turn=((runVBearing({run:role,foot:after,rz:v.rz})-heading)%360+540)%360-180;
    if(distance(before,after)>tolerance || Math.abs(turn)>tolerance)
      movedRuns.set(role,{before,after,turn});
  });
  function read(p:IntersectionPlacement, saved:CascadeCornerGuide) {
    if(p.letter!=="L" || p.rx!==0 || p.ry!==0 || p.scaleX!==1 || p.scaleY!==1)
      throw Error("Cascaded corner Ls must lie flat with uniform plan scale.");
    if(![saved.tip,saved.offset].every(v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)) || !Number.isFinite(saved.heading))
      throw Error("Cascaded corner L has an invalid saved reference.");
    const tip=outerCornerTip(p),delta=difference(tip,saved.tip);
    const edited=distance(delta,zero)>tolerance;
    const [role,stationId]=saved.key.split(":");
    const run=movedRuns.get(role);
    let value=saved.offset;
    if(edited){
      let inherited=run?shift(run.after,rotate(difference(saved.tip,run.before),run.turn)):saved.tip;
      let heading=saved.heading+(run?.turn??0);
      const refit=refittedTips.get(saved);
      // A tip moved rigidly with its saved V already shares that displacement.
      // All additional station movement is measured along the refitted V.
      if(refit && (!run || distance(tip,inherited)>tolerance)){
        if(stationId==="0/1" || distance(refit.tip,inherited)>tolerance) inherited=refit.tip;
        if(stationId==="0/1" || Math.abs(((refit.heading-heading)%360+540)%360-180)>tolerance) heading=refit.heading;
      }else if(role==="base"){
        // The fork and rear corners are intersections of both rebuilt rails.
        const index=baseKeys.indexOf(saved.key);
        if(index<0) throw Error(`Cascaded cannot identify the saved base corner ${saved.key}.`);
        inherited=shift(base[index],saved.offset);
      }
      // Keep the original numeric reference when only reconstruction roundoff differs.
      if(distance(inherited,saved.tip)<=tolerance) inherited=saved.tip;
      const residual=difference(tip,inherited);
      if(distance(residual,zero)>tolerance){
        if(run && stationId==="0/1")
          throw Error(`Cascaded V and landing L give conflicting positions for the ${role} landing. Move either guide, or move both to the same edge.`);
        value=shift(saved.offset,rotate(residual,-heading));
      }
    }
    if(!saved.key.startsWith("base:") && Math.abs(value[1])>tolerance)
      throw Error("Cascaded shared tier edges must slide along their V arm to preserve platform width.");
    const prior=offsets.get(saved.key);
    if(prior?.edited && !edited) return;
    if(prior && prior.edited===edited && distance(prior.value,value)>tolerance)
      throw Error(`Cascaded corner Ls give conflicting positions for ${saved.key}. Move the shared edge to one position.`);
    offsets.set(saved.key,{value,edited});
  }
  if(source.some(p=>p.cascadeCorner)) {
    for(const p of source) if(p.cascadeCorner) read(p,p.cascadeCorner);
  } else if(legacyFits) {
    // A source-only caller lacks the saved slot plan. Recognize unedited tips in any
    // order, but require the original plan to disambiguate an edited historical L.
    const tiers=sections.flatMap(run=>run.slice(1).flatMap(([b,c],j)=>[run[j][0],b,c,run[j][1]]));
    function checkTips(role:"ground"|"cut"|"offset",points:Pt[]) {
      const letters=source.filter(p=>p.undulatingPlateRole===role);
      const remaining=[...points];
      for(const p of letters){
        const tip=outerCornerTip(p),i=remaining.findIndex(q=>distance(tip,q)<=tolerance);
        if(i<0) throw Error("Cascaded needs the saved plan to identify an edited legacy L. Reopen the study to edit its guides.");
        remaining.splice(i,1);
      }
      if(remaining.length) throw Error("Cascaded legacy L guides are incomplete. Reopen the saved study.");
    }
    checkTips("ground",base);checkTips("cut",tiers);checkTips("offset",tiers);
  } else if(source.some(p=>p.undulatingPlateRole && !p.cascadeGuideReference && !p.cascadeWallGuide)) {
    throw Error("Cascaded needs the original saved plan to identify these legacy Ls. Reopen the study before regenerating an edited source.");
  }
  const result=new Map(Array.from(offsets,([key,entry])=>[key,entry.value] as const));
  let refitCounts:number[]|undefined;
  if(Array.from(offsets).some(([key,entry])=>entry.edited && !key.startsWith("base:"))){
    // A refit may introduce stations before a surviving L's additional edit.
    // Give those stations the same positions as a settings-only regeneration.
    const prior=new Map<string,Pt>();
    for(const p of source) if(p.cascadeCorner) prior.set(p.cascadeCorner.key,p.cascadeCorner.offset);
    refitCounts=countsForOffsets(prior);
    const retained=new Set<string>();
    refitCounts.forEach((count,i)=>{
      const keys=Array.from({length:count+1},(_,j)=>station(i,j,count));
      if(auto[i]) interpolateStations(keys,prior);
      for(const key of keys){
        retained.add(key);
        if(!result.has(key)) result.set(key,prior.get(key)??zero);
      }
    });
    // A terminal slide can change Auto's count again. A station absent in the
    // refit must then be divided anew, even if its fraction existed in the archive.
    for(const key of result.keys()) if(!key.startsWith("base:") && !retained.has(key)) result.delete(key);
  }
  return {offsets:result,refitCounts};
}

export function cascadeRunReaches(reaches:number[], offsets:Map<string,Pt>) {
  return reaches.map((reach,i)=>{
    const delta=(offsets.get(station(i,1,1))?.[0]??0)-(offsets.get(station(i,0,1))?.[0]??0);
    return Math.abs(delta)>tolerance ? reach+delta : reach;
  });
}

export function checkSavedTierStations(source:IntersectionPlacement[],counts:number[]){
  const stations=new Set(counts.flatMap((n,i)=>Array.from({length:n+1},(_,j)=>station(i,j,n))));
  const removed=new Set<string>();
  for(const p of source){
    const c=p.cascadeCorner;
    if(c && !c.key.startsWith("base:") && !stations.has(c.key) &&
      (distance(outerCornerTip(p),c.tip)>tolerance || (p.cascadeGuideReference && Math.abs(p.z-p.cascadeGuideReference.z)>tolerance)))
      throw Error(`Cascaded edited tier L at ${c.key} has no station in this layout. Restore the tier count or regenerate before editing its new guides.`);
    if(c && !c.key.startsWith("base:") && !stations.has(c.key) && distance(c.offset,zero)>tolerance) removed.add(c.key);
  }
  return Array.from(removed).sort().map(key=>`The new tier counts removed the shared edge at ${key} and its saved L adjustment.`);
}

function stationOffset(offsets:Map<string,Pt>,key:string) {
  const value=offsets.get(key)?.[0]??0;
  return Math.abs(value)>tolerance?value:0;
}

function interpolateStations(keys:string[],offsets:Map<string,Pt>) {
  let left=0;
  for(let right=1;right<keys.length;right++){
    if(right<keys.length-1 && !offsets.has(keys[right])) continue;
    const start=stationOffset(offsets,keys[left]), end=stationOffset(offsets,keys[right]);
    for(let j=left+1;j<right;j++) offsets.set(keys[j],[start+(end-start)*(j-left)/(right-left),0]);
    left=right;
  }
}

/** A station has one transverse edge, even though several Ls mark it at different elevations. */
export function cascadeCorners(base:Pt[], sections:Edge[][], headings:number[], offsets:Map<string,Pt>, auto:boolean[]) {
  const keys=stationKeys(sections),tierKeys=tierKeysFor(keys);
  const offset=(key:string)=>offsets.get(key)??zero;
  const along=(key:string)=>stationOffset(offsets,key);
  // New Auto stations divide the distance between the surviving authored
  // stations. Save their offsets too so the next regeneration uses the same edges.
  keys.forEach((run,i)=>{ if(auto[i] && offsets.size) interpolateStations(run,offsets); });
  const translations=keys.map((run,i)=>run.map(k=>rotate([along(k),0],headings[i])));
  const edges=sections.map((run,i)=>run.map((edge,j):Edge=>[shift(edge[0],translations[i][j]),shift(edge[1],translations[i][j])]));
  const startMoves=translations.map(run=>run[0]);
  const points=base.map((p,i)=>baseKeys[i].startsWith("base:")?shift(p,offset(baseKeys[i])):p);
  [points[1],points[2]]=edges[0][0];
  [points[5],points[6]]=edges[1][0];
  if(!simpleBase(points)) throw Error("Cascaded base Ls must trace a single boundary without crossing or collapsing an edge.");
  function stamp(slots:OfficeSlot[],group:number[],ids:string[]) {
    group.forEach((index,i)=>{
      const key=ids[i],run=key.startsWith("rising:")?0:key.startsWith("descending:")?1:-1;
      // A landing edit also moves the V foot. Express the other stations'
      // saved displacements relative to that new origin on the next read.
      const relative:Pt=run<0?offset(key):[along(key)-along(keys[run][0]),0];
      slots[index].cascadeCorner={key,tip:outerCornerTip(slots[index]),heading:runHeading(key,headings),offset:relative};
    });
  }
  return {points,edges,startMoves,baseKeys,tierKeys,stamp};
}
