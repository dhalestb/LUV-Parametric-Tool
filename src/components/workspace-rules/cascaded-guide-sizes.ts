import { Vector3 } from "three";
import type { OfficePlate, OfficeSlot, OfficeVoid, Pt } from "./contracts";
import {undulatingDimensionError,type UndulatingDimensions} from "./folded-undulating-dimensions";
import { letterBounds, outerCornerTip, plateCornerRule, tierTipRule, wallGuideRule } from "./folded-undulating-guide-rules";
import { fitEditedWallGuide, wallTip } from "./cascaded-wall-guides";

const tolerance=1e-7;
const distance=(a:Pt,b:Pt)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

export const cascadeGuideSizing={
  settingsError:undulatingDimensionError,
  corner(size:number,shortestEdge:number){return tierTipRule.fit(size,shortestEdge);},
  runV(size:number,width:number,reaches:number[],counts:number[]){
    return tierTipRule.fit(size,Math.min(width,...reaches.map((reach,i)=>reach/counts[i])));
  },
};

/** A shared corner keeps the size from the first loop that placed it. */
export function cascadeGuideSizeFailures(slots:OfficeSlot[], plates:OfficePlate[], roofCuts:OfficeVoid[],
  cuts:number[][], copies:number[][], loops:Record<string,number[]>, dims:UndulatingDimensions) {
  const limits=new Map<number,number>();
  const indices=(role:OfficeSlot["undulatingPlateRole"])=>slots.flatMap((s,i)=>s.undulatingPlateRole===role?[i]:[]);
  const ground=plates.find(p=>p.id==="ground")!, roof=plates.find(p=>p.role==="roof")!;
  const tiers=plates.filter(p=>p.role==="working");
  function loop(group:number[], points:Pt[], preset:number, uniform=false) {
    const lengths=points.map((p,i)=>distance(p,points[(i+1)%points.length]));
    group.forEach((index,i)=>{
      if(limits.has(index)) return;
      const span=uniform?Math.min(...lengths):Math.min(lengths[i],lengths[(i+lengths.length-1)%lengths.length]);
      limits.set(index,cascadeGuideSizing.corner(preset,span));
    });
  }
  loop(indices("ground"),ground.polygon,dims.mainGuideSize);
  cuts.forEach((group,i)=>{
    const points=group.map(index=>slots[index].cascadeCorner!.tip);
    loop(group,points,dims.mainGuideSize);
    loop(copies[i],points,dims.offsetGuideSize,true);
  });
  for(const [id,group] of Object.entries(loops)){
    const plate=plates.find(p=>p.id===id)!;
    loop(group,plate.polygon,plate.role==="ground"?dims.mainGuideSize:dims.offsetGuideSize);
  }
  loop(indices("roof").slice(0,roof.polygon.length),roof.polygon,plateCornerRule.roofGuideSize);
  for(const cut of roofCuts){
    const rising=cut.id==="cascade-roof-cut-rising";
    const sources=tiers.flatMap((p,i)=>(p.zTop>ground.zTop)===rising?(loops[p.id]??copies[i]):[]);
    cut.guideIndices?.forEach((index,i)=>{
      if(limits.has(index)) return;
      const source=sources.find(j=>distance(outerCornerTip(slots[j]),cut.polygon[i])<tolerance);
      if(source!==undefined && limits.has(source)) limits.set(index,limits.get(source)!);
    });
  }
  const extent=letterBounds().getSize(new Vector3());
  for(const plate of plates){
    const groups=plate.cascadeEdgeWall??plate.undulatingWall;
    if(!groups) continue;
    const tips=groups.guides.map(i=>wallTip(slots[i]));
    if(tips.length!==4) continue;
    const span=Math.hypot(tips[1][0]-tips[0][0],tips[1][1]-tips[0][1]);
    const size=wallGuideRule.size(dims.wallGuideSize,span,tips[2][2]-tips[0][2],extent);
    const clipped=groups.guides.some(i=>slots[i].cascadeWallGuide?.offset.some(delta=>delta!==0));
    for(const i of [...groups.guides,...(plate.cascadeEdgeWall?.pocketGuides??[])]){
      const guide={...slots[i],scale:size};
      if(clipped) fitEditedWallGuide(guide,plate.polygon);
      limits.set(i,guide.scale);
    }
  }
  return slots.flatMap((s,index)=>{
    if(s.cascadeRunGuide) return s.prefer==="V" && s.rx===0 && s.ry===0 && Number.isFinite(s.scale) && s.scale>0?[]:[index];
    const limit=limits.get(index);
    if(limit===undefined || s.prefer!=="L" || !Number.isFinite(s.scale) || s.scale<=0) return [index];
    const wall=s.undulatingPlateRole==="wall";
    const orientation=wall?Math.abs(Math.cos(s.rx*Math.PI/180)*Math.cos(s.ry*Math.PI/180))<tolerance:s.rx===0 && s.ry===0;
    const sized=Math.abs(s.scale-limit)<=tolerance;
    const depth=wall?s.scale*extent.z*(s.scaleZ??1):0;
    return orientation && sized && (!wall || depth>0 && depth<=dims.wallThickness+tolerance)?[]:[index];
  });
}
