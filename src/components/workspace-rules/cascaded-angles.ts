import { Vector3 } from "three";
import type { IntersectionPlacement } from "../architecturalConnections";
import { cascadeLetterRules as letters, cascadeArchitectureRules as architecture } from "./cascaded-terraced-plates.rules";
import { radians, vec, perpendicular, advance, length, bearing, midpoint, area, rightOf } from "./cascaded-layout";
import { wallTip, type WallGuideFit } from "./cascaded-wall-guides";
import type { CascadePanelSeat } from "./cascaded-wall.rules";
import type { OfficeField, OfficePlan, OfficePlate, OfficeSlot, Pt } from "./contracts";
import { CASCADED } from "./cascaded-runs";
import { undulatingDimensions } from "./folded-undulating-dimensions";
import { cornerGuide, GUIDE_CLEARANCE, letterBounds, outerCornerTip } from "./folded-undulating-guide-rules";
import { undulatingPlateOffsetError, undulatingTierCountError } from "./folded-undulating-work-surface.rules";

export { cascadeBaseAngles, defaultCascadeBaseAngle, cascadePlatformRule } from "./cascaded-runs";
export function cascadePlatformWidthError(width?: number, field?: Pick<OfficeField,"width"|"depth">) {
  const minimum=letters.platforms.dimensions.customWidthMinimum(field);
  if (width !== undefined && (!Number.isFinite(width) || width < minimum))
    return `Use a platform width of at least ${minimum} ft, or choose Auto.`;
}
export function cascadeBaseAngleError(angle: OfficeField["cascadeBaseAngle"] = letters.forkAngle.defaultAngle) {
  if (angle !== "auto" && !letters.forkAngle.angles.includes(angle))
    return "Choose Auto or an acute Cascaded base angle of 15°, 30°, 45°, 60° or 75°.";
}
export function cascadeMinimumGapError(gap?: number) {
  if (gap !== undefined && (!Number.isFinite(gap) || gap < 0))
    return "Enter a minimum gap of zero or more feet between the stepped runs.";
}
export function cascadeTierError(height: number, spacing: number, floor: number, above?: number, below?: number) {
  const error = undulatingPlateOffsetError(height,spacing,floor) ?? architecture.tiers.runs.countError(above,below)
    ?? undulatingTierCountError(height,spacing,above,below,floor);
  if (error) return error;
  if ((above ?? 1) + (below ?? 1) > architecture.roofClearance.clearance.maximumTiers(height,spacing,floor))
    return `Both Cascaded runs need at least one step and ${architecture.roofClearance.clearance.minimum} ft of roof clearance. Reduce the tier spacing or increase the height.`;
}

function addGuides(slots: OfficeSlot[], points: Pt[], z: number, size: number, role: "ground"|"roof"|"cut",
  field:OfficeField, center:[number,number,number]) {
  return points.map((p,i) => {
    const next = points[(i+1)%points.length], prev = points[(i+points.length-1)%points.length];
    const edge = bearing(p,next), interior = (bearing(p,prev)-edge+360)%360;
    const fit = letters.guideSizes.sizing.corner(size,Math.min(length(p,next),length(p,prev)));
    const guide=cornerGuide(p,z,edge+interior/2-45,fit,role).slot;
    slots.push(letters.baseCorners.fitInsideField(guide,field,center));
    return slots.length-1;
  });
}

function wallFrame(edge: [Pt,Pt], inward: Pt, width:number, fit?:WallGuideFit) {
  const [a,b]=edge;
  const span=length(a,b), heading=bearing(a,b);
  let along:Pt=[(b[0]-a[0])/span,(b[1]-a[1])/span], wallHeading=heading;
  const depth=fit?.centerDepth??width/2;
  const midEdge=edge.map(p=>advance(p,inward,depth));
  if(fit){
    midEdge[0]=advance(midEdge[0],along,fit.startInset);
    midEdge[1]=advance(midEdge[1],along,-fit.endInset);
    if(fit.offsets.some(([x,y])=>x!==0 || y!==0)){
      fit.offsets.forEach(([alongEdge,intoPlate],i)=>{
        midEdge[i]=advance(advance(midEdge[i],along,alongEdge),inward,intoPlate);
      });
      const dx=midEdge[1][0]-midEdge[0][0],dy=midEdge[1][1]-midEdge[0][1];
      if(dx*along[0]+dy*along[1]<=1e-7) throw Error("The two Cascaded wall ends must remain in order and have a positive span.");
      along=[dx/Math.hypot(dx,dy),dy/Math.hypot(dx,dy)];
      inward=perpendicular(along);
      wallHeading=bearing(midEdge[0],midEdge[1]);
    }
  }
  return {along,inward,heading,wallHeading,span,depth,midEdge};
}

// This outline comes from the plate edge and any authorized end offsets, before
// drawing through the wall Ls. It is also the reference for the built panel.
function requiredWallOutline(frame:ReturnType<typeof wallFrame>, width:number, fit?:WallGuideFit) {
  const {midEdge,along,inward,depth}=frame;
  const a=advance(midEdge[0],along,-(fit?.startInset??0));
  const b=advance(midEdge[1],along,fit?.endInset??0);
  return [advance(a,inward,-depth),advance(b,inward,-depth),advance(b,inward,width-depth),advance(a,inward,width-depth)];
}

