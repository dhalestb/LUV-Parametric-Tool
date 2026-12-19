import {isWorkspaceTypology,workspaceRulesetIds,type WorkspaceTypology} from '../workspaceDualRulesets';
import type {TerritoryState,Territory,Ring} from './territories';
import { polygonArea, polygonSelfIntersects } from '../siteDevelopment/geometry';
import type { SiteCoordinates, SiteDevelopmentProject } from '../siteDevelopment/types';
import {scaleSiteRing, type SiteAreaCalibration} from '../siteDevelopment/siteAreaCalibration';

export const STORAGE_KEY = 'luv-experiment-site-polygon-morphogenesis-v1';
export const TYPOLOGIES = ['linear-edge-gallery','inserted-plate','vertical-walls','room-within-volume','void-field','vertical-void-lobby','compressed-sequential-lobby','continuous-hall-lobby','topographic-ground-field-lobby','linear-gallery-lobby','flat-deep-plan-plate','open-hall-workspace','void-edge-workspace','cascaded-terraced-plates','folded-undulating-work-surface'] as const;
export type TierId='cascaded-terraced-plates'|'folded-undulating-work-surface';
export function isTier(id:string):id is TierId {return id==='cascaded-terraced-plates'||id==='folded-undulating-work-surface';}
export type Typology = typeof TYPOLOGIES[number];
export type LobbyTypology = Extract<Typology, `${string}-lobby`>;
export function isLobbyTypology(id:string):id is LobbyTypology {return id.endsWith('-lobby')&&TYPOLOGIES.some(type=>type===id);}
export type Five<T> = [T,T,T,T,T];
export const DESCRIPTORS = ['Open Volume','Visually Connected','Circulation Activated','Vertically Integrated','Centralized'] as const;
export type RuleProfile = { scale:'percentage'|'ordinal'; values:Five<number|null>; archivedScales?:Partial<Record<'percentage'|'ordinal',Five<number|null>>> };
export type Zone = { id:string; name:string; polygon:[number,number][]; holes:Ring[]; enabled:boolean; areaFeet2:number; inputParameters:Record<string,unknown> };
export type SiteInput = { areaCalibration?:SiteAreaCalibration; modelReference?:{id:string;scale:number}; unitConfirmation?:{sourceFingerprint:string;sourceRevision:string}; name:string; revision:string; fingerprint:string; coordinates:SiteCoordinates; zones:Zone[]; exclusions:{id:string;polygon:[number,number][]}[]; constraints:unknown; protectionMetadataComplete:boolean; corridors:{id:string;points:Ring;widthFeet:number}[]; reservedAreas:{id:string;polygon:Ring}[]; origin:'file'|'fixture' };
export type Assignment = { shares:Record<Typology,number>; variants:Record<Typology,string>; targets:Five<number|null> };
export type GenerationMethod = 'typology-area'|'hybrid-rule'|'descriptor';
export type LetterTargets = Partial<Record<Typology,number>>;
export const maxLetterTarget = 100;
export const automaticLetterTarget = (areaFeet2:number,typology?:Typology) =>
  typology==='continuous-hall-lobby'?14:Math.max(3, Math.round(areaFeet2 / 850));
