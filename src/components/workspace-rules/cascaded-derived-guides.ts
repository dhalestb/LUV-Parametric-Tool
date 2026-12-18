import type { IntersectionPlacement } from "../architecturalConnections";
import type { CascadeGuideReference, OfficePlan, OfficeSlot } from "./contracts";
import { runVBearing, worldArmFoot } from "./cascaded-v-guides";
import { outerCornerTip } from "./folded-undulating-guide-rules";
import { tierGuidePlacements } from "./folded-undulating-starter";
import { wallTip } from "./cascaded-wall-guides";
import { Euler, Quaternion } from "three";

function reference(slot:OfficeSlot,scaleZ:number):CascadeGuideReference {
  const {x,y,z,rx,ry,rz,scale}=slot;
  if(slot.cascadeRunGuide) return {z,foot:worldArmFoot(slot),scaleZ};
  if(slot.undulatingPlateRole==="roof" || slot.undulatingPlateRole==="wall" || slot.cascadeExtension)
    return {z,pose:{x,y,rx,ry,rz,scale,scaleZ}};
  return {z,scaleZ,size:scale,rotation:[rx,ry,rz]};
}

/** Fresh placements and the reconstructed archive baseline are both in plan-slot order. */
export function attachCascadeReferences<T extends IntersectionPlacement>(source:T[],plan:OfficePlan):T[] {
  return source.map((p,i)=>({...p,cascadeGuideReference:p.cascadeWallGuide
    ?{z:p.z,scaleZ:p.scaleZ,size:p.scale,rotation:[p.rx,p.ry,p.rz]}:reference(plan.slots[i],p.scaleZ)}));
}

/** Plate corners inherit a turn of their V. Wall corners inherit the rebuilt panel's orientation. */
export function cascadeRotationWarnings(source:IntersectionPlacement[],slots:OfficeSlot[]) {
  const warnings=new Set<string>();
  function sameRotation(p:IntersectionPlacement,rx:number,ry:number,rz:number) {
    if(p.rx===rx && p.ry===ry && p.rz===rz) return true;
    const rad=Math.PI/180;
    const orient=(x:number,y:number,z:number)=>new Quaternion().setFromEuler(new Euler(x*rad,y*rad,z*rad));
    return 1-Math.abs(orient(p.rx,p.ry,p.rz).dot(orient(rx,ry,rz)))<1e-14;
  }
  for(const p of source){
    const rotation=p.cascadeGuideReference?.rotation;
    if(!rotation || sameRotation(p,...rotation)) continue;
    const corner=p.cascadeCorner, wall=p.cascadeWallGuide;
    if(corner){
      const v=source.find(s=>s.cascadeRunGuide?.run===corner.key.split(":")[0]);
      if(v?.cascadeRunGuide){
        const bearing=runVBearing({run:v.cascadeRunGuide.run,foot:worldArmFoot(v),rz:v.rz});
        if(sameRotation(p,rotation[0],rotation[1],rotation[2]+bearing-corner.heading)) continue;
      }
      const slotIndex=p.cascadeGuideReference?.savedSlot;
      const rebuilt=slotIndex===undefined ? undefined : slots[slotIndex];
      if(rebuilt?.cascadeCorner?.key===corner.key && rebuilt.undulatingPlateRole===p.undulatingPlateRole &&
        sameRotation(p,rebuilt.rx,rebuilt.ry,rebuilt.rz)) continue;
      warnings.add(`The ${corner.key} plate L uses its receiving edge orientation. Its independent rotation was discarded. Its tip edit still applies.`);
    }else if(wall){
      const rebuilt=slots.find(s=>s.cascadeWallGuide?.key===wall.key && s.cascadeWallGuide.corner===wall.corner && s.cascadeWallGuide.face===wall.face);
      if(rebuilt && sameRotation(p,rebuilt.rx,rebuilt.ry,rebuilt.rz)) continue;
      warnings.add(`Wall ${wall.key}, ${wall.face??"outer"} corner ${wall.corner+1}, uses its panel orientation. Its independent L rotation was discarded.`);
    }
  }
  return [...warnings].sort();
}

export function cascadePoseKey(p:IntersectionPlacement, depth=p.scaleZ) {
  return JSON.stringify([p.letter,p.x,p.y,p.z,p.rx,p.ry,p.rz,p.scale,p.scaleX,p.scaleY,depth,p.rotationOrder??"XYZ"]);
}

const changed=(a:number,b:number)=>!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a-b)>1e-7;

/** Editing only the fitted size in the saved controls keeps the L's tip fixed.
 * If its origin was also moved, read the actual edited tip as usual. */