function drawWall(slots: OfficeSlot[], frame:ReturnType<typeof wallFrame>, z0:number, z1:number,
  width: number, guideSize: number, id: string, fit?:WallGuideFit) {
  const {along,inward,heading,wallHeading,span,depth,midEdge}=frame;
  const box=letterBounds(), extent=box.getSize(new Vector3());
  const verticalInset=fit?Math.min(GUIDE_CLEARANCE,(z1-z0)/8):0;
  const size=letters.wallGuides.corners.size(guideSize,fit?length(midEdge[0],midEdge[1]):span,z1-z0-2*verticalInset,extent);
  const guides = [0,1,2,3].map(corner=>{
    const euler=letters.wallGuides.corners.rotationAtHeading(wallHeading,corner);
    const p=midEdge[corner===0||corner===3?0:1];
    const tip=new Vector3(p[0],p[1],corner<2?z0+verticalInset:z1-verticalInset);
    const origin=tip.sub(new Vector3(box.min.x*size,box.min.y*size,0).applyEuler(euler));
    slots.push({x:origin.x,y:origin.y,z:origin.z,rx:euler.x/radians,ry:euler.y/radians,rz:euler.z/radians,
      scale:size,scaleZ:letters.wallGuides.corners.depthScale(fit?.letterDepth??width,size,extent),prefer:"L",undulatingPlateRole:"wall"});
    return slots.length-1;
  });
  const tips=guides.map((i,corner)=>{
    const s=slots[i];
    const tip=wallTip(s);
    if(fit) s.cascadeWallGuide={key:fit.key,corner,heading,tip,offset:fit.offsets[corner===0||corner===3?0:1]};
    return new Vector3(...tip);
  });
  const ends=tips.slice(0,2).map(t=>[t.x,t.y] as Pt);
  if(fit){
    ends[0]=advance(ends[0],along,-fit.startInset);
    ends[1]=advance(ends[1],along,fit.endInset);
  }
  let front=ends.map(p=>advance(p,inward,-depth));
  let pocketGuides:number[]|undefined;
  if(fit?.pocketFace){
    // Seat the outer skin of the new upright Ls on the face seen from the terrace.
    const halfLetter=extent.z*size*slots[guides[0]].scaleZ!/2;
    pocketGuides=guides.map(index=>{
      const center=slots[index];
      const position=advance([center.x,center.y],inward,halfLetter-depth);
      const face={...center,x:position[0],y:position[1]};
      face.cascadeWallGuide={...center.cascadeWallGuide!,face:"pocket",tip:wallTip(face)};
      return slots.push(face)-1;
    });
    front=pocketGuides.slice(0,2).map((index,i)=>{
      const [x,y]=wallTip(slots[index]);
      return advance(advance([x,y],along,i?fit.endInset:-fit.startInset),inward,-halfLetter);
    });
  }
  const lowerZ=pocketGuides?wallTip(slots[pocketGuides[0]])[2]:tips[0].z;
  const upperZ=pocketGuides?wallTip(slots[pocketGuides[2]])[2]:tips[2].z;
  const plate:OfficePlate={id,role:"wall",zTop:upperZ+verticalInset,thickness:upperZ-lowerZ+2*verticalInset,polygon:[
    front[0],front[1],
    advance(ends[1],inward,width-depth),advance(ends[0],inward,width-depth)]};
  return {plate,guides,pocketGuides};
}

function edgeWallLayouts(seats:CascadePanelSeat[], width:number, source:IntersectionPlacement[],
  roof:OfficePlate, roofCuts:OfficePlan["voids"], baseMidplane:number, guideSize:number) {
  const openings=roofCuts.map(c=>c.polygon);
  function layout(seat:CascadePanelSeat){
    const {fit,clip,inward}=letters.wallGuides.fitSeat(seat,width);
    return {seat,fit,clip,inward,frame:wallFrame(seat.edge,inward,width,fit)};
  }
  const parents=new Map<string,NonNullable<CascadePanelSeat["parent"]>>();
  for(const seat of seats) if(seat.parent) parents.set(seat.key,seat.parent);
  const layouts=seats.flatMap(seat=>{
    const full=layout(seat);
    const parts=architecture.wallSeats.splitAtRoofOpenings(seat,full.frame,full.fit.startInset,openings,baseMidplane);
    return parts.map(part=>{
      if(part.parent) parents.set(part.key,part.parent);
      return part===seat ? full : layout(part);
    });
  });
  const keys=new Set([...layouts.map(l=>l.seat.key),...Array.from(parents.values(),p=>p.key)]);
  function rebuiltTips(key:string, saved:[Pt,Pt]){
    // A previously whole rail can now have several receivers. Recover its full
    // edge before distributing the saved end offsets to the child panels.
    let seat=layouts.find(l=>l.seat.key===key)?.seat??seats.find(s=>s.key===key);
    if(!seat){
      const part=seats.find(s=>s.parent?.key===key);
      if(!part) throw Error(`Cascaded cannot resolve the receiving edge for the edited wall L on ${key}.`);
      const {start,end}=part.parent!, [a,b]=part.edge;
      const at=(t:number):Pt=>[a[0]+(b[0]-a[0])*(t-start)/(end-start),a[1]+(b[1]-a[1])*(t-start)/(end-start)];
      seat={...part,key,edge:[at(0),at(1)]};
    }
    const {fit,inward}=letters.wallGuides.fitSeat(seat,width);
    fit.offsets=saved;
    const frame=wallFrame(seat.edge,inward,width,fit), guides:OfficeSlot[]=[];
    drawWall(guides,frame,seat.bottom,seat.top,width,guideSize,key,fit);
    return {heading:frame.heading,tips:guides.map(s=>s.cascadeWallGuide!.tip)};
  }
  const offsetsFor=letters.wallGuides.savedOffsets(source,keys,rebuiltTips);
  function offsets(key:string):[Pt,Pt]{
    const parent=parents.get(key);
    if(!parent) return offsetsFor(key);
    const [first,last]=offsets(parent.key);
    const at=(t:number):Pt=>[first[0]+(last[0]-first[0])*t,first[1]+(last[1]-first[1])*t];
    return offsetsFor(key,[at(parent.start),at(parent.end)]);
  }
  return layouts.map(l=>{
    l.fit.offsets=offsets(l.seat.key);
    const original=l.frame;
    l.frame=wallFrame(l.seat.edge,l.inward,width,l.fit);
    if(l.seat.upperReceiver) l.frame.midEdge.forEach((tip,end)=>{
      const conflict=architecture.wallSeats.roofSeatConflict(tip,roof.polygon,roofCuts);
      if(conflict) throw Error(`Cascaded wall ${l.seat.key}, lower L ${end+1} / upper L ${4-end}, cannot meet solid roof ${conflict}. Move its wall or plate L back onto the retained roof.`);
    });
    if(l.seat.roofJoints?.some(Boolean) && l.fit.offsets.some(([x,y])=>x!==0 || y!==0))
      l.clip=architecture.wallSeats.editedJointClip(l.seat,original.midEdge,l.frame.midEdge,roofCuts,
        requiredWallOutline(original,width,l.fit),l.clip);
    return l;
  });
}