export type OfficeId=Exclude<WorkspaceTypology,'flat-deep-plan-plate'>;
export type MethodDrafts = {distributeWorkspaceForms?:boolean;officeModes?:Partial<Record<OfficeId,import('./workspaceStudy').OfficeMode>>;flatDeepMode?:"native"|"adaptive"|"boundary"|"proportional";flatDeepCoverage?:number;flatDeepSetback?:number;extendLobbyTerritories?:boolean;letterTargets?:LetterTargets;fullZone?:Partial<Record<'hybrid-rule'|'descriptor',string>>;rules?:Record<Typology,number>; descriptors?:Partial<Record<import('./descriptorInfluence').Descriptor,number>>};
// Older records kept a single scope in the value. New keys include the full territory.
type RegionLetterTargets=Record<string,{scope?:string;target:number|null}>;
export type Experiment = { regionLetterTargets?:RegionLetterTargets; territoriesOnly?:boolean; lobbyLetterLayout?:'compact'|'distributed'; generation?:{method:GenerationMethod;zones:Record<string,MethodDrafts>}; version:2; territoryByZone:Record<string,TerritoryState>; descriptorAllocation:boolean; descriptorSpatialTargeting:boolean; legacyDescriptorDrafts?:unknown; site:SiteInput|null; selected:string[]; focus:string|null; unitsConfirmed:boolean; transform:'within'|'derived'; allocation:'territories'|'blended'; seedMethod:'letters'|'features'; assignments:Record<string,Assignment>; descriptorIds:Five<string|null>; profiles:Record<Typology,RuleProfile> };
export type Rule = { entry:string; statements:string[]; parameters:Record<string,unknown>; bindings:{category:'A'|'B';sourceFile:string;sha256:string}[] };
export type RegistryItem = { id:Typology; name:string; A:Rule; B:Rule; variants:string[]; evidence:{id:string;variant:string;sourceCount:number;request:Record<string,unknown>;validation:unknown;architecturalValidation:unknown}[] };
export type Registry = { snapshot:string; boardCommit:string; siteCommit:string; counts:{boardFiles:number;siteFiles:number;savedStudies:number}; items:RegistryItem[] };
const emptyFive = ():Five<null> => [null,null,null,null,null];
export function initialState():Experiment { return {version:2,territoryByZone:{},descriptorAllocation:false,descriptorSpatialTargeting:false,site:null,selected:[],focus:null,unitsConfirmed:false,transform:'within',allocation:'territories',seedMethod:'letters',assignments:{},descriptorIds:[...DESCRIPTORS],profiles:Object.fromEntries(TYPOLOGIES.map(id=>[id,{scale:'percentage',values:emptyFive()}])) as Experiment['profiles']}; }
export function officePlacement(draft:MethodDrafts|undefined,id:OfficeId){
  return draft?.officeModes?.[id]??((isTier(id)||id==='open-hall-workspace')?'boundary':'native');
}

// Before the seeded fitters, the tier default meant a mix of complete
// fields. Distinguish that default from an explicit contour-following fit.
export function siteOfficePlacement(draft:MethodDrafts|undefined,id:OfficeId){
 if(isTier(id)&&draft?.officeModes?.[id]===undefined)return 'packed';
 return officePlacement(draft,id);
}

// Independent count overrides travel with the experimental settings. Keep
// them separate from the Section 2 defaults and area-plan fit receipts.
export function workspaceRegionChoice(state:Experiment,zone:Zone,territory:Territory,seed:number){
 const site=state.site!;
 const draft=state.generation?.zones[JSON.stringify([site.fingerprint,zone.id])];
 const id=territory.typology;
 if(!isWorkspaceTypology(id))throw Error('Choose a Workspace region.');
 const mode=id==='flat-deep-plan-plate'?draft?.flatDeepMode??'native':siteOfficePlacement(draft,id);
 const scope=[site.fingerprint,site.revision,territory.id,seed,territory.contours];
 const key=JSON.stringify([zone.id,id,mode,...scope]);
 const legacyKey=JSON.stringify([zone.id,id,mode]);
 const legacy=state.regionLetterTargets?.[legacyKey];
 const matchesLegacy=legacy?.scope===JSON.stringify(scope);
 const saved=state.regionLetterTargets?.[key]??(matchesLegacy?legacy:undefined);
 const target=saved?.target;
 return {
  target,
  change(value:number|null|undefined){
   const regionLetterTargets={...state.regionLetterTargets};
   if(matchesLegacy)delete regionLetterTargets[legacyKey];
   if(value===undefined)delete regionLetterTargets[key];
   else regionLetterTargets[key]={target:value};
   return {regionLetterTargets};
  }
 };
}