export function anchorResizedCascadeLs(source:IntersectionPlacement[]) {
  return source.map(p=>{
    const ref=p.cascadeGuideReference,oldSize=ref?.size??ref?.pose?.scale;
    if(p.letter!=="L" || oldSize===undefined || !Number.isFinite(p.scale) || !changed(p.scale,oldSize)) return p;
    const saved=p.cascadeWallGuide?.tip??p.cascadeCorner?.tip??(ref?.pose?wallTip({...ref.pose,z:ref.z}):undefined);
    if(!saved) return p;
    const original=wallTip({...p,scale:oldSize});
    if(changed(original[0],saved[0]) || changed(original[1],saved[1])) return p;
    const tip=wallTip(p);
    return {...p,x:p.x+(original[0]-tip[0]),y:p.y+(original[1]-tip[1]),z:p.z+(original[2]-tip[2])};
  });
}

function matchesLegacyPose(p:IntersectionPlacement,key:string) {
  if(p.letter==="L" && !Number.isFinite(p.scaleZ)) return false;
  if(cascadePoseKey(p)===key) return true;
  if(p.letter!=="L") return false;
  // Archived pose keys store scaleZ immediately before the rotation order.
  let depth:number;
  try { depth=JSON.parse(key).at(-2); } catch { return false; }
  return !changed(p.scaleZ,depth) && cascadePoseKey(p,depth)===key;
}

/** Bind an edited draft to an immutable baseline. Never use its current array position as identity. */
export function bindSavedCascadeGuides<T extends IntersectionPlacement>(source:T[],baseline:IntersectionPlacement[]):T[] {
  if(source.length!==baseline.length)
    throw Error("Cascaded guide count changed. Keep the saved guides and use the tier controls to change their number.");
  const available=new Set(baseline.keys());
  const matches=new Map<number,number>();
  const sameIdentity=(p:T,b:IntersectionPlacement)=>{
    if(p.undulatingPlateRole!==b.undulatingPlateRole) return false;
    if(p.cascadeRunGuide && p.cascadeRunGuide.run!==b.cascadeRunGuide?.run) return false;
    if(p.cascadeCorner && (!b.cascadeCorner || p.cascadeCorner.key!==b.cascadeCorner.key ||
      p.cascadeCorner.tip.some((n,i)=>n!==b.cascadeCorner!.tip[i]))) return false;
    if(p.cascadeWallGuide && (p.cascadeWallGuide.key!==b.cascadeWallGuide?.key ||
      p.cascadeWallGuide.corner!==b.cascadeWallGuide.corner || p.cascadeWallGuide.face!==b.cascadeWallGuide.face)) return false;
    return !p.cascadeExtension || p.cascadeExtension.key===b.cascadeExtension?.key;
  };
  function assign(i:number,k:number){matches.set(i,k);available.delete(k);}
  const identityPose=(p:IntersectionPlacement)=>cascadePoseKey(p,p.letter==="L"?1:p.scaleZ);
  const keys=baseline.map(identityPose);
  const ids=new Map(baseline.map((p,i)=>[p.cascadeGuideReference?.savedSlot??i,i]));
  // First reserve explicit editor identities, then unchanged poses, before inferring any edited guide.
  for(const [i,p] of source.entries()){
    const slot=p.cascadeGuideReference?.savedSlot;
    if(slot===undefined) continue;
    const k=ids.get(slot);
    if(k===undefined || !available.has(k) || !sameIdentity(p,baseline[k]))
      throw Error("Cascaded guide identity conflicts with the saved study. Restore its original guide identifiers.");
    assign(i,k);
  }
  const pending=source.flatMap((p,i)=>{
    if(matches.has(i)) return [];
    const key=identityPose(p),slots=Array.from(available).filter(k=>keys[k]===key && sameIdentity(p,baseline[k])
      && (p.letter!=="L" || !changed(p.scaleZ,baseline[k].scaleZ)));
    return slots.length?[{i,slots}]:[];
  }).sort((a,b)=>a.slots.length-b.slots.length);
  for(const {i,slots} of pending){
    const free=slots.filter(k=>available.has(k));
    if(!free.length) continue;
    // Identical original poses can be indistinguishable in raw JSON. If only one
    // of the twins moved, assigning the stationary twin would invent an identity.
    if(free.length>1 && pending.filter(q=>!matches.has(q.i) && q.slots.some(k=>free.includes(k))).length<free.length)
      throw Error("Cascaded legacy guides share this pose. Copy their identifiers from the reopened study before moving one.");
    assign(i,free[0]);
  }
  while(matches.size<source.length){
    const count=matches.size;
    for(const [i,p] of source.entries()){
      if(matches.has(i)) continue;
      const candidates=Array.from(available).filter(k=>sameIdentity(p,baseline[k]));
      if(candidates.length===1) assign(i,candidates[0]);
    }
    if(matches.size===count)
      throw Error("Cascaded cannot identify the edited legacy guide unambiguously. Copy the reopened study’s guides with their identifiers before editing.");
  }
  return source.map((p,i)=>{
    const k=matches.get(i)!,b=baseline[k];
    const ref=b.cascadeGuideReference??{z:b.z};
    if(p.letter==="L" && (b.cascadeCorner || b.cascadeWallGuide) &&
      (p.rotationOrder??"XYZ")!==(b.rotationOrder??"XYZ"))
      throw Error("Cascaded corner L depth and rotation order are set by its receiving plate or wall. Move its tip or use the guide-size controls.");
    return {...p,cascadeCorner:b.cascadeCorner,cascadeRunGuide:b.cascadeRunGuide,cascadeWallGuide:b.cascadeWallGuide,
      cascadeExtension:b.cascadeExtension,cascadeGuideReference:{...ref,savedSlot:ref.savedSlot??k}};
  });
}