function drawEdgeWalls(slots:OfficeSlot[], layouts:ReturnType<typeof edgeWallLayouts>, width:number, guideSize:number) {
  return layouts.map(({seat,frame,fit,clip},i)=>{
    const {receiver,lowerReceiver,upperReceiver,datum,bottom,top}=seat;
    const {plate,guides,pocketGuides}=drawWall(slots,frame,bottom,top,width,guideSize,`cascade-edge-wall-${i+1}`,fit);
    plate.polygon=clip(plate.polygon);
    if(fit.offsets.some(([x,y])=>x!==0 || y!==0)){
      for(const index of [...guides,...(pocketGuides??[])]) letters.wallGuides.fitEdited(slots[index],plate.polygon);
    }
    plate.cascadeEdgeWall={guides,receiver,datum};
    if(upperReceiver) plate.cascadeEdgeWall.upperReceiver=upperReceiver;
    if(lowerReceiver) Object.assign(plate.cascadeEdgeWall,{lowerReceiver,pocketGuides});
    return plate;
  });
}

export function angledCascadePlan(field: OfficeField, center: [number,number,number], source: IntersectionPlacement[] = []): OfficePlan {
  return buildCascadePlan(field,center,letters.guideSizes.anchorResizes(source),true);
}

function buildCascadePlan(field:OfficeField,center:[number,number,number],source:IntersectionPlacement[],suggestGap:boolean): OfficePlan {
  const requestedAngle = field.cascadeBaseAngle === undefined ? letters.forkAngle.defaultAngle : field.cascadeBaseAngle;
  const dims=undulatingDimensions(field.undulatingDimensions);
  const offset=field.undulatingPlateOffset??architecture.tiers.runs.defaultSpacing;
  const up=field.undulatingPositiveTiers, down=field.undulatingNegativeTiers;
  const error=cascadeBaseAngleError(requestedAngle)??cascadePlatformWidthError(field.cascadePlatformWidth,field)??cascadeMinimumGapError(field.cascadeMinimumGap)??letters.guideSizes.sizing.settingsError(field.undulatingDimensions)??cascadeTierError(field.height,offset,dims.floorThickness,up,down);
  if(error) throw Error(error);
  const angles=requestedAngle==="auto"?letters.forkAngle.angles:[requestedAngle];
  const minimumGap=field.cascadeMinimumGap??0;
  const layout=letters.staggeredStarts.fitter.layout(field,offset);
  function fitSize(minimumWidth:number,tierLength:number,fixedWidth?:number) {
    const size={minimumWidth,minimumTierLength:letters.platforms.minimumTierLength(tierLength,dims.wallThickness),fixedWidth};
    const testAngles=(gapRatios:readonly number[],exactWallLanding=false)=>angles.map(angle=>({
      angle,fit:letters.staggeredStarts.fitPlatforms(field,[center[0],center[1]],letters.forkAngle.trialPair(angle),dims.wallThickness,layout,size,gapRatios,exactWallLanding)
    }));
    const minimumGapRatio=minimumGap/(fixedWidth??minimumWidth);
    const trials=letters.staggeredStarts.fitter.tryGaps(minimumGapRatio,testAngles);
    return {size,trials,fits:trials.flatMap(({fit})=>fit?[fit]:[])};
  }
  const {minimum,compactMinimum}=letters.platforms.dimensions;
  const search=letters.platforms.dimensions.fitSizes(field,fitSize);
  const {trials,fits,size:{minimumWidth,minimumTierLength}}=search;
  const angleEvidence=trials.map(({angle,fit})=>{
    const shareNote=fit && fit.excessShare>1e-10?" (above target in tested fits)":"";
    return `${angle}° ${fit?(100*fit.floorArea/(field.width*field.depth)).toFixed(2)+"%"+shareNote:"no fit in this search"}`;
  });
  if(!fits.length){
    const angleLabel=requestedAngle==="auto"?"at any of the five base angles":`at ${requestedAngle}°`;
    const gapLabel=minimumGap>0?`a minimum gap of ${minimumGap} ft`:"an open fork";
    const widthDetail=field.cascadePlatformWidth===undefined && minimumWidth<minimum && field.width!==field.depth
      ? `Auto tried widths down to ${compactMinimum} ft in 3-inch steps.` : `The minimum platform width for this search is ${field.cascadePlatformWidth??minimumWidth} ft.`;
    let next=requestedAngle==="auto"?"Adjust the gap, tier counts, field, or platform width.":"Try Auto base angle, or adjust the gap, tier counts, field, or platform width.";
    if(suggestGap && field.width===20 && field.depth===20 && requestedAngle===30 && minimumGap>0){
      // Replay the same seed, settings and saved edits. Only suggest a gap whose plan passes.
      for(const gap of letters.staggeredStarts.fitter.smallerGaps){
        if(gap>=minimumGap) continue;
        try {
          const trial=buildCascadePlan({...field,cascadeMinimumGap:gap},center,source,false);
          if(trial.checks.some(check=>check.status!=="pass")) continue;
          next=gap===0 ? "Both runs fit these settings with No minimum selected for the gap."
            : `Both runs fit these settings with a tested minimum gap of ${gap} ft. Enter ${gap} under Custom minimum gap.`;
          break;
        } catch {
          // A different gap can also invalidate a saved guide or a tier count.
        }
      }
    }
    throw Error(`Cascaded platforms do not fit the ${field.width} × ${field.depth} ft field ${angleLabel} with ${gapLabel} and these tier counts. ${widthDetail} Each tier needs at least ${minimumTierLength} ft of length and the connector needs ${minimum} ft of depth. ${next}`);
  }
  const {eligible,footprint}=letters.staggeredStarts.fitter.select(fits,layout.angleChoice);
  const limit=architecture.roofClearance.clearance.maximumTiers(field.height,offset,dims.floorThickness);
  const allocate=(reaches:number[])=>architecture.tiers.allocation.counts(reaches,minimumTierLength,limit,up,down);
  const fittedCounts=allocate(footprint.reaches);
  const bottom=center[2]-field.height/2, ceiling=center[2]+field.height/2;
  const [[,zFloor,thickness],[,zRoof,roofDepth]]=architecture.slabDepth.slabs.levels(bottom,ceiling,dims.floorThickness);
  const slots:OfficeSlot[]=[];
  const {width}=footprint;
  const vSize=letters.guideSizes.sizing.runV(dims.mainGuideSize,width,footprint.reaches,fittedCounts);
  const fitHeadings=footprint.vs.map(v=>(letters.runAlignment.bearing(v)+360)%360);
  const fitKey=JSON.stringify([footprint.vs.map(v=>v.foot),fitHeadings,width,footprint.reaches,vSize]);
  const vSlots=letters.forkAngle.restore(footprint.vs.map(v=>letters.forkAngle.place(v,vSize,zFloor,fitKey,field.undulatingCutSeed??0)),source);
  const runs=vSlots.map((v,i)=>letters.runAlignment.fromV(v,width,footprint.reaches[i]));
  const [rise,fall]=runs;
  const {headings,angle,rotation,matchesRequest}=letters.forkAngle.resolveHeadings(
    rise.direction,fall.direction,fitHeadings,eligible,footprint.rotation,requestedAngle);
  const shoulder=architecture.separation.forkOffset(footprint.gap,width,angle*radians/2);
  const base=letters.baseCorners.fromRails(rise,fall,headings.positive,angle,width,shoulder);
  const sectionsFor=(counts:number[])=>letters.sharedEdges.sections(runs,counts);
  const fittedSections=sectionsFor(fittedCounts), bearings=[headings.positive,headings.negative];
  const oldDatum=source.find(s=>s.undulatingPlateRole==="ground")?.z;
  const oldTierLs=source.filter(s=>s.undulatingPlateRole==="offset");
  const legacyFits=oldDatum!==undefined && letters.staggeredStarts.sameFit(source.find(s=>s.cascadeRunGuide)?.cascadeRunGuide?.layout,fitKey)
    && oldTierLs.filter(s=>s.z>oldDatum).length===4*fittedCounts[0] && oldTierLs.filter(s=>s.z<oldDatum).length===4*fittedCounts[1];
  const auto=[up===undefined,down===undefined];
  const {offsets,refitCounts}=letters.sharedEdges.savedOffsets(base,fittedSections,bearings,source,legacyFits,auto,
    prior=>allocate(letters.sharedEdges.editedReaches(footprint.reaches,prior)));
  const reaches=letters.sharedEdges.editedReaches(footprint.reaches,offsets);
  const counts=allocate(reaches), zBase=architecture.tiers.baseElevation(zFloor,counts[1],offset);
  const changedCounts=refitCounts && refitCounts.some((count,i)=>count!==counts[i]);
  const cascadeGuideWarnings=[...new Set([...(changedCounts?letters.sharedEdges.checkStations(source,refitCounts):[]),
    ...letters.sharedEdges.checkStations(source,counts)])];
  const baseMidplane=zBase-thickness/2;
  const tierDatum=changedCounts?architecture.tiers.baseElevation(zFloor,refitCounts[1],offset)-thickness/2:baseMidplane;
  const tierMidplanes=(refitCounts??counts).map((count,i)=>Array.from({length:count},(_,j)=>tierDatum+offset*architecture.tiers.step(i,j)));
  const sections=counts.every((n,i)=>n===fittedCounts[i])?fittedSections:sectionsFor(counts);
  const saved=letters.baseCorners.resolve(base,sections,bearings,offsets,auto);
  letters.staggeredStarts.checkLanding(saved.points,fall.direction,dims.wallThickness);
  if([...saved.points,...saved.edges.flat(2)].some(p=>Math.abs(p[0]-center[0])>field.width/2+1e-6 || Math.abs(p[1]-center[1])>field.depth/2+1e-6))
    throw Error("Cascaded corner L tips must stay inside the selected field.");
  for(const [i,run] of runs.entries()){
    const delta=saved.startMoves[i];
    vSlots[i].x+=delta[0]; vSlots[i].y+=delta[1];
    vSlots[i].z=zBase-thickness/2;
    letters.forkAngle.checkBounds(vSlots[i],field,center,thickness);
    const edges=saved.edges[i];
    for(let j=1;j<edges.length;j++){
      const a=edges[j-1][0],b=edges[j][0];
      const depth=(b[0]-a[0])*run.direction[0]+(b[1]-a[1])*run.direction[1];
      if(depth<minimumTierLength-1e-7)
        throw Error(`Cascaded ${i===0?"rising":"descending"} tier ${j} needs at least ${minimumTierLength} ft between its shared edges.`);
    }
  }
  const tips=(group:number[])=>group.map(i=>outerCornerTip(slots[i]));
  function placePlateGuides(targetSlots:OfficeSlot[], receivers:typeof saved, elevation:number) {
    const baseGuides=addGuides(targetSlots,receivers.points,elevation-thickness/2,dims.mainGuideSize,"ground",field,center);
    receivers.stamp(targetSlots,baseGuides,receivers.baseKeys);
    const cuts:number[][]=[], assigned:number[]=[];
    receivers.edges.forEach((edges,i)=>{
      for(let j=0;j<edges.length-1;j++){
        const edge=edges[j], end=edges[j+1];
        cuts.push(addGuides(targetSlots,[edge[0],end[0],end[1],edge[1]],elevation-thickness/2,dims.mainGuideSize,"cut",field,center));
        assigned.push(architecture.tiers.step(i,j));
      }
    });
    const ground=architecture.connector.fromTips("ground",baseGuides.map(i=>outerCornerTip(targetSlots[i])),elevation,thickness);
    const copies=letters.tierGuides.copy(cuts,targetSlots,ground,0,assigned,offset,dims.offsetGuideSize);
    cuts.forEach((group,i)=>{
      for(const index of copies[i]) targetSlots[index]=letters.baseCorners.fitInsideField(targetSlots[index],field,center);
      receivers.stamp(targetSlots,group,receivers.tierKeys[i]);
      receivers.stamp(targetSlots,copies[i],receivers.tierKeys[i]);
    });
    return {baseGuides,cuts,assigned,ground,copies};
  }
  const {baseGuides,cuts,assigned,ground,copies}=placePlateGuides(slots,saved,zBase);
  const steps=architecture.terraces.fromGuides(copies,slots,ground);
  const baseFace=architecture.walls.readPlate(slots,ground,baseGuides);
  const tierFaces=steps.map((p,i)=>architecture.walls.readPlate(slots,p,copies[i]));
  const shared=architecture.walls.sharedSteps(baseFace,tierFaces);
  const walls=shared.map(({edge,inward,lower,higher},i)=>{
    const {plate,guides}=drawWall(slots,wallFrame(edge,inward,dims.wallThickness),lower.midplane,higher.midplane,
      dims.wallThickness,dims.wallGuideSize,`cascade-wall-${i+1}`);
    plate.undulatingWall={guides,receivers:[lower.id,higher.id],outward:[-inward[0],-inward[1]]};
    return plate;
  });
  // Keep historical saved slot indices even though the two Vs were placed first.
  slots.push(...vSlots);
  const edge=letters.runAlignment.fieldEdge(headings.positive,field,center);
  const floorCorners=architecture.roof.fieldCorners(field,center,edge);
  const boundary=architecture.terraces.traceExtensions(slots,source,floorCorners);
  const extensions=architecture.connector.extensions(ground,floorCorners).map(plate=>
    boundary.trace(plate,plate.id,baseGuides,dims.mainGuideSize));
  const terminals=architecture.terraces.terminalTiers(counts[0],steps.length);
  const finishedSteps=steps.slice();
  for(const {index,end} of terminals){
    const extended=architecture.terraces.extendTerminal(steps[index],floorCorners);
    finishedSteps[index]=boundary.trace(extended,end,copies[index],dims.offsetGuideSize);
  }
  const terminalPlates=terminals.map(({index})=>finishedSteps[index]);
  const floorEdges=letters.roofCorners.floorEdges([ground,...finishedSteps,...extensions]);
  const perimeter=letters.roofCorners.perimeterCorners(floorEdges);
  const roofGuides=addGuides(slots,perimeter,zRoof-roofDepth/2,letters.roofCorners.size,"roof",field,center);
  const roof=architecture.roof.fromTips("roof",tips(roofGuides),zRoof,roofDepth);
  const roofCuts=architecture.roof.cuts(finishedSteps,finishedSteps.map((p,i)=>boundary.loops[p.id]??copies[i]),counts[0],slots,roofGuides);
  const finishedFaces=finishedSteps.map((p,i)=>boundary.loops[p.id]
    ? architecture.walls.readPlate(slots,p,boundary.loops[p.id]) : tierFaces[i]);
  const fillFaces=extensions.map(p=>architecture.walls.readPlate(slots,p,boundary.loops[p.id]));
  const roofFace=architecture.walls.readPlate(slots,roof,roofGuides);
  const railSeats=architecture.wallSeats.edgeSeats(baseFace,finishedFaces,fillFaces,roofFace,shared,headings);
  const edgeLayouts=edgeWallLayouts(railSeats,dims.wallThickness,source,roof,roofCuts,baseFace.midplane,dims.wallGuideSize);
  const panelSeats=edgeLayouts.map(l=>l.seat);
  const edgeWalls=drawEdgeWalls(slots,edgeLayouts,dims.wallThickness,dims.wallGuideSize);
  // A slide can change the final corner's fitted size. An editor can legitimately
  // submit the size and depth from the refit immediately preceding that slide.
  function beforeSlides() {
    const prior=new Map<string,Pt>();
    for(const p of source) if(p.cascadeCorner) prior.set(p.cascadeCorner.key,p.cascadeCorner.offset);
    const n=allocate(letters.sharedEdges.editedReaches(footprint.reaches,prior));
    const receivers=letters.baseCorners.resolve(base,sectionsFor(n),bearings,prior,auto);
    const priorSlots:OfficeSlot[]=[];
    placePlateGuides(priorSlots,receivers,architecture.tiers.baseElevation(zFloor,n[1],offset));
    return priorSlots;
  }
  letters.baseCorners.checkDerivedEdits(source,baseMidplane,tierDatum,tierMidplanes,slots,thickness,beforeSlides);
  cascadeGuideWarnings.push(...letters.baseCorners.rotationWarnings(source,slots));
  const plates=[ground,roof,...finishedSteps,...walls,...extensions,...edgeWalls];
  const checks:OfficePlan["checks"]=[];
  function check(label:string, ok:boolean, detail:string){checks.push({label,status:ok?"pass":"fail",detail});}
  const [lowerBack,lowerOuter,,,,,upperOuter,upperBack] = ground.polygon;
  const risingStart = length(lowerBack,lowerOuter), descendingStart = length(upperBack,upperOuter);
  const endWidth = length(lowerBack,upperBack);
  check("Base angle",matchesRequest,`The two horizontal V outer arms set the base angle to ${angle.toFixed(1)}°.`+
    (requestedAngle==="auto"?` Auto compared field coverage (${angleEvidence.join(", ")}). ${angle===footprint.angle?"The seed selected":"The saved V arms specify"} ${angle}° from the eligible angles (${eligible.map(f=>f.angle+"°").join(", ")}), each within ${Math.round(100*(1-architecture.floorArea.coverageRatio))}% of the best qualifying floor area.`:""));
  const starts=vSlots.map(v=>letters.runAlignment.fromV(v,width,0).start);
  check("Staggered starts",Math.abs(risingStart-descendingStart)>1e-6 && length(starts[0],lowerOuter)<1e-6 && length(starts[1],upperOuter)<1e-6,
    `The foot of each V outer arm starts its first tier, ${risingStart.toFixed(2)} ft and ${descendingStart.toFixed(2)} ft from the back edge.`);
  check("Connector guides",baseGuides.length===8,"Eight corner Ls trace the back edge, the fork and both landings.");
  check("Roof guides",perimeter.length>=3 && roofGuides.every((index,i)=>
    Math.abs(slots[index].z-(roof.zTop-roof.thickness/2))<1e-7 && length(roof.polygon[i],perimeter[i])<1e-7),
    `${roofGuides.length} horizontal L tips trace the outside turns of the combined base, finished tiers and extensions at roof level.`);
  checks.push(architecture.roof.checkGuides(roof,finishedSteps,zBase,slots,roofCuts));
  check("Run guides",cuts.length===counts[0]+counts[1]&&cuts.every(g=>g.length===4),`${cuts.length} four-corner groups mark the angled floor strips.`);
  check("Copied guides",copies.every((g,i)=>g.every((v,j)=>length(outerCornerTip(slots[v]),outerCornerTip(slots[cuts[i][j]]))<1e-6)),"Copied L tips retain the run footprints.");
  check("Tier guide elevations",copies.every((g,i)=>g.every(v=>Math.abs(slots[v].z-(steps[i].zTop-thickness/2))<1e-6)),"Floor Ls sit halfway through each slab.");
  const pocketWalls=edgeWalls.filter(w=>w.cascadeEdgeWall!.lowerReceiver);
  function uprightCorners(group:number[]=[]) {
    if(group.length!==4 || new Set(group).size!==4) return false;
    if(!group.every(i=>slots[i]?.prefer==="L" && slots[i].undulatingPlateRole==="wall")) return false;
    const [a,b,c,d]=group.map(i=>wallTip(slots[i]));
    return Math.hypot(a[0]-b[0],a[1]-b[1])>1e-7 && c[2]>b[2]
      && Math.abs(a[2]-b[2])<1e-7 && Math.abs(c[2]-d[2])<1e-7
      && Math.hypot(a[0]-d[0],a[1]-d[1])<1e-7 && Math.hypot(b[0]-c[0],b[1]-c[1])<1e-7;
  }
  check("Wall guides",walls.length===shared.length && edgeWalls.length===panelSeats.length
    && walls.every(w=>uprightCorners(w.undulatingWall?.guides)) && edgeWalls.every(w=>uprightCorners(w.cascadeEdgeWall?.guides))
    && pocketWalls.every(w=>uprightCorners(w.cascadeEdgeWall!.pocketGuides) &&
      new Set([...w.cascadeEdgeWall!.guides,...w.cascadeEdgeWall!.pocketGuides!]).size===8),
    `${walls.length} step walls and ${edgeWalls.length} edge walls use vertical corner Ls. Each of the ${pocketWalls.length} pocket walls has a second set of four Ls on its terrace face.`);
  const expectedWalls=[
    ...shared.map(({edge,inward,lower,higher},i)=>({
      id:`cascade-wall-${i+1}`,edge,receivers:[lower.id,higher.id],bottom:lower.midplane,top:higher.midplane,
      polygon:requiredWallOutline(wallFrame(edge,inward,dims.wallThickness),dims.wallThickness)
    })),
    ...edgeLayouts.map(({seat,frame,clip,fit},i)=>({
      id:`cascade-edge-wall-${i+1}`,edge:seat.edge,receivers:[seat.receiver,seat.datum,seat.lowerReceiver,seat.upperReceiver],bottom:seat.bottom,top:seat.top,
      polygon:clip(requiredWallOutline(frame,dims.wallThickness,fit))
    }))
  ];
  const wallFailures=architecture.walls.comparePanels(plates,expectedWalls);
  check("Wall edge coverage",wallFailures.length===0,wallFailures.length?`Wall mismatch: ${wallFailures.join(", ")}.`:
    `All ${shared.length} tier seams and ${panelSeats.length} perimeter and pocket panels match their plate-L edges, clipped ends and receiving elevations.`);
  const sizeFailures=letters.guideSizes.failures(slots,plates,roofCuts,cuts,copies,boundary.loops,dims);
  check("Guide sizes",sizeFailures.length===0,sizeFailures.length?`Guide size or orientation mismatch at slots ${sizeFailures.join(", ")}.`:
    `${slots.length-vSlots.length} Ls fit their settings and measured spans. Main ${dims.mainGuideSize} ft, tier ${dims.offsetGuideSize} ft, wall ${dims.wallGuideSize} ft. Wall Ls also fit their measured rise and thickness.`);
  check("Field envelope",plates.every(p=>p.polygon.every(q=>Math.abs(q[0]-center[0])<=field.width/2+1e-6&&Math.abs(q[1]-center[1])<=field.depth/2+1e-6)),"Floor plates, roof and step walls fit within the selected footprint.");
  const fullSeams = [steps[0],steps[counts[0]]].every(step => ground.polygon.some((p,i) =>
    length(p,step.polygon[0])<1e-6 && length(ground.polygon[(i+1)%ground.polygon.length],step.polygon[3])<1e-6));
  const matchesTierWidths = steps.every(step => Math.abs(length(step.polygon[0],step.polygon[3])-endWidth)<1e-6);
  const followsRail=(a:Pt,b:Pt,heading:number)=>Math.abs(((bearing(a,b)-heading)%360+540)%360-180)<1e-6;
  const aligned=followsRail(lowerBack,lowerOuter,headings.positive) && followsRail(upperBack,upperOuter,headings.negative);
  const slabIssues:string[]=[];
  if(!matchesTierWidths) slabIssues.push(`The connector back edge measures ${Number(endWidth.toFixed(7))} ft and the tiers measure ${Number(width.toFixed(7))} ft wide. Restore the back edge to one platform width.`);
  if(!aligned) slabIssues.push("The connector sides must follow their respective V arms. Move the rear L tips back onto those rails.");
  if(!fullSeams) slabIssues.push("Both first tiers must share a full landing edge with the connector.");
  if(area(ground.polygon)<=0 || endWidth<=0) slabIssues.push("The connector needs positive area and back-edge width.");
  check("Main slab",slabIssues.length===0,slabIssues.join(" ") ||
    `The back edge and each tier platform are ${endWidth.toFixed(2)} ft wide. Both runs share a full edge with the base.`);
  const floorArea=architecture.floorArea.measure(field,ground,steps,finishedSteps,extensions,footprint.excessShare,rotation);
  const {coverage,totalCoverage,rear,rearArea,addedArea,endArea,countedArea}=floorArea;
  const onField=(p:Pt)=>[0,1].some(axis=>Math.abs(p[axis]-floorCorners[0][axis])<1e-6 || Math.abs(p[axis]-floorCorners[2][axis])<1e-6);
  const traced=[...extensions,...terminalPlates];
  check("Extension guides",traced.every(plate=>{
    const loop=boundary.loops[plate.id];
    return loop.length===plate.polygon.length && loop.every((index,i)=>{
      const s=slots[index];
      return s.prefer==="L" && s.rx===0 && s.ry===0 && Math.abs(s.z-(plate.zTop-plate.thickness/2))<1e-7
        && length(outerCornerTip(s),plate.polygon[i])<1e-7;
    });
  }),`Ordered L tips draw ${extensions.length} base fills and both terminal plates through their perimeter contacts.`);
  checks.push(architecture.roof.checkPlacement(ground,steps,finishedSteps.slice(0,counts[0]),edge,center,source.length>0));
  check("Terminal plate edges",terminalPlates.every(p=>p.polygon.slice(1,-1).every(onField)),
    `The highest and lowest plates follow their side guides to the field perimeter, adding ${endArea.toFixed(1)} sq ft to the fitted runs.`);
  const sideLanding=extensions.find(p=>p.id==="cascade-workspace-extension");
  const outerEdges:[Pt,Pt][]=[[lowerBack,lowerOuter],[upperOuter,upperBack]];
  const exposedEdges=outerEdges.filter(([a,b])=>!sideLanding || area(rightOf(sideLanding.polygon,a,b))<1e-7);
  const rearLimit=exposedEdges.reduce((region,[a,b])=>rightOf(region,b,a),rightOf(floorCorners,upperBack,lowerBack));
  check("Workspace extension",addedArea>0 && area(perimeter)<=field.width*field.depth+1e-5
    && Math.abs(rearArea-area(rearLimit))<1e-6 && (!rear || exposedEdges.every(([a,b])=>area(rightOf(rear.polygon,a,b))<1e-7)),
    `The base corner follows the adjoining outer plate edges to their intersection or the field perimeter. `+
    (sideLanding?`The selected side landing adds ${area(sideLanding.polygon).toFixed(1)} sq ft. `:"The side landing rule selected no additional plate. ")+
    `The counted footprint covers ${countedArea.toFixed(1)} sq ft (${totalCoverage.toFixed(2)}% of the field), excluding the ${rearArea.toFixed(1)} sq ft rear join.`);
  checks.push(...floorArea.checks);
  const shortestTier=Math.min(...steps.map(p=>length(p.polygon[0],p.polygon[1])));
  const baseLength=Math.min(risingStart,descendingStart)*Math.cos(angle*radians/2);
  const gap=length(ground.polygon[3],ground.polygon[4]);
  const crossAxis=perpendicular(vec(bearing(lowerBack,lowerOuter)+angle/2));
  const cross=(p:Pt)=>p[0]*crossAxis[0]+p[1]*crossAxis[1];
  const lowerInside=Math.max(...steps.slice(0,counts[0]).flatMap(p=>p.polygon.map(cross)));
  const upperInside=Math.min(...steps.slice(counts[0]).flatMap(p=>p.polygon.map(cross)));
  check("Platform dimensions",shortestTier>=minimumTierLength-1e-7 && endWidth>=minimumWidth-1e-7 && baseLength>=minimum-1e-7
    && (field.cascadePlatformWidth===undefined || Math.abs(endWidth-field.cascadePlatformWidth)<1e-6),
    `Finished width ${endWidth.toFixed(2)} ft, shortest tier ${shortestTier.toFixed(2)} ft long. Base depth at least ${baseLength.toFixed(2)} ft.`);
  check("Run separation",architecture.separation.accepts(cross(ground.polygon[4])-cross(ground.polygon[3]),gap,minimumGap,upperInside-lowerInside),
    `The inner fork guides are ${gap.toFixed(2)} ft apart and the two tier runs diverge from there.`+(minimumGap>0?` The required minimum is ${minimumGap} ft.`:""));
  const actualTiers=steps.map(p=>(p.zTop-zBase)/offset);
  const expectedTiers=counts.flatMap((count,run)=>Array.from({length:count},(_,i)=>architecture.tiers.step(run,i)));
  check("Occupied plate tiers",actualTiers.length===expectedTiers.length && actualTiers.every((tier,i)=>Math.abs(tier-expectedTiers[i])<1e-7),
    `${counts[0]} rising (${up===undefined?"Auto":"manual"}) and ${counts[1]} descending (${down===undefined?"Auto":"manual"}) at ${offset} ft. ${reaches.some((r,i)=>r!==footprint.reaches[i])?"Edited":"Fitted"} run lengths are ${reaches.map(r=>r.toFixed(2)).join(" and ")} ft, with clearance for up to ${limit} tiers in total.`);
  check("Run alignment",steps.every((p,i)=>{
    const from=midpoint(p.polygon[0],p.polygon[3]), to=midpoint(p.polygon[1],p.polygon[2]), d=(assigned[i]>0?rise:fall).direction;
    return (to[0]-from[0])*d[0]+(to[1]-from[1])*d[1]>0 && Math.abs((to[0]-from[0])*d[1]-(to[1]-from[1])*d[0])<1e-6;
  }),"Each successive plate advances along its run heading.");
  check("Slab thickness",steps.every(p=>p.thickness===ground.thickness)&&roof.thickness===roofDepth,`Floor slabs are ${thickness} ft thick.`);
  check("Roof clearance",architecture.roofClearance.acceptsStack(steps,bottom,zRoof-roofDepth),"Lowest slab meets the field floor and the highest has at least 9 ft to the roof underside.");
  check("Wall seats",walls.every((w,i)=>Math.abs(w.zTop-shared[i].higher.midplane)<1e-6 &&
    Math.abs(w.zTop-w.thickness-shared[i].lower.midplane)<1e-6 &&
    Math.abs(length(w.polygon[0],w.polygon[3])-dims.wallThickness)<1e-6),
    `Interior step walls are ${dims.wallThickness} ft thick and meet both plate L midplanes.`);
  const missedRoofTips=edgeWalls.flatMap(w=>w.cascadeEdgeWall?.upperReceiver==="roof"
    ? w.cascadeEdgeWall.guides.slice(2).flatMap((index,i)=>{
      const [x,y]=wallTip(slots[index]), conflict=architecture.wallSeats.roofSeatConflict([x,y],roof.polygon,roofCuts);
      return conflict?[`${w.id} upper L ${i+3} (slot ${index}) cannot meet solid roof ${conflict}`]:[];
    }):[]);
  check("Edge wall seats",missedRoofTips.length===0 && edgeWalls.every((w,i)=>{
    const seat=panelSeats[i], {guides,pocketGuides=[]}=w.cascadeEdgeWall!;
    return Math.abs(w.zTop-seat.top)<1e-6 && Math.abs(w.zTop-w.thickness-seat.bottom)<1e-6 &&
      area(w.polygon)>0 && [guides,...(pocketGuides.length?[pocketGuides]:[])].every(group=>group.every((index,corner)=>
        Math.abs(wallTip(slots[index])[2]-(corner<2?seat.bottom:seat.top))<=GUIDE_CLEARANCE+1e-7));
  }), missedRoofTips.length?missedRoofTips.join(". "):`Upper L pairs seat ${panelSeats.filter(s=>s.upperReceiver==="roof").length} exterior walls in the carved roof. The terrace and pocket walls meet their adjoining floor plates.`);
  return {typology:CASCADED,rotation,cascadeFit:{coverage,shortestTier,gap,extensionArea:addedArea,terminalExtensionArea:endArea,totalCoverage},cascadeBaseAngle:angle,cascadeBaseEndWidth:endWidth,cascadeHeadings:headings,plates,slots,checks,links:[],voids:roofCuts,
    ...(cascadeGuideWarnings.length?{cascadeGuideWarnings}:{}),cascadeExtensionLoops:boundary.loops,undulatingCutGuideGroups:cuts,undulatingOffsetGuideGroups:copies,
    operations:["Read the two V arms and the eight base Ls.","Resolve each shared tier edge from its saved L tips. Seat both receiving plates and their step wall on that edge.","Trace the level fills and terminal plates through their receiving and perimeter L tips.","Draw the roof perimeter, then project the finished rising and descending L outlines and cut both runs through the roof slab.","Lift the upper Ls on exposed base and extension walls into the solid roof. Seat terrace walls at their floor plates and trace pocket faces from their four upright Ls."]};
}