export function newAssignment():Assignment { return {shares:{'linear-edge-gallery':100,'inserted-plate':0,'vertical-walls':0,'room-within-volume':0,'void-field':0,'vertical-void-lobby':0,'compressed-sequential-lobby':0,'continuous-hall-lobby':0,'topographic-ground-field-lobby':0,'linear-gallery-lobby':0,'open-hall-workspace':0,'cascaded-terraced-plates':0,'folded-undulating-work-surface':0,'void-edge-workspace':0,'flat-deep-plan-plate':0},variants:{'linear-edge-gallery':'print-contour','inserted-plate':'edge-connected','vertical-walls':'vertical-walls','room-within-volume':'perimeter-room/fullProfiles/suspendedLLV/edgePlatforms','void-field':'face-normal/neighbor-taper/adjacent','vertical-void-lobby':'vertical-stack','compressed-sequential-lobby':'sequential-shell','continuous-hall-lobby':'terminal-tower','topographic-ground-field-lobby':'spiral-ground-field','linear-gallery-lobby':'linear-gallery','open-hall-workspace':'native-v'+workspaceRulesetIds('open-hall-workspace').version,'cascaded-terraced-plates':'native-v'+workspaceRulesetIds('cascaded-terraced-plates').version,'folded-undulating-work-surface':'native-v'+workspaceRulesetIds('folded-undulating-work-surface').version,'void-edge-workspace':'native-v'+workspaceRulesetIds('void-edge-workspace').version,'flat-deep-plan-plate':'native-v'+workspaceRulesetIds('flat-deep-plan-plate').version},targets:emptyFive()}; }
export async function fingerprint(value:unknown) { const bytes=new TextEncoder().encode(JSON.stringify(value)); const digest=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join(''); }
export function validRing(ring:unknown):ring is [number,number][] { return Array.isArray(ring)&&ring.length>=3&&ring.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))&&!polygonSelfIntersects(ring)&&polygonArea(ring)>0; }
export async function importSite(raw:string,origin:SiteInput['origin']):Promise<SiteInput> {
 const json=JSON.parse(raw);
 if(json.version!==1)throw Error('Only version 1 Site Development projects are supported.');
 // Require explicit coordinate metadata before the legacy parser can add defaults.
 if(!json.coordinates||!['feet','inches','meters','millimeters'].includes(json.coordinates.unit)||!['confirmed','unresolved'].includes(json.coordinates.unitAssumption)||!Number.isFinite(json.coordinates.feetPerModel)||json.coordinates.feetPerModel<=0||!Array.isArray(json.coordinates.origin)||json.coordinates.origin.length!==3||!json.coordinates.origin.every(Number.isFinite)||!Number.isFinite(json.coordinates.elevationDatum)||!Number.isFinite(json.coordinates.northDeg))throw Error('Site JSON must include declared units, positive feetPerModel, origin, datum, north and unit confirmation state.');
 if(!Array.isArray(json.zones)||!json.zones.every((z:Zone)=>typeof z.id==='string'&&validRing(z.polygon))||!Array.isArray(json.exclusions)||!json.exclusions.every((z:Zone)=>validRing(z.polygon)))throw Error('Every zone and exclusion must have a finite, simple, nonzero-area polygon.');
 if(new Set(json.zones.map((z:Zone)=>z.id)).size!==json.zones.length)throw Error('Duplicate polygon IDs cannot be assigned independently.');
 if(json.zones.some((z:{holes?:unknown[]})=>z.holes!==undefined&&(!Array.isArray(z.holes)||!z.holes.every(validRing))))throw Error('Invalid zone holes.');
 if(json.corridors!==undefined&&(!Array.isArray(json.corridors)||!json.corridors.every((c:{points:Ring;widthFeet:number})=>Array.isArray(c.points)&&c.points.length>=2&&c.points.every(p=>p.length===2&&p.every(Number.isFinite))&&Number.isFinite(c.widthFeet)&&c.widthFeet>0)))throw Error('Invalid corridor geometry or width.');
 if(json.reservedAreas!==undefined&&(!Array.isArray(json.reservedAreas)||!json.reservedAreas.every((r:{polygon:Ring})=>validRing(r.polygon))))throw Error('Invalid protected-area geometry.');
 // Read the established Site schema directly; never import the legacy storage writer.
 const project=json as SiteDevelopmentProject;
 return {areaCalibration:project.import?.areaCalibration,...(project.import?.filename||project.import?.sampleId?{modelReference:{
   id:project.import.sampleId??project.import.filename!.replace(/\.glb$/i,''),
   scale:project.import.modelFeetPerUnit??project.coordinates.feetPerModel}}:{}),protectionMetadataComplete:true,corridors:structuredClone(json.corridors??[]),reservedAreas:structuredClone(json.reservedAreas??[]),name:project.name,revision:`site-diagram:${encodeURIComponent(project.name)}:v${project.version}:${project.savedAt||'unsaved'}`,fingerprint:await fingerprint(json),coordinates:structuredClone(project.coordinates),origin,zones:project.zones.map(zone=>{const {polygon,...parameters}=zone;return {id:zone.id,name:zone.name,polygon:structuredClone(polygon),holes:structuredClone((zone as typeof zone & {holes?:Ring[]}).holes??[]),enabled:zone.enabled!==false,areaFeet2:polygonArea(polygon),inputParameters:parameters};}),exclusions:project.exclusions.map(z=>({id:z.id,polygon:structuredClone(z.polygon)})),constraints:structuredClone(project.constraints)};
}
export function withImportedSite(state:Experiment,site:SiteInput):Experiment {
  const previous=state.site;
  if(site.coordinates.unitAssumption==='unresolved'&&previous?.unitConfirmation?.sourceFingerprint===site.fingerprint&&previous.unitConfirmation.sourceRevision===site.revision)return state;
  const sameSnapshot=previous?.fingerprint===site.fingerprint&&previous.revision===site.revision;
  const generation=state.generation?{...state.generation,zones:{...state.generation.zones}}:undefined;
  const assignments:Experiment['assignments']={};
  const territoryByZone:Experiment['territoryByZone']=sameSnapshot?state.territoryByZone:{};
  const sameFrame=previous&&JSON.stringify({...previous.coordinates,unitAssumption:'confirmed'})===JSON.stringify({...site.coordinates,unitAssumption:'confirmed'});
  const calibration=site.areaCalibration;
  const calibratedFrame=previous&&sameFrame&&previous.name===site.name&&previous.origin===site.origin&&calibration&&
    previous.modelReference?.id===site.modelReference?.id&&
    Math.abs((previous.modelReference?.scale??0)-calibration.previousModelFeetPerUnit)<1e-9&&
    Math.abs((site.modelReference?.scale??0)-calibration.modelFeetPerUnit)<1e-9;
  const sameScaledRing=(a:Ring,b:Ring,factor:number)=>a.length===b.length&&a.every((p,i)=>p.every((v,j)=>Math.abs(v*factor-b[i][j])<1e-7));
  for(const zone of site.zones){
    const old=previous?.zones.find(z=>z.id===zone.id);
    const sameBoundary=previous?.name===site.name&&previous.origin===site.origin&&old&&
      JSON.stringify([old.polygon,old.holes])===JSON.stringify([zone.polygon,zone.holes]);
    const calibratedBoundary=calibratedFrame&&old&&sameScaledRing(old.polygon,zone.polygon,calibration.linearFactor)&&
      old.holes.length===zone.holes.length&&old.holes.every((h,i)=>sameScaledRing(h,zone.holes[i],calibration.linearFactor));
    const keepSettings=sameBoundary||calibratedBoundary;
    assignments[zone.id]=keepSettings&&state.assignments[zone.id]||newAssignment();
    if(!sameSnapshot&&keepSettings&&sameFrame&&state.territoryByZone[zone.id]){
      const controls=state.territoryByZone[zone.id].controls;
      territoryByZone[zone.id]={controls:calibratedBoundary?{...controls,reserved:controls.reserved.map(r=>({...r,polygon:scaleSiteRing(r.polygon,calibration!.linearFactor)}))}:controls,results:{}};
    }
    if(!sameSnapshot&&keepSettings&&generation){
      const prior=generation.zones[JSON.stringify([previous!.fingerprint,zone.id])];
      if(prior)generation.zones[JSON.stringify([site.fingerprint,zone.id])]= {distributeWorkspaceForms:prior.distributeWorkspaceForms,officeModes:prior.officeModes,flatDeepMode:prior.flatDeepMode,flatDeepCoverage:prior.flatDeepCoverage,flatDeepSetback:prior.flatDeepSetback,rules:prior.rules,descriptors:prior.descriptors,letterTargets:prior.letterTargets,extendLobbyTerritories:prior.extendLobbyTerritories};
    }
  }
  const enabled=site.zones.filter(z=>z.enabled).map(z=>z.id);
  return {...state,site,generation,assignments,unitsConfirmed:site.coordinates.unitAssumption==='confirmed',
    selected:sameSnapshot?state.selected:enabled,focus:state.focus&&enabled.includes(state.focus)?state.focus:enabled[0]??null,
    territoryByZone};
}