function onRefittedSlab(p:IntersectionPlacement,source:IntersectionPlacement[],baseMidplane:number,tierDatum:number,tierMidplanes:number[][]) {
  if(p.cascadeRunGuide) return !changed(p.z,baseMidplane) || !changed(p.z,tierDatum);
  if(!p.cascadeCorner) return false;
  if(p.undulatingPlateRole==="ground") return !changed(p.z,baseMidplane);
  if(p.undulatingPlateRole==="cut") return !changed(p.z,tierDatum);
  if(p.undulatingPlateRole!=="offset") return false;
  const [role,fraction]=p.cascadeCorner.key.split(":");
  if(role!=="rising" && role!=="descending") return false;
  const run=role==="rising"?0:1, planes=tierMidplanes[run];
  const [n,d]=fraction.split("/").map(Number), station=n*planes.length/d;
  if(!Number.isInteger(station)) return false;
  // An interior station has two copies on different slabs. Its original receiving
  // slab identifies which side of the shared edge to keep if the tier count changes.
  const levels=[...new Set(source.filter(q=>q.undulatingPlateRole==="offset" && q.cascadeCorner?.key.startsWith(role+":"))
    .map(q=>q.cascadeGuideReference?.z).filter((z):z is number=>z!==undefined))].sort((a,b)=>run===0?a-b:b-a);
  const oldOrdinal=levels.findIndex(z=>!changed(z,p.cascadeGuideReference!.z))+1;
  const side=oldOrdinal-n*levels.length/d;
  if(!oldOrdinal || (side!==0 && side!==1)) return false;
  const receiving=planes[station+side-1];
  return receiving!==undefined && !changed(p.z,receiving);
}

/** Match a rebuilt receiver by its saved identity. Slot numbers are local to each
 * plan: its corner within a four-L tier survives inserts on either run. */
function receivingGuides(p:IntersectionPlacement,source:IntersectionPlacement[],rebuilt:IntersectionPlacement[]){
  const role=p.undulatingPlateRole, ref=p.cascadeGuideReference!, slot=ref.savedSlot;
  if(p.cascadeRunGuide) return rebuilt.filter(q=>q.cascadeRunGuide?.run===p.cascadeRunGuide!.run);
  if(p.cascadeWallGuide){
    const w=p.cascadeWallGuide;
    return rebuilt.filter(q=>q.cascadeWallGuide?.key===w.key && q.cascadeWallGuide.corner===w.corner && q.cascadeWallGuide.face===w.face);
  }
  if(p.cascadeExtension) return rebuilt.filter(q=>q.cascadeExtension?.key===p.cascadeExtension!.key);
  const group=rebuilt.filter(q=>q.undulatingPlateRole===role && q.cascadeCorner?.key===p.cascadeCorner?.key && !q.cascadeWallGuide);
  if(group.length<=1) return group;
  if(p.cascadeCorner && slot!==undefined){
    if(role==="ground" && group.includes(rebuilt[slot])) return [rebuilt[slot]];
    if(role==="cut" || role==="offset"){
      const baseCount=source.filter(q=>q.undulatingPlateRole==="ground").length;
      const ordinal=(slot-baseCount)%4;
      const peers=rebuilt.filter(q=>q.undulatingPlateRole===role);
      return peers.filter((q,i)=>i%4===ordinal && q.cascadeCorner?.key===p.cascadeCorner!.key);
    }
  }
  // Older unbound sources can still identify a corner by its tip. If multiple
  // receivers remain possible, only accept dimensions common to every candidate.
  if(p.cascadeCorner){
    const tip=outerCornerTip(p);
    const atTip=group.filter(q=>q.cascadeCorner!.tip.every((v,i)=>!changed(v,tip[i])));
    return atTip.length?atTip:group;
  }
  const oldGroup=source.filter(q=>q.undulatingPlateRole===role && !q.cascadeCorner && !q.cascadeWallGuide && !q.cascadeExtension);
  if(slot!==undefined && oldGroup.length===group.length && oldGroup.every(q=>q.cascadeGuideReference?.savedSlot!==undefined)){
    const ordinal=oldGroup.filter(q=>q.cascadeGuideReference!.savedSlot!<slot).length;
    return [group[ordinal]];
  }
  const pose=ref.pose;
  const original=pose && group.filter(q=>!changed(q.x,pose.x) && !changed(q.y,pose.y) && !changed(q.rz,pose.rz));
  return original?.length?original:group;
}

