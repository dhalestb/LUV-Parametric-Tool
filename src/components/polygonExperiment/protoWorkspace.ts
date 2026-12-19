import type {IntersectionPlacement} from '../architecturalConnections';
import {arrangeOfficeLetters,buildOpenHallGuideLetters,type OfficeField,type OfficePlan} from '../officeWorkspaceRules';
import {WORKSPACE_DEFAULT_FIELDS,workspaceDualReports} from '../workspaceDualRulesets';
import {openHallRequestGeometry,OPEN_HALL_DEFAULT_FLOOR_MEZZ_GUIDE_SIZE} from '../workspace-rules/open-hall-workspace';
import {voidEdgeAutoRotation,voidEdgeRules} from '../workspace-rules/void-edge-workspace.rules';
import {buildVoidEdgeGuides,voidEdgeFittingRotations} from '../workspace-rules/void-edge-plate';
import {CASCADED,cascadeRunRule} from '../workspace-rules/cascaded-runs';
import {defaultCascadeBaseAngle} from '../workspace-rules/cascaded-angles';
import {undulatingDimensions} from '../workspace-rules/folded-undulating-dimensions';
import {columnGuideRule,columnGridRule} from '../workspace-rules/folded-undulating-guide-rules';
import {UNDULATING_DEFAULT_PLATE_OFFSET} from '../workspace-rules/folded-undulating-starter';
import type {OfficeId} from './model';

export type Arrangement={placements:IntersectionPlacement[];officePlan:OfficePlan};
export const hallDefaults=openHallRequestGeometry(undefined,OPEN_HALL_DEFAULT_FLOOR_MEZZ_GUIDE_SIZE);

// The site selects a local field and a seed. Use the same guide generators and
// plan dispatch as Proto-Form before applying any site heading or translation.
export function planWorkspaceField(id:OfficeId, dimensions=WORKSPACE_DEFAULT_FIELDS[id], seed=0):Arrangement {
 const field:OfficeField={...dimensions};
 let guides:IntersectionPlacement[]=[];
 if(id==='open-hall-workspace'){
  Object.assign(field,hallDefaults);
  guides=buildOpenHallGuideLetters(field);
 }else if(id==='void-edge-workspace'){
  return fitVoidEdgeHeading(field,seed,()=>true);
 }else{
  field.undulatingCutSeed=seed;
  field.undulatingDimensions=undulatingDimensions();
  if(id===CASCADED){
   field.cascadeBaseAngle=defaultCascadeBaseAngle;
   field.undulatingPlateOffset=cascadeRunRule.defaultSpacing;
  }else{
   field.undulatingColumnSize=columnGuideRule.defaultSize;
   field.undulatingColumnGridSpacing=columnGridRule.defaultSpacing;
   field.undulatingPlateOffset=UNDULATING_DEFAULT_PLATE_OFFSET;
   field.undulatingPreserveCirculation=false;
  }
 }
 return resolve(id,field,guides);
}

function resolve(id:OfficeId,field:OfficeField,guides:IntersectionPlacement[]):Arrangement {
 const {placements,officePlan}=arrangeOfficeLetters(guides,id,12,[0,0,0],field);
 if(!officePlan)throw Error('No Workspace plan for '+id);
 const reports=workspaceDualReports(officePlan);
 const failed=[...reports.letterArrangement.rules,...reports.architecturalGeneration.rules]
  .filter(r=>r.hard&&r.status==='fail');
 if(failed.length)throw Error(failed.map(r=>r.id+' '+r.title).join('. '));
 return {placements,officePlan};
}

// Proto-Form checks the bend anchor. A site must contain the full arms of
// the vertical construction U as well. Try legal turns in the same seed order.
export function fitVoidEdgeHeading(field:OfficeField,seed:number,accept:(poses:IntersectionPlacement[])=>boolean,first?:Arrangement){
 const {mainEnd,mainSide}=voidEdgeRules.guides;
 if(first&&accept(first.placements))return first;
 const rotations=voidEdgeFittingRotations(field,mainEnd.defaultSize,mainSide.defaultSize)
  .filter(angle=>angle!==first?.placements[0].voidEdgeRotation);
 while(rotations.length){
  const rotation=voidEdgeAutoRotation(rotations,seed)!;
  const trial=resolve('void-edge-workspace',field,buildVoidEdgeGuides(field,mainEnd.defaultSize,mainSide.defaultSize,rotation));
  if(accept(trial.placements))return trial;
  rotations.splice(rotations.indexOf(rotation),1);
 }
 throw Error('The complete Void-Edge stack does not fit this field.');
}