/** Board X/Y plan, Z up -> Site X/Z plan, Y up. Both domains already use feet. */
export function boardToSite(p:[number,number,number],origin:[number,number,number]):[number,number,number] {return [origin[0]+p[0],origin[1]+p[2],origin[2]+p[1]];}
export function siteToBoard(p:[number,number,number],origin:[number,number,number]):[number,number,number] {return [p[0]-origin[0],p[2]-origin[2],p[1]-origin[1]];}
export function provenance(state:Experiment,registry:Registry) {return {version:1,status:'phase-b-derived-territories',source:state.site?{revision:state.site.revision,fingerprint:state.site.fingerprint,coordinates:state.site.coordinates}:null,sourceCommits:{site:registry.siteCommit,board:registry.boardCommit},snapshot:registry.snapshot,ruleBindings:registry.items.map(t=>({typology:t.id,A:t.A.bindings,B:t.B.bindings})),selectedPolygons:state.selected,assignments:state.assignments,transformation:state.transform,allocation:state.allocation,seedMethod:state.seedMethod,descriptorProfiles:state.profiles,descriptorIds:state.descriptorIds,descriptorAllocationEnabled:false,territoryResults:state.territoryByZone,descriptorSpatialTargetingEnabled:false,components:[],validationFindings:['2D territories only; authentic architectural generators remain gated.'],componentContract:['polygonId','polygonRevision','polygonFingerprint','typologyId','generatorSourceHash','savedVariant','orientationParameters','generationParameters','sourceLetterIdsOrFeatureIds','geometryId','validationFindings']};}
export function loadState(raw:string):Experiment {
 const parsed=JSON.parse(raw),state=parsed.settings??parsed;
 if(![1,2].includes(state.version)||!Array.isArray(state.selected)||!state.profiles||!state.assignments)throw Error('Unsupported experimental settings.');
 if(state.version===1){const migrated=initialState();return loadState(JSON.stringify({...migrated,...state,version:2,descriptorIds:[...DESCRIPTORS],profiles:migrated.profiles,legacyDescriptorDrafts:{descriptorIds:state.descriptorIds,profiles:state.profiles},descriptorAllocation:false,descriptorSpatialTargeting:false,territoryByZone:{},site:state.site?{...state.site,protectionMetadataComplete:false,corridors:[],reservedAreas:[],zones:state.site.zones.map((z:Zone)=>({...z,holes:z.holes??[]}))}:null}));}
 if(!state.territoryByZone)throw Error('Missing territory state.');
 if(state.site&&!state.site.zones.some((z:Zone)=>z.id===state.focus))state.focus=state.site.zones.find((z:Zone)=>z.enabled)?.id??null;
 // Earlier studies coupled distributed placement to an open territory. Split the
 // saved choice once so later layout edits cannot change a cluster's extension rule.
 if(typeof state.distributedLobbyLetters==='boolean'){
   if(state.distributedLobbyLetters){
     state.lobbyLetterLayout??='distributed';
     const generation=state.generation??={method:'typology-area',zones:{}};
     for(const zone of state.site?.zones??[])generation.zones[JSON.stringify([state.site.fingerprint,zone.id])]??={};
     for(const draft of Object.values(generation.zones) as MethodDrafts[])draft.extendLobbyTerritories??=false;
   }
   delete state.distributedLobbyLetters;
 }
 for(const lobby of TYPOLOGIES.filter(id=>isLobbyTypology(id)||isWorkspaceTypology(id))){
   state.profiles[lobby]??={scale:'percentage',values:emptyFive()};
   for(const assignment of Object.values(state.assignments) as Assignment[]){
     assignment.shares[lobby]??=0;
     assignment.variants[lobby]??=newAssignment().variants[lobby];
   }
   for(const stored of Object.values(state.territoryByZone) as TerritoryState[]){
     stored.controls.enabled[lobby]??=true;
     stored.controls.locked[lobby]??=false;
     stored.controls.minimumDiameter[lobby]??=20;
   }
 }
 for(const id of TYPOLOGIES){const p=state.profiles[id];if(!p||!['percentage','ordinal'].includes(p.scale)||!Array.isArray(p.values)||p.values.length!==5||p.values.some((v:number|null)=>v!==null&&(!Number.isFinite(v)||v<(p.scale==='ordinal'?1:0)||v>(p.scale==='ordinal'?15:100)||(p.scale==='ordinal'&&!Number.isInteger(v)))))throw Error('Invalid descriptor profile.');}
 return {...state,descriptorIds:[...DESCRIPTORS],descriptorAllocation:false,descriptorSpatialTargeting:false} as Experiment;
}