export function checkDerivedCascadeEdits(source:IntersectionPlacement[], baseMidplane:number,tierDatum:number,tierMidplanes:number[][],
  slots:OfficeSlot[],thickness:number,beforeSlides:()=>OfficeSlot[]) {
  let rebuilt:IntersectionPlacement[]|undefined;
  let refittedPlates:IntersectionPlacement[]|undefined;
  for(const p of source){
    const ref=p.cascadeGuideReference;
    if(!ref) continue;
    if(ref.legacyPose){
      if(!matchesLegacyPose(p,ref.legacyPose))
        throw Error(`Cascaded legacy ${p.undulatingPlateRole??"composition"} ${p.letter} has no matching guide in the current rules. Regenerate the unedited study first, then edit its new guides.`);
      continue;
    }
    let receivers:IntersectionPlacement[]|undefined;
    function matchesRefit(keys:(keyof Pick<IntersectionPlacement,"x"|"y"|"z"|"rx"|"ry"|"rz"|"scale"|"scaleZ">)[]){
      rebuilt??=tierGuidePlacements(slots,thickness);
      receivers??=receivingGuides(p,source,rebuilt);
      return receivers.length>0 && receivers.every(q=>keys.every(k=>!changed(p[k],q[k])));
    }
    if(!ref.pose){
      const depth=ref.scaleZ!==undefined && changed(p.scaleZ,ref.scaleZ);
      const size=ref.size!==undefined && changed(p.scale,ref.size);
      const dimensions=(["scale","scaleZ"] as const).filter(k=>k==="scale"?size:depth);
      let fits=!dimensions.length || matchesRefit(dimensions);
      if(!fits && p.cascadeCorner){
        refittedPlates??=tierGuidePlacements(beforeSlides(),thickness);
        const prior=receivingGuides(p,source,refittedPlates);
        fits=prior.length>0 && prior.every(q=>dimensions.every(k=>!changed(p[k],q[k])));
      }
      if((p.rotationOrder??"XYZ")!=="XYZ" || !fits)
        throw Error(p.cascadeRunGuide
          ?`Cascaded ${p.cascadeRunGuide.run} V depth follows the receiving slab and its rotation order is fixed. Edit its plan pose or change slab thickness.`
          :depth?"Cascaded corner L depth and rotation order are set by its receiving plate or wall. Move its tip or use the guide-size controls."
          :"Cascaded L size, depth and rotation order follow the guide settings and receiving slab or wall. Move its tip in plan or use the size controls.");
    }
    if(p.cascadeWallGuide) continue; // The wall rule checks the elevation of the rotated tip.
    const heightChanged=changed(p.z,ref.z);
    if(ref.pose){
      const pose=ref.pose;
      const keys=(["x","y","rx","ry","rz","scale","scaleZ"] as const).filter(k=>changed(p[k],pose[k]));
      const edits=heightChanged?[...keys,"z" as const]:keys;
      if(p.letter!=="L" || p.scaleX!==1 || p.scaleY!==1 || (p.rotationOrder??"XYZ")!=="XYZ" ||
         (edits.length && !matchesRefit(edits))){
        if(p.cascadeExtension)
          throw Error("Cascaded extension L must meet its receiving rail at the plate elevation. Move the defining plate edge or change tier settings to relocate it.");
        throw Error(p.undulatingPlateRole==="roof"
          ?"Cascaded roof Ls follow the finished floor perimeter and tier openings. Move the defining floor or tier edge to change the roof."
          :"Cascaded step-wall Ls follow the shared tier edge. Move its horizontal plate Ls to relocate the wall or change tier spacing to adjust its height.");
      }
    }else if(heightChanged && !onRefittedSlab(p,source,baseMidplane,tierDatum,tierMidplanes)){
      const name=p.cascadeRunGuide?`${p.cascadeRunGuide.run} V`:p.cascadeExtension?"extension L":"plate L";
      throw Error(`Cascaded ${name} elevation follows its receiving plate. Change tier spacing or tier counts to adjust its height.`);
    }
  }
}
