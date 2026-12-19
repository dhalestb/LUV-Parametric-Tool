import {arrangeOfficeLetters as arrangeCascade120} from "../../../../../vendor/proto-form/src/components/workspace-rules/cascaded-terraced-plates";
import {arrangeOfficeLetters as arrangeUndulating120} from "../../../../../vendor/proto-form/src/components/workspace-rules/folded-undulating-work-surface";
import { cascadeBaseAngleError, cascadeMinimumGapError, cascadePlatformWidthError, cascadeTierError, defaultCascadeBaseAngle } from "../../../../../vendor/proto-form/src/components/workspace-rules/cascaded-angles";
import { identifySavedCascadeCorners } from "../../../../../vendor/proto-form/src/components/workspace-rules/cascaded-corner-guides";
import { voidEdgeDerivedEditError, voidEdgeReadOnlyReason } from '../../../../../vendor/proto-form/src/components/workspace-rules/saved-workspace-source';
import { recoverWorkspaceSettings } from "../../../../../vendor/proto-form/src/components/workspace-rules/saved-workspace-settings";
import {cascadeGuideSizing} from "../../../../../vendor/proto-form/src/components/workspace-rules/cascaded-guide-sizes";
import { CASCADED, cascadeRunRule, carvingRuleFor, usesTierGuides } from "../../../../../vendor/proto-form/src/components/workspace-rules/cascaded-runs";
import { NextRequest, NextResponse } from 'next/server';
import { readFile,writeFile,mkdtemp,rm } from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {requireStudyStorage,saveStudy,studyResponse} from '../../../../../vendor/proto-form/src/server/amphitheaterStorage';
import {workspaceStudyAccess,workspacePrivateHeaders,type WorkspaceAccess} from '../../../../../vendor/proto-form/src/server/workspaceStudyAccess';
import {workspaceStudyResponse,workspaceStudySummaries,saveWorkspaceStudy,WorkspaceStorageError,validWorkspaceId} from '../../../../../vendor/proto-form/src/server/workspaceStudyStorage';
import {verifyWorkspaceParent,WorkspaceRequestError,type WorkspaceRequest} from '../../../../../vendor/proto-form/src/server/workspaceStudyParent';
import { randomInt, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { AmphitheaterRequest,AmphitheaterResult } from '../../../../../vendor/proto-form/src/components/amphitheaterInteractiveTypes';
import { arrangeOfficeLetters, buildOpenHallGuideLetters } from '../../../../../vendor/proto-form/src/components/officeWorkspaceRules';
import {
  workspaceDualReports,
} from '../../../../../vendor/proto-form/src/components/workspaceDualRulesets';
import { WORKSPACE_FIELD_PRESETS, WORKSPACE_TYPOLOGIES, workspaceTypologyName } from '../../../../../vendor/proto-form/src/components/workspaceDualRulesets';
import { openHallColumnGridError, openHallFieldPresetError, openHallGuideEditError, openHallRequestGeometry, openHallSavedPlanGuides, openHallSettingsError } from '../../../../../vendor/proto-form/src/components/workspace-rules/open-hall-workspace';
import { flatPlateGuideEditError } from '../../../../../vendor/proto-form/src/components/workspace-rules/flat-deep-plan-plate';
import { flatPlateDimensions } from '../../../../../vendor/proto-form/src/components/workspace-rules/flat-deep-plan-plate.plan';
import { voidEdgeRules, voidEdgeColumnGuideSize, voidEdgeWallGuideSettings } from '../../../../../vendor/proto-form/src/components/workspace-rules/void-edge-workspace.rules';
import { undulatingDimensionError, undulatingDimensions } from '../../../../../vendor/proto-form/src/components/workspace-rules/folded-undulating-dimensions';
import { columnGuideRule, columnGridRule } from '../../../../../vendor/proto-form/src/components/workspace-rules/folded-undulating-guide-rules';
import { undulatingGuideEditError, undulatingMainGuideError, UNDULATING_DEFAULT_PLATE_OFFSET, undulatingColumnGridError, undulatingColumnSizeError, undulatingPlateOffsetError, undulatingTierCountError } from '../../../../../vendor/proto-form/src/components/workspace-rules/folded-undulating-starter';
export const maxDuration=300;
export const runtime='nodejs';
export const dynamic='force-dynamic';
const run=promisify(execFile);
const state=globalThis as typeof globalThis & {amphitheaterRunning?:boolean};
function legacyTierStudy(r:AmphitheaterRequest) {
 return usesTierGuides(r.workspaceTypology) && (r.letterArrangementRulesetVersion === '1.2.0' || r.rulesetVersion === '1.2.0/1.2.0');
}
function validate(r:AmphitheaterRequest, useRuleGuides:boolean){
 if(!['typology-baseline','source-preserving','workspace-ten-rule'].includes(r.generator))throw Error('Unknown generator.');
 const fieldSizes=r.generator==='workspace-ten-rule'&&r.workspaceTypology==='void-edge-workspace'?voidEdgeRules.field.sizes:WORKSPACE_FIELD_PRESETS;
 if(!r.field||!(['width','depth','height'] as const).every(axis=>fieldSizes.some(size=>size===r.field[axis])))throw Error(`Each field dimension must be ${fieldSizes.slice(0,-1).join(', ')} or ${fieldSizes.at(-1)} feet.`);
 if(!Number.isFinite(r.preferredFeet)||r.preferredFeet<=0)throw Error('Preferred letter size must be positive.');
 if(r.population!=='auto'&&(!Number.isSafeInteger(r.population)||r.population<(r.generator==='typology-baseline'?4:2)))throw Error('Population must be auto or an integer supplying at least two L boundaries, one U and one V.');
 if(useRuleGuides){
  if(r.generator!=='workspace-ten-rule'||!['open-hall-workspace','flat-deep-plan-plate',CASCADED,'folded-undulating-work-surface'].some(typology=>typology===r.workspaceTypology))throw Error('Rule-generated guides are available for Open Hall, Flat Deep Plan Plate, Cascaded Workspace, and Undulating Workspace.');
  if(!Array.isArray(r.source)||r.source.length||r.population!=='auto')throw Error('Rule-generated guides require an empty source and automatic population.');
 }else if(!Array.isArray(r.source)||!r.source.length)throw Error('Choose a source composition.');
 for(const p of r.source){if(!['L','U','V'].includes(p.letter)||!['x','y','z','rx','ry','rz','scale','scaleX','scaleY','scaleZ'].every(k=>Number.isFinite(p[k as keyof typeof p])))throw Error('Source placements require L/U/V and finite position, rotation and scale values.');if([p.scale,p.scaleX,p.scaleY,p.scaleZ].some(n=>n<=0))throw Error('Source scales must be positive.');}
 if(r.generator==='workspace-ten-rule'){
  const ids=new Set(WORKSPACE_TYPOLOGIES.map(([id])=>id));
  if(!r.workspaceTypology||!ids.has(r.workspaceTypology))throw Error('Choose one of the five workspace typologies.');
  if(r.workspaceTypology==='void-edge-workspace'&&r.voidEdgeJoinShell!==undefined&&typeof r.voidEdgeJoinShell!=='boolean')throw Error('Choose whether to join the Void-Edge cores and walls.');
  if(r.workspaceTypology==='void-edge-workspace'&&r.voidEdgeSourceHeight!==undefined&&!fieldSizes.some(size=>size===r.voidEdgeSourceHeight))throw Error('Invalid saved Void-Edge field height.');
  if(r.envelopeVersion!==undefined&&r.envelopeVersion!=='workspace-ten-rule')throw Error('Workspace generation uses the workspace-ten-rule envelope.');
  if(r.workspaceTypology==='open-hall-workspace'){
   const error=openHallSettingsError(r.openHall);
   if(error)throw Error(error);
   if(r.source.some(p=>p.letter!=='L'))throw Error('Open Hall requires L guide letters only.');
  }
  if(usesTierGuides(r.workspaceTypology) && (useRuleGuides || !legacyTierStudy(r))){
   if(r.undulatingPreserveCirculation!==undefined&&typeof r.undulatingPreserveCirculation!=='boolean'){
    throw Error('Choose whether to preserve main-plate circulation.');
   }
   if(r.undulatingCutSeed!==undefined&&(!Number.isSafeInteger(r.undulatingCutSeed)||r.undulatingCutSeed<0||r.undulatingCutSeed>0xffffffff)){
    throw Error('Use a whole-number cut seed from 0 to 4294967295.');
   }
   const cascaded=r.workspaceTypology===CASCADED;
   if(cascaded&&[r.cascadeJoinWalls,r.cascadeShowWalls].some(value=>value!==undefined&&typeof value!=='boolean')){
    throw Error('Choose whether to show or join the Cascaded walls.');
   }
   const offset=r.undulatingPlateOffset??(cascaded?cascadeRunRule.defaultSpacing:UNDULATING_DEFAULT_PLATE_OFFSET);
   const dimensions=undulatingDimensions(r.undulatingDimensions);
   const sizeError=cascaded?cascadeGuideSizing.settingsError(r.undulatingDimensions)
    :undulatingDimensionError(r.undulatingDimensions)??undulatingMainGuideError(r.field,dimensions.mainGuideSize);
   const error=sizeError
    ??(cascaded?cascadeBaseAngleError(r.cascadeBaseAngle)??cascadePlatformWidthError(r.cascadePlatformWidth,r.field)??cascadeMinimumGapError(r.cascadeMinimumGap):undulatingColumnSizeError(r.field,r.undulatingColumnSize))
    ??(cascaded?undefined:undulatingColumnGridError(r.undulatingColumnSize,r.undulatingColumnGridSpacing??columnGridRule.defaultSpacing,r.field))
    ??undulatingPlateOffsetError(r.field.height,offset,dimensions.floorThickness)
    ??(cascaded?cascadeTierError(r.field.height,offset,dimensions.floorThickness,r.undulatingPositiveTiers,r.undulatingNegativeTiers):undefined)
    ??undulatingTierCountError(r.field.height,offset,r.undulatingPositiveTiers,r.undulatingNegativeTiers,dimensions.floorThickness);
   if(error)throw Error(error);
  }
  return;
 }
 if(r.generator==='source-preserving'&&r.envelopeVersion==='vertical-walls'){
  for(const [i,p] of r.source.entries()){
   if(p.rotationOrder!==undefined&&!['XYZ','ZYX'].includes(p.rotationOrder))throw Error('Unsupported source rotation order.');
   if(p.voidKind!==undefined&&!['alcove','through'].includes(p.voidKind))throw Error('Letter '+(i+1)+' needs a through opening or recessed alcove.');
   if(p.voidKind==='alcove'&&p.alcoveDepth!==undefined&&(!Number.isFinite(p.alcoveDepth)||p.alcoveDepth<=0))throw Error('Enter a positive alcove depth in feet for letter '+(i+1)+'.');
  }
 }
 if(r.envelopeVersion==='room-within-volume'&&(r.generator!=='source-preserving'||!['L','U','V'].every(role=>r.source.some(p=>p.letter===role))))throw Error('The room pilot requires preserved L, U and V source letters.');
 if(r.envelopeVersion==='inserted-plate'){if(r.insertedPlate?.version!==undefined&&!['legacy','spanning-v2','suspended','two-u','merged-walls','edge-connected'].includes(r.insertedPlate.version))throw Error('Unknown plate mode.');const spanning=!!r.insertedPlate && r.insertedPlate.version!=='legacy';if(r.generator!=='source-preserving'||(r.insertedPlate?.version!=='edge-connected'&&r.insertedPlate?.version!=='merged-walls'&&(r.source.length<9||r.source.length>(spanning?18:9))))throw Error(spanning?'Inserted Plate requires 9–18 source letters.':'Legacy plate pilot requires nine source letters.');}
 if(r.envelopeVersion==='void-field'){
  if(r.voidField?.levelCount!==undefined&&![3,4].includes(r.voidField.levelCount))throw Error('Void Field supports three or four levels.');
  if(r.voidField?.levelCount===4&&r.source.length!==15)throw Error('Four-level Void Field requires 15 source letters. Use the explicit add-fourth-level operation to retain existing sources.');
  if(r.source.some(p=>p.levelIndex!==undefined&&(!Number.isSafeInteger(p.levelIndex)||p.levelIndex<0||p.levelIndex>=(r.voidField?.levelCount??3))))throw Error('A source level index is outside the requested occupied levels.');
  if(r.population!=='auto'&&(r.population<9||r.population>15))throw Error('Void Field requested population must be 9–15 or Automatic.');
  if(r.voidField?.facadeMode!==undefined&&!['vertical','face-normal'].includes(r.voidField.facadeMode))throw Error('Unknown facade sweep mode.');
  if(r.voidField?.atriumBoundary!==undefined&&!['open','enclosed'].includes(r.voidField.atriumBoundary))throw Error('Unknown atrium boundary mode.');
  if(r.generator!=='source-preserving'||r.source.length<9||r.source.length>15)throw Error('Void Field requires 9–15 source letters and source-preserving generation.');
  if(r.voidField?.taper!==undefined&&(!Number.isFinite(r.voidField.taper)||r.voidField.taper<0||r.voidField.taper>1))throw Error('Void taper must be between 0 and 1.');
 }
 if(r.generator==='typology-baseline'&&!['L','U','V'].every(role=>r.source.some(s=>s.letter===role)))throw Error('This comparison baseline requires L, U and V source functions.');
}
export async function GET(req:NextRequest){
 const access=await workspaceStudyAccess(req);if(access instanceof Response)return access;
 try{
  const id=req.nextUrl.searchParams.get('id');
  if(id === 'f89f5bb9-1e85-410d-ae5a-f0c412a26357') {
   const record = await readFile(path.join(process.cwd(), 'vendor/proto-form/data/published-studies/open-hall-v1.6.0.json'));
   return new Response(record, {headers: {'Content-Type': 'application/json', ...workspacePrivateHeaders}});
  }
  if(id!==null){if(!validWorkspaceId(id))return NextResponse.json({error:'Invalid study ID'},{status:400,headers:workspacePrivateHeaders});return await workspaceStudyResponse(access,id);}
  const fixture=JSON.parse(await readFile(path.join(process.cwd(),'vendor/proto-form/proof/input.json'),'utf8'));
  return NextResponse.json({fixture:fixture.source,studies:await workspaceStudySummaries(access),legacyAccess:access.legacy},{headers:workspacePrivateHeaders});
 }catch(e){return storageFailure(e);}
}
function storageFailure(error:unknown,id?:string){
 return NextResponse.json({error:error instanceof WorkspaceStorageError?error.message:'Workspace study storage is unavailable.',
  code:'WORKSPACE_STORAGE_ERROR',geometryRejected:false,previousStudyRetained:true,
  ...(id?{id,recovery:'Refresh your private saved studies or reopen this study ID before generating again.'}:{})},
  {status:503,headers:workspacePrivateHeaders});
}
export async function POST(req:NextRequest){
 const access=await workspaceStudyAccess(req);if(access instanceof Response)return access;
 const response=await generateStudy(req,access);
 response.headers.set('Cache-Control','private, no-store');
 return response;
}
async function generateStudy(req:NextRequest,access:WorkspaceAccess){
 let r:WorkspaceRequest;
 let useRuleGuides:boolean;
 let openHallStudyId:string|undefined;
 let voidEdgeStudyId:string|undefined;
 try{
  const text=await req.text();
  if(text.length>2_000_000)throw Error('Source request exceeds 2 MB.');
  const parsed=JSON.parse(text) as WorkspaceRequest & {guideSource?:unknown;openHallStudyId?:unknown;voidEdgeStudyId?:unknown};
  // Other preserved category controllers use their existing routes and storage.
  if(parsed?.generator!=='workspace-ten-rule'&&!access.legacy)
   return NextResponse.json({error:'This endpoint requires a Workspace request.'},{status:403});
  const {voidEdgeStudyId:reference,...body}=parsed;
  if(reference!==undefined){
   if(body.workspaceTypology!=='void-edge-workspace'||typeof reference!=='string'||!/^[a-f0-9-]{36}$/.test(reference))throw Error('Invalid Void-Edge reference study.');
   voidEdgeStudyId=reference;
  }
  r=body;
  useRuleGuides=false;
  if(parsed?.generator==='workspace-ten-rule'&&(parsed.workspaceTypology==='open-hall-workspace'||parsed.workspaceTypology==='flat-deep-plan-plate'||usesTierGuides(parsed.workspaceTypology))){
   const {guideSource,openHallStudyId:origin,...request}=parsed;
   if(origin!==undefined){
    if(parsed.workspaceTypology!=='open-hall-workspace'||typeof origin!=='string'||!/^[a-f0-9-]{36}$/.test(origin))throw Error('Invalid Open Hall reference study.');
    openHallStudyId=origin;
   }
   if(guideSource!==undefined&&guideSource!=='ruleset')throw Error('Unknown guide source.');
   r=request;
   useRuleGuides=guideSource==='ruleset';
  }
  if(!useRuleGuides && r.workspacePlan) r=recoverWorkspaceSettings(r).request;
  validate(r,useRuleGuides);
  if(r.generator==='workspace-ten-rule')r=await verifyWorkspaceParent(access,r);
 }catch(e){
  if(e instanceof WorkspaceStorageError)return storageFailure(e);
  return NextResponse.json({error:e instanceof Error?e.message:'Invalid request',geometryRejected:false},
   {status:e instanceof WorkspaceRequestError?e.status:400});
 }
 try{requireStudyStorage();}catch(e){return storageFailure(new WorkspaceStorageError((e as Error).message));}
 if(state.amphitheaterRunning)return NextResponse.json({error:'A comparison study is generating. Wait for it to finish.'},{status:409});
 state.amphitheaterRunning=true;const id=randomUUID();let out:string|undefined;
 try{
 if(r.generator==='workspace-ten-rule'){
  const fieldError=r.workspaceTypology==='open-hall-workspace'?openHallFieldPresetError(r.field):undefined;
  if(fieldError)return NextResponse.json({error:fieldError+' Previous study retained.',id,geometryRejected:true},{status:422});
  const openHallGeometry=r.workspaceTypology==='open-hall-workspace'?openHallRequestGeometry(r.openHall,r.preferredFeet):undefined;
  const wallGuide=r.workspaceTypology==='void-edge-workspace'?voidEdgeWallGuideSettings(r.voidEdgeWallGuide):undefined;
  const columnSize=r.workspaceTypology==='void-edge-workspace'?voidEdgeColumnGuideSize(r.voidEdgeColumnSize,r.source):undefined;
  const legacy=!useRuleGuides && legacyTierStudy(r);
  const undulating=!legacy && usesTierGuides(r.workspaceTypology);
  const dimensions=undulatingDimensions(undulating ? r.undulatingDimensions : undefined);
  const cascaded=undulating && r.workspaceTypology===CASCADED;
  const cascadeBaseAngle=cascaded?r.cascadeBaseAngle??defaultCascadeBaseAngle:undefined;
  const undulatingColumnSize=undulating&&!cascaded?r.undulatingColumnSize??columnGuideRule.defaultSize:undefined;
  const undulatingColumnGridSpacing=undulating&&!cascaded?r.undulatingColumnGridSpacing??columnGridRule.defaultSpacing:undefined;
  const savedRunSeed=cascaded?r.source.find(s=>s.cascadeRunGuide)?.cascadeRunGuide?.seed:undefined;
  if(savedRunSeed!==undefined && (!Number.isSafeInteger(savedRunSeed)||savedRunSeed<0||savedRunSeed>0xffffffff))
   throw Error("Cascaded V guides require a valid saved layout seed.");
  const undulatingCutSeed=undulating?r.undulatingCutSeed??(useRuleGuides?randomInt(0x100000000):savedRunSeed):undefined;
  const undulatingPlateOffset=undulating?r.undulatingPlateOffset??(r.workspaceTypology===CASCADED?cascadeRunRule.defaultSpacing:UNDULATING_DEFAULT_PLATE_OFFSET):undefined;
  const gridError=openHallGeometry?openHallColumnGridError(openHallGeometry):undefined;
  if(gridError)return NextResponse.json({error:gridError+' Previous study retained.',id,geometryRejected:true},{status:422});
  const workspaceField={
   ...r.field,
   preferredFeet:r.preferredFeet,
   ...(r.workspaceTypology==='void-edge-workspace'?{
    voidEdgeRotation:r.voidEdgeRotation,voidEdgeSourceHeight:r.voidEdgeSourceHeight,voidEdgeCore:r.voidEdgeCore,voidEdgeOuterWallThickness:r.voidEdgeOuterWallThickness,voidEdgeWallGuide:wallGuide,
    voidEdgeColumnSize:columnSize,
   }:{}),
   ...(r.workspaceTypology==='flat-deep-plan-plate'?{flatPlate:r.flatPlate}:{}),
   ...(undulating?{cascadeBaseAngle,cascadePlatformWidth:cascaded?r.cascadePlatformWidth:undefined,cascadeMinimumGap:cascaded?r.cascadeMinimumGap:undefined,undulatingDimensions:dimensions,undulatingColumnSize,undulatingColumnGridSpacing,undulatingCutSeed,undulatingPlateOffset,
    undulatingPreserveCirculation:r.undulatingPreserveCirculation,
    undulatingPositiveTiers:r.undulatingPositiveTiers,undulatingNegativeTiers:r.undulatingNegativeTiers}:{}),
   ...openHallGeometry,
  };
  const source=useRuleGuides&&openHallGeometry?buildOpenHallGuideLetters(workspaceField)
   : cascaded&&!useRuleGuides?identifySavedCascadeCorners(r.source,r.workspacePlan):r.source;
  const arrange=legacy ? (r.workspaceTypology===CASCADED ? arrangeCascade120 : arrangeUndulating120) : arrangeOfficeLetters;
  const arranged=arrange(source,r.workspaceTypology!,12,[0,0,0],workspaceField);
  if(!arranged.officePlan)return NextResponse.json({error:'The selected source could not be arranged for this workspace typology. Previous study retained.',id,geometryRejected:true},{status:422});
  if(r.workspaceTypology==='void-edge-workspace'){
   let error:string|undefined;
   if(voidEdgeStudyId){
    const original=await workspaceStudyResponse(access,voidEdgeStudyId);
    const saved=original.ok ? (await original.json() as AmphitheaterResult).request : undefined;
    if(saved?.workspaceTypology!=='void-edge-workspace')error='Reopen the original Void-Edge study to verify its read-only guides.';
    else error=voidEdgeDerivedEditError(source,saved.source) && voidEdgeDerivedEditError(source,arranged.placements);
   }else if(source.some(voidEdgeReadOnlyReason)){
    const mismatch=voidEdgeDerivedEditError(source,arranged.placements);
    if(mismatch)error=mismatch+' For a refit, reopen the saved study or submit only its editable plate and core U guides.';
   }
   if(error)return NextResponse.json({error:error+' Previous study retained.',id,geometryRejected:true},{status:422});
  }
  if(undulating && !cascaded && !useRuleGuides){
   const error=undulatingGuideEditError(source,arranged.placements,r.workspacePlan);
   if(error)return NextResponse.json({error:error+' Previous study retained.',id,geometryRejected:true},{status:422});
  }
  if(r.workspaceTypology==='flat-deep-plan-plate' && !useRuleGuides){
   const error=flatPlateGuideEditError(source,arranged.placements,r.workspacePlan);
   if(error)return NextResponse.json({error:error+' Previous study retained.',id,geometryRejected:true},{status:422});
  }
  if(openHallGeometry && !useRuleGuides){
   const plan=arranged.officePlan;
   if(source.length!==plan.slots.length)return NextResponse.json({error:`Open Hall requires ${plan.slots.length} L guides, one per slot. The source has ${source.length}. Previous study retained.`,id,geometryRejected:true},{status:422});
   let previous:AmphitheaterRequest['source']|undefined;
   if(openHallStudyId){
    const original=await workspaceStudyResponse(access,openHallStudyId);
    const saved=original.ok ? (await original.json() as AmphitheaterResult).request : undefined;
    if(saved?.workspaceTypology!=='open-hall-workspace')return NextResponse.json({error:'Reopen the original Open Hall study to compare the edited guides. Previous study retained.',id,geometryRejected:true},{status:422});
    previous=saved.source;
   }else if(r.workspacePlan){
    previous=openHallSavedPlanGuides(r.workspacePlan,workspaceField);
   }
   const error=openHallGuideEditError(source,arranged.placements,previous,plan,workspaceField);
   if(error)return NextResponse.json({error:error+' Adjust the guide or choose New Design to rebuild from the rules. Previous study retained.',id,geometryRejected:true},{status:422});
  }
  if(undulating){
   const failed=arranged.officePlan.checks.find(check=>check.status==='fail'
    &&(check.label==='Base plate retained area'||check.label==='Main plate circulation'||check.label==='Undulating cut-bay plates'));
   if(failed)return NextResponse.json({error:failed.detail+' Previous study retained.',id,geometryRejected:true},{status:422});
  }
  const dual=workspaceDualReports(arranged.officePlan,legacy);
  if(dual.letterArrangement.overall==='fail'){
   const failed=dual.letterArrangement.rules.filter(rule=>rule.status==='fail').map(rule=>`${rule.id} ${rule.title}: ${rule.evidence[0]??'failed'}`);
   return NextResponse.json({error:`Letter arrangement ruleset failed before architectural generation. ${failed.join(' | ')} Previous study retained.`,id,geometryRejected:true,letterArrangementReport:dual.letterArrangement},{status:422});
  }
  r={
   ...r,
   typologyName:workspaceTypologyName(r.workspaceTypology!),
   envelopeVersion:'workspace-ten-rule',
   letterArrangementRulesetId:dual.letterArrangement.rulesetId,
   letterArrangementRulesetVersion:dual.letterArrangement.rulesetVersion,
   architecturalGenerationRulesetId:dual.architecturalGeneration.rulesetId,
   architecturalGenerationRulesetVersion:dual.architecturalGeneration.rulesetVersion,
   rulesetId:`${dual.letterArrangement.rulesetId}+${dual.architecturalGeneration.rulesetId}`,
   rulesetVersion:`${dual.letterArrangement.rulesetVersion}/${dual.architecturalGeneration.rulesetVersion}`,
   workspacePlan:arranged.officePlan,
   letterArrangementReport:dual.letterArrangement,
   architecturalGenerationReport:dual.architecturalGeneration,
   source:arranged.placements,
   ...(undulating?{
    population:arranged.placements.length,
    cascadeBaseAngle,
    ...(cascaded?{cascadeJoinWalls:r.cascadeJoinWalls??true,cascadeShowWalls:r.cascadeShowWalls??true}:{}),
    cascadeHeadings:arranged.officePlan.cascadeHeadings,
    undulatingDimensions:dimensions,
    preferredFeet:dimensions.mainGuideSize,
    undulatingColumnSize,
    undulatingColumnGridSpacing,
    undulatingCutSeed,
    undulatingPlateOffset,
    sourceName:`${workspaceTypologyName(r.workspaceTypology!)} · ${undulatingPlateOffset} ft plate offset · ${arranged.placements.length} letters`
     +(undulatingCutSeed===undefined?'':` · cut seed ${undulatingCutSeed}`),
   }:{}),
   ...(r.workspaceTypology==='void-edge-workspace'?{
    population:arranged.placements.length,
    voidEdgeSourceHeight:r.field.height,
    voidEdgeWallGuide:wallGuide,
    voidEdgeColumnSize:columnSize,
    sourceName:(r.sourceName??'Void-Edge Workspace').replace(/\b\d+ letters\b/, `${arranged.placements.length} letters`),
    // Older studies used the separate-shell setting on regeneration. Preserve the stored request on reopen.
    voidEdgeJoinShell:r.voidEdgeJoinShell??(!useRuleGuides&&r.workspacePlan?false:voidEdgeRules.joinShellByDefault),
   }:{}),
   ...(openHallGeometry?{openHall:{...r.openHall,...openHallGeometry,perimeterWalls:r.openHall?.perimeterWalls??true,joinWalls:r.openHall?.joinWalls??(useRuleGuides||!r.workspacePlan)}}:{}),
   ...((useRuleGuides&&r.workspaceTypology==='open-hall-workspace')||r.workspaceTypology==='flat-deep-plan-plate'?{
    population:arranged.placements.length,
    sourceName:`${workspaceTypologyName(r.workspaceTypology!)} · ${arranged.placements.length} letters`,
    ...(r.workspaceTypology==='flat-deep-plan-plate'
     ? {flatPlate:{...r.flatPlate,...flatPlateDimensions(r.flatPlate),showWalls:r.flatPlate?.showWalls??true,joinWalls:r.flatPlate?.joinWalls??(useRuleGuides||!r.workspacePlan)}}
     : {}),
   }:{}),
  };
 }
 out=await mkdtemp(path.join(tmpdir(),'luv-amphitheater-'));const file=path.join(out,'request.json');await writeFile(file,JSON.stringify(r,null,2));
 await run(process.execPath,[path.join(process.cwd(),'vendor/proto-form/scripts/amphitheater-interactive-worker.cjs'),file,out],{cwd:process.cwd(),windowsHide:true,timeout:180_000,maxBuffer:4_000_000});
 const result:AmphitheaterResult=JSON.parse(await readFile(path.join(out,'result.json'),'utf8'));result.id=id;
 if(r.generator==='workspace-ten-rule'){
  if(!result.validation?.passed)throw Error('Exported geometry rejected this Workspace study.');
  await saveWorkspaceStudy(access,result);
  const saved=await workspaceStudyResponse(access,id);
  if(!saved.ok)throw new WorkspaceStorageError('Saved Workspace study could not be read back. Reopen study '+id);
  return new Response(saved.body,{status:201,headers:saved.headers});
 }
 await saveStudy(result);const saved=await studyResponse(id);if(!saved.ok)throw Error('Saved study could not be read back. Reopen study '+id);return new Response(saved.body,{status:201,headers:saved.headers});
 }catch(e){const detail=e instanceof Error?e.message:'Generation failed';console.error('Amphitheater study failed',id,detail);
  if(e instanceof WorkspaceStorageError)return storageFailure(e,id);
  if(usesTierGuides(r.workspaceTypology)
   &&(detail.includes('could not connect every grid column')||detail.includes('could not form all columns and slabs'))){
   return NextResponse.json({error:workspaceTypologyName(r.workspaceTypology!)+' could not join every column to the roof while keeping the main slab connected. Previous study retained.',id,geometryRejected:true},{status:422});
  }
  if(r.workspaceTypology===CASCADED && detail.startsWith('Cascaded '))return NextResponse.json({error:detail+' Previous study retained.',id,geometryRejected:true},{status:422});
  if(usesTierGuides(r.workspaceTypology)&&detail.includes('could not carve a continuous main slab')){
   return NextResponse.json({error:`${workspaceTypologyName(r.workspaceTypology!)} could not carve a continuous main slab retaining ${carvingRuleFor(r.workspaceTypology).retainedPercentRange}% of its original area. Previous study retained.`,id,geometryRejected:true},{status:422});
  }
  if(r.workspaceTypology==='void-edge-workspace'){
   const voidEdgeFailure=detail.match(/^(?:Error: )?((?:A U bend |The outer wall edge |Outer wall thickness |Could not connect both U edges |A rotated plate |Plate U guide |Core wall thickness |Wall and slab thickness |The core must fit )[^\r\n]*)/m)?.[1];
   const ruleFailure=detail.match(/^Error: (Final workspace geometry failed the architectural generation ruleset\.[^\r\n]*)/m)?.[1];
   const failure=voidEdgeFailure??ruleFailure;
   if(failure)return NextResponse.json({error:failure+' Previous study retained.',id,geometryRejected:true},{status:422});
  }
  if(r.generator==='workspace-ten-rule'&&(r.workspaceTypology==='open-hall-workspace'||r.workspaceTypology==='flat-deep-plan-plate')){
   const meshFailure=detail.match(/^Error: (Final workspace geometry failed the architectural generation ruleset\.[^\r\n]*)/m)?.[1];
   const inputFailure=r.workspaceTypology==='open-hall-workspace'
    ?detail.startsWith('Roof inset leaves no space between pillar edges')
    :detail.startsWith('Flat Deep Plan Plate ');
   const failure=meshFailure??(inputFailure?detail:undefined);
   if(failure)return NextResponse.json({error:failure+' Previous study retained.',id,geometryRejected:true},{status:422});
  }
  const missed=detail.match(/Perpendicular wall misses its receiver: ([LUV0-9, -]+)/);const reason=detail.includes('Letter arrangement')||detail.includes('workspace ruleset')||detail.includes('Final workspace geometry')?detail:missed?'Perpendicular sweeps miss a receiver for '+missed[1]+'. Edit the source placement to connect these walls.':detail.includes('face normal is parallel')?'A source face normal is parallel to its horizontal support. Choose the vertical facade mode or intentionally edit that source orientation.':detail.includes('Open atrium sightlines failed')?'This arrangement has insufficient clear floor-to-atrium or cross-level sightlines. Adjust the source relationships or opening mode; your source poses were not changed.':detail.includes('Void field envelope is disconnected')?'This source arrangement creates a disconnected part or enclosed cavity. Choose New Design, or adjust source positions and void connections.':detail.includes('coplanar overlap')?'The arrangement produced overlapping coplanar surfaces. Choose New Design, or adjust the edited letters and regenerate.':detail.includes('Source lacks')||detail.includes('source lacks')?'A letter has no exposed architectural surface. Move that letter or choose New Design.':detail.includes('Blob')||detail.includes('blob')?'Study storage failed. Check the connected private Blob store and Preview environment permissions.':/extends outside the selected field|puts a source outside the field|cannot fit inside the .+ ft field/i.test(detail)?detail:'Generation or solid validation failed. Try another arrangement or simplify overlapping letters. If this repeats, inspect the server log using study ID '+id;const unavailablePlate=r.envelopeVersion==='inserted-plate'&&r.insertedPlate?.version==='edge-connected'&&/No full curved receiver|Turn the (outside|U bend)|No inward receiving edge|No sealed wall receiver|No finished wall seam|No clear plate landing|Insufficient landing|Level plates cannot share|Incomplete U end section|extends outside the selected field/i.test(detail);const geometryRejected=unavailablePlate||/source lacks a visible contour|source component fully removed|protected plate opening|no substantial floor area|no compatible edge and frame|exported geometry rejected|envelope is disconnected|Open atrium sightlines failed|directional void obstructed|incomplete across the recessed bay|obstructs the full source-shaped approach|source void does not intersect|missing (back|roof) at final alcove probe|NotManifold|Letter arrangement|workspace ruleset|Final workspace geometry|extends outside the selected field|cannot fit inside the .+ ft field/i.test(detail);return NextResponse.json({error:reason+(reason.includes('Previous study')?'':' Your previous study is retained.'),id,geometryRejected},{status:r.generator==='workspace-ten-rule'&&!geometryRejected?500:422});}
 finally{state.amphitheaterRunning=false;if(out)await rm(out,{recursive:true,force:true}).catch(()=>{});}
}
