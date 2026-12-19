import {study135,plateStudyHash} from './insertedSitePlate';
import {officePlacement,siteOfficePlacement,workspaceRegionChoice} from './model';
import {WORKSPACE_DEFAULT_FIELDS} from '../workspaceDualRulesets';
import {galleryWallJoints} from './galleryWallJoints';
import {formOffice,isOffice,type OfficeId} from './workspaceStudy';
import type {CrossSection,Manifold,ManifoldToplevel} from 'manifold-3d';
import {maxLetterTarget,fingerprint,isLobbyTypology,newAssignment,type Experiment,type MethodDrafts,type LetterTargets,type Registry,type SiteInput,type Zone} from './model';
import {allocationAreaTolerance,compositionControls,defaults,hallControls,currentTerritoryResult,generateTerritories,geometryKernel,needsWorkspaceRefit,workspaceRefits,type Point,type Ring} from './territories';
import {siteHeightBands} from './compositionHeights';
import type {HeightRecord} from './SiteRulePanel';
import type {OrientationResult} from './orientationStore';
import {hashes,studyFor} from './allocatedDesign';
import {flatDeepId,formFlatDeep} from './flatDeepFormation';
import {FlatDeepMeshRounding,formBoundary} from './flatDeepBoundaryArchitecture';
import {UndulatingGridFitError} from './undulatingBoundary';
import {SteppedAssemblyError} from './tieredBoundary';
import {packNativeFields} from './flatDeepPacking';
import {formLobby} from './lobbyFormation';
import {formStraightGallery} from './straightGalleryLobby';
import {formTerritory,projectMesh,siteMesh,type FormationPart,type PlanLayer} from './continuousFormation';

const recipe='Continuous polygon composition';
type Plan=ReturnType<typeof generateTerritories>;

// Manual density cannot reduce the full-coverage allocation.
function requiresFullCoverage(plan:Plan,zone:Zone,draft?:MethodDrafts){
  if(plan.territories.length<2||Number(zone.inputParameters.setbackFeet??0)>0)return false;
  return plan.territories.every(({typology:id})=>{
    if(id===flatDeepId)return (draft?.flatDeepMode==='proportional'||draft?.flatDeepMode==='boundary')&&
      (draft.flatDeepCoverage??100)===100&&!draft.flatDeepSetback&&!Number(zone.inputParameters.minEdgeClearanceFeet??0);
    return isOffice(id)&&(id==='void-edge-workspace'||siteOfficePlacement(draft,id)==='boundary');
  });
}

async function composeZone(api:ManifoldToplevel,site:SiteInput,zone:Zone,plan:Plan,registry:Registry,clustering:number,letterTargets:LetterTargets,
  rules:HeightRecord|null,runId:string,progress:(s:string)=>void,distributed:boolean,extendLobbyTerritories:boolean,singleWorkspace=false,draft?:MethodDrafts,minimum=20,plateColumnLimit=5,
  retry?:{origin?:Point;gridFrame?:number},lobbyPlacement:'site-fit'|'saved-layout'='site-fit'){
  const owned:{delete():void}[]=[];
  function own<T extends {delete():void}>(s:T):T{owned.push(s);return s;}
  const xs=zone.polygon.map(p=>p[0]),zs=zone.polygon.map(p=>p[1]);
  const origin:Point=retry?.origin??[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...zs)+Math.max(...zs))/2];
  const relative=(rings:Ring[])=>rings.map(r=>r.map(([x,z]):Point=>[x-origin[0],z-origin[1]]));
  const letters:OrientationResult['components']=[],components:FormationPart[]=[],planLayers:PlanLayer[]=[];
  const formed:Manifold[]=[],members=[];
  const fittedGalleries:Manifold[]=[];
  let singleField:ReturnType<typeof formFlatDeep>['nativeField']['poses'][number]|undefined;
  let sourceArea=0,openArea=singleWorkspace?plan.allocatableArea-plan.territories[0].area:0;
  const hasWorkspace=plan.territories.some(t=>t.typology===flatDeepId||isOffice(t.typology));
  const otherOffice=plan.territories.some(t=>isOffice(t.typology));
  const adaptive=hasWorkspace&&draft?.flatDeepMode==='adaptive';
  const boundaryMode=hasWorkspace&&(draft?.flatDeepMode==='boundary'||draft?.flatDeepMode==='proportional');
  const hasLobbies=plan.territories.some(t=>isLobbyTypology(t.typology));
  const openLobbies=hasLobbies&&!extendLobbyTerritories;
  const fitGallery=lobbyPlacement==='site-fit'&&plan.territories.some(t=>t.typology==='linear-gallery-lobby');
  const openGround=fitGallery||openLobbies||hasWorkspace;
  const name=otherOffice?'Workspace composition':boundaryMode?'boundary-adaptive Flat-Deep composition':singleWorkspace?'Flat-Deep Plan Plate':hasWorkspace?(adaptive?'adaptive workspace composition':'native workspace composition'):fitGallery?'site-fitted Lobby composition':openLobbies?(distributed?'distributed lobby letters':'compact lobby letters'):'continuous composition';
  try{
    const permitted=own(new api.CrossSection(relative(plan.permitted),'NonZero'));
    const envelope=siteHeightBands(api,site,zone,rules,permitted,origin,own);
    const coverAll=requiresFullCoverage(plan,zone,draft)&&envelope.bands.every(b=>b.cap>=20);
    const datum=envelope.base;
    for(const t of plan.territories){
      const rule=registry.items.find(r=>r.id===t.typology)!;
      progress('Forming '+rule.name+' in '+zone.name+'…');
      await new Promise(resolve=>setTimeout(resolve,0));
      if(t.screen==='infeasible')throw Error(rule.name+' cannot meet its minimum planning diameter with this layout. Adjust its share or clustering.');
      const region=own(new api.CrossSection(relative(t.contours),'NonZero'));
      const bands=envelope.bands.filter(b=>own(region.intersect(b.section)).area()>1e-7);
      const cap=bands.length?Math.max(...bands.map(b=>b.cap)):envelope.zoneCap;
      const label:Point=[t.label[0]-origin[0],t.label[1]-origin[1]];
      const target=letterTargets[t.typology], spread=draft?.distributeWorkspaceForms??(t.typology==='void-edge-workspace');
      const fittedDensity=(isOffice(t.typology)||t.typology===flatDeepId);
      if(target!==undefined&&(!Number.isSafeInteger(target)||target<1||(!fittedDensity&&target>maxLetterTarget)))
        throw Error(rule.name+' needs a positive integer letter target.'+(fittedDensity?'':' Maximum '+maxLetterTarget+'.'));
      if(fitGallery&&rule.id==='linear-gallery-lobby'&&target===1)throw Error('Linear Gallery Lobby needs at least one L/U pair.');
      const lobbyResult=fitGallery&&rule.id==='linear-gallery-lobby'
        ? await formStraightGallery(api,region,origin,datum,cap,bands,target,distributed)
        : isLobbyTypology(rule.id) ? await formLobby(rule.id,api,region,origin,datum,label,clustering,cap,bands,rule,letterTargets[t.typology],distributed,extendLobbyTerritories)
        : undefined;
      const siteSetback=Number(zone.inputParameters.setbackFeet??0);
      const options={letterTarget:target,spread,coverage:draft?.flatDeepCoverage??100,setback:Math.max(draft?.flatDeepSetback??0,siteSetback),separation:Number(zone.inputParameters.minEdgeClearanceFeet??0),minimum};
      const boundary=t.typology===flatDeepId&&boundaryMode?formBoundary(api,region,origin,datum,bands,envelope.zoneCap,options,draft?.flatDeepMode==='proportional'):undefined;
      const workspace=t.typology===flatDeepId&&!boundaryMode?formFlatDeep(api,region,origin,datum,label,bands,envelope.zoneCap,adaptive?options:undefined,{target,spread,setback:siteSetback}):undefined;
      const fullHall=singleWorkspace&&t.typology==='open-hall-workspace'&&siteOfficePlacement(draft,t.typology)==='boundary';
      const office=isOffice(t.typology)?formOffice(api,t.typology,siteOfficePlacement(draft,t.typology),region,origin,datum,bands,envelope.zoneCap,siteSetback,target,spread,permitted.toPolygons(),plan.seed,
        {fullHall,gridFrame:retry?.gridFrame,tryMultiple:singleWorkspace}):undefined;
      if(office)openArea+=office.missing;
      const result=office??boundary??workspace??lobbyResult??formTerritory(api,region,origin,datum,rule,(rule.id==='linear-edge-gallery'||rule.id==='void-field')?{letters:[]}:rule.id==='inserted-plate'?await study135():await studyFor(rule.id),label,clustering,cap,bands,letterTargets[t.typology],plan.seed,plateColumnLimit);
      const solids=fitGallery&&rule.id==='linear-gallery-lobby'?fittedGalleries:formed;
      solids.push(own(result.solid));
      const fullSingle=singleWorkspace&&(fullHall||t.typology==='folded-undulating-work-surface'&&siteOfficePlacement(draft,t.typology)==='boundary')&&
        !siteSetback&&bands.every(b=>b.cap>=20);
      if((coverAll||fullSingle)&&(result.missing>=.01||Math.abs(result.footprintArea-t.area)>=.01)){
        throw Error(rule.name+' leaves '+result.missing.toFixed(3)+' ft² of its territory uncovered.');
      }
      if(workspace){openArea+=workspace.missing;if(singleWorkspace&&workspace.nativeField.fieldCount===1)singleField=workspace.nativeField.poses[0];}
      if(boundary)openArea+=boundary.missing;
      if(lobbyResult&&(openLobbies||'lobbySiteFit' in lobbyResult))openArea+=lobbyResult.missing;
      if(result.height>cap+1e-5)throw Error(rule.name+' exceeds the site height limit.');
      sourceArea+=result.sourceArea;letters.push(...result.letters);components.push(...result.parts);planLayers.push(...result.layers);
      members.push({typology:t.typology,name:rule.name,territory:t.id,allocatedPercent:t.requestedPercent,
        letterCounts:office?.letterCounts??boundary?.letterCounts??workspace?.letterCounts,
        achievedPercent:100*result.footprintArea/plan.allocatableArea,territoryAreaFeet2:t.area,footprintAreaFeet2:result.footprintArea,
        missingFeet2:result.missing,outsideFeet2:result.outside,...('voidField' in result&&result.voidField?{voidField:result.voidField}:office?{office:office.office}:boundary?{boundary:boundary.boundary}:workspace?{nativeField:workspace.nativeField}:lobbyResult?{[lobbyResult.collection]:lobbyResult.placements,footprintCutFeet:lobbyResult.footprintCutFeet,...('lobbySiteFit' in lobbyResult?{lobbySiteFit:lobbyResult.lobbySiteFit}:{})}:rule.id==='linear-edge-gallery'?{galleryAdapter:'site-print-contour/v2',horizontalRecessFeet:[0,.5,1,2],sourceCheckpoint:'a6493b62cb784e7ccacc327dbe8dc90a604f1e48'}:{sourceStudyHash:t.typology==='inserted-plate'?plateStudyHash:t.typology===flatDeepId||isOffice(t.typology)?undefined:hashes[t.typology]}),sourceCount:result.letters.length,letterTarget:result.letterTarget,
        sourceEntry:rule.id==='linear-edge-gallery'?'galleryCourses → native glyph exterior faces':rule.id==='void-field'?'Study 41 → seeded site letter poses':boundary?'arrangeBoundaryLetters':rule.A.entry,formationDimensions:boundary?{entry:'buildBoundaryFromLetters',version:boundary.boundary.version}:rule.B.parameters,heightFeet:result.height,heightCapFeet:Number.isFinite(cap)?cap:null});
    }
    const gallery=plan.territories.find(t=>t.typology==='linear-edge-gallery');
    if(gallery&&plan.territories.length>1){
      const contours=relative(gallery.contours);
      const region=own(new api.CrossSection(contours,'NonZero'));
      const legal=envelope.bands.length?own(api.Manifold.union(envelope.bands.map(b=>own(own(region.intersect(b.section)).extrude(b.cap))))):own(region.extrude(Math.max(...members.map(m=>m.heightFeet))));
      let index=0;
      galleryWallJoints(api,contours,components,origin,datum,(body,sources)=>{
        const joint=own(body.intersect(legal));
        if(joint.volume()<.001)return;
        const id='linear-edge-gallery/shared-wall-'+(++index);
        formed.push(joint);components.push({id,sources,mesh:siteMesh(joint,origin,datum)});
        planLayers.push({name:id,typology:'linear-edge-gallery',top:joint.boundingBox().max[2],
          contours:own(joint.project()).toPolygons().map(r=>r.map(([x,y])=>[x+origin[0],y+origin[1]]))});
      });
    }
    // The common lower course joins matching floor edges across typology seams.
    // Each member already passed its own footprint check before the joint union.
    if(!openGround)formed.push(own(permitted.extrude(.25)));
    // Join the finished gallery to the rest of the site in one operation.
    // Successive cuts at coplanar terrace edges can erase thin floor faces.
    const groups=[formed,fittedGalleries].filter(group=>group.length).map(group=>own(api.Manifold.union(group)));
    const final=groups.length===1?groups[0]:own(api.Manifold.union(groups));
    if(final.status()!=='NoError'||final.isEmpty())throw Error('Failed to join the polygon composition.');
    const bodies=final.decompose(),domains=permitted.decompose();
    const connectedBodies=bodies.filter(b=>b.volume()>1e-5).length;
    try{
      if(!openGround&&connectedBodies!==domains.length){
        const detached=bodies.filter(b=>b.volume()>1e-5).sort((a,b)=>a.volume()-b.volume())[0];
        throw Error('Architectural components do not meet across this polygon ('+detached.volume().toFixed(2)+' ft³ detached). Try a more clustered layout.');
      }
    }finally{bodies.forEach(b=>b.delete());domains.forEach(d=>d.delete());}
    let mesh=siteMesh(final,origin,datum),finished=own(projectMesh(api,mesh,origin));
    if(singleWorkspace&&plan.territories[0].typology==='open-hall-workspace'&&officePlacement(draft,'open-hall-workspace')==='boundary'){
      const parcel=own(new api.CrossSection(relative(plan.territories[0].contours),'NonZero'));
      const spill=own(finished.subtract(parcel)).area();
      if(spill>=.001){
        // Only change the floating-point export origin. Keep all Ls, the
        // exact solid, the survey and the original containment tolerance.
        const precise=own(final.project());
        if(spill>=.01||own(precise.subtract(parcel)).area()>=.001)
          throw Error('Open Hall exceeds the selected territory.');
        const {min,max}=precise.bounds();
        for(const r of [.5,.25,.75,0,1]){
          const x=min[0]+r*(max[0]-min[0]),y=min[1]+r*(max[1]-min[1]);
          const candidate=siteMesh(own(final.translate([-x,-y,0])),[origin[0]+x,origin[1]+y],datum);
          const projected=own(projectMesh(api,candidate,origin));
          if(own(projected.subtract(parcel)).area()>=.001||
             own(precise.subtract(projected)).area()+own(projected.subtract(precise)).area()>=.01)continue;
          mesh=candidate;
          finished=projected;
          break;
        }
        if(own(finished.subtract(parcel)).area()>=.001)
          throw Error('The Open Hall mesh could not match its surveyed boundary within tolerance.');
      }
    }
    const footprint=finished.area();
    // A new grid heading must also fit after the final Float32 mesh export.
    if(singleWorkspace&&retry?.gridFrame){
      const parcel=own(new api.CrossSection(relative(plan.territories[0].contours),'NonZero'));
      if(own(finished.subtract(parcel)).area()>=.001)throw Error('Rotated grid exceeds the selected territory.');
    }
    const outside=own(finished.subtract(permitted)).area(),missing=own(permitted.subtract(finished)).area();
    const protectedArea=plan.protected.length?own(finished.intersect(own(new api.CrossSection(relative(plan.protected),'NonZero')))).area():0;
    const tolerance=Math.max(.01,plan.allocatableArea*1e-6);
    if(coverAll&&Math.max(missing,outside,protectedArea)>=.01)throw Error('The joined Workspace footprint does not match the permitted polygon.');
    if(Math.max(outside,Math.abs(missing-openArea),protectedArea)>tolerance)throw Error('Finished site projection: '+outside.toFixed(4)+' ft² outside, '+protectedArea.toFixed(4)+' ft² protected, '+missing.toFixed(4)+' ft² open, '+openArea.toFixed(4)+' ft² expected open.');
    const heightRegions=envelope.bands.map(b=>{
      const prism=own(b.section.extrude(final.boundingBox().max[2]+1));
      const occupied=own(final.intersect(prism));
      const above=own(occupied.trimByPlane([0,0,1],b.cap+.0001));
      const excessArea=above.isEmpty()?0:own(above.project()).area();
      if(excessArea>Math.max(.001,b.section.area()*1e-8))
        throw Error('Finished architecture exceeds the '+b.role+' envelope over '+excessArea.toFixed(4)+' ft².');
      // Coincident faces at a stepped roof belong to both closed prisms.
      // Measure the local peak inside the band and audit excess over its full area above.
      const interior=own(b.section.offset(-.0001));
      const measured=own(final.intersect(own(interior.extrude(final.boundingBox().max[2]+1))));
      const builtFeet=measured.isEmpty()?0:measured.boundingBox().max[2];
      return {id:b.id,role:b.role,capFeet:b.cap,builtFeet,excessAreaFeet2:excessArea,areaFeet2:b.section.area()};
    });
    const provenance={...(hasWorkspace?{distributeWorkspaceForms:draft?.distributeWorkspaceForms??plan.territories.some(t=>t.typology==='void-edge-workspace')}:{}),heightPolicy:envelope.reference,heightRegions,...(hasLobbies?{extendLobbyTerritories,lobbyLetterLayout:distributed?'distributed':'compact'}:{}),entry:otherOffice?'Workspace typology rules':boundaryMode?'Boundary-derived Flat-Deep plates':adaptive?'Adaptive Flat-Deep fields':hasWorkspace?'Repeated native Flat-Deep fields':fitGallery?'Site-fitted Linear Gallery Lobby':openLobbies?'Native lobby letter groups':recipe,adapter:otherOffice?'workspace-site/v1':boundaryMode?(draft?.flatDeepMode==='proportional'?'flat-deep-boundary/1.1.0':'flat-deep-boundary/1.0.0'):adaptive?'flat-deep-adaptive-fields/v1':hasWorkspace?'flat-deep-packed-fields/v2.2.0':fitGallery?'site-fitted-lobby/v1':openLobbies?(distributed?'distributed-lobby-letters/v1':'native-lobby-letters/v1'):'polygon-composition/v1',runId,clustering,members,territorySignature:plan.signature,
      buildableAreaFeet2:plan.allocatableArea,grossAreaFeet2:plan.grossArea,areaBasis:hasWorkspace?'Built share is the measured architectural projection divided by buildable zone area. Field and unbuilt territory are excluded.':openLobbies?'Measured projection of the emitted forms over buildable polygon area. Open ground between lobby groups is excluded.':'Horizontal projection of the finished architecture, including open court floors and terraces, measured against buildable polygon area.'};
    const id=crypto.randomUUID(),height=final.boundingBox().max[2];
    const orientation:OrientationResult={id,version:1,kind:'orientation-only',typologyId:singleWorkspace?plan.territories[0].typology:'continuous-site',typologyName:zone.name+' · '+name,
      site,zoneId:zone.id,geometryHash:await fingerprint(letters),components:letters,layers:[],organizingEdges:[],
      counts:letters.reduce((n,l)=>{n[l.letter]++;return n;},{L:0,U:0,V:0}),
      parameters:{recipe:provenance.entry,seed:plan.seed,spacing:0,heading:singleField?.angleDegrees??0,datum,field:singleField?.fieldFeet??{width:Math.max(...xs)-Math.min(...xs),depth:Math.max(...zs)-Math.min(...zs),height}},
      frame:singleField?{center:singleField.center,angle:singleField.angleDegrees*Math.PI/180,corners:singleField.corners}:{center:origin,angle:0,corners:zone.polygon},limitations:['Polygon-scale composition using native letter profiles and registered formation dimensions.'],
      validation:{outsideArea:outside,protectedArea,maxElevationError:0,grossArea:plan.grossArea,permittedArea:plan.allocatableArea,
        triangles:letters.reduce((n,l)=>n+l.mesh.indices.length/3,0),attempts:members.length,milliseconds:plan.metrics.milliseconds},provenance:{...provenance,B:{executed:false}}};
    const measurements={buildingFootprintFeet2:footprint,buildingCoveragePercent:100*footprint/plan.grossArea,sourceLetterCoveragePercent:100*sourceArea/plan.grossArea,
      expectationBuildingCoveragePercent:openGround?null:100*plan.allocatableArea/plan.grossArea,totalPrimaryFloorPlateAreaFeet2:null,exposedTerraceAreaFeet2:null,
      openSiteAreaFeet2:Math.max(0,plan.grossArea-footprint),registeredProtectedVoidAreaFeet2:plan.protectedArea};
    const architecture={id:crypto.randomUUID(),url:'',typologyName:orientation.typologyName,parentOrientationId:id,parentGeometryHash:orientation.geometryHash,
      geometryHash:await fingerprint(mesh),architecture:mesh,components,planLayers,site,zoneId:zone.id,provenance,measurements,
      validation:{allocatedHeightChecked:members.every(m=>m.heightCapFeet!==null),outsideArea:outside,protectedArea,footprintArea:footprint,
        areaToleranceFeet2:tolerance,missingFeet2:missing,connectedBodies,heightAboveDatum:height,triangles:mesh.indices.length/3}};
    return {orientation,architecture};
  }finally{owned.reverse().forEach(s=>s.delete());}
}

type FitInputs={
 site:SiteInput;zone:Zone;assignment:Experiment['assignments'][string];controls:ReturnType<typeof compositionControls>;
 draft?:MethodDrafts;rules:HeightRecord|null;
};

export function workspaceFitInput({site,zone,draft,rules}:FitInputs,plan:Plan){
 const targets=draft?.letterTargets;
 const nativeFlat=(draft?.flatDeepMode??'native')==='native';
 // Older Undulating menus were measured before joining the stepped solids.
 // Recheck just those previews, using the original saved survey.
 const u='folded-undulating-work-surface';
 const version=plan.territories.some(t=>t.typology===u)&&siteOfficePlacement(draft,u)==='boundary'?'workspace-fit/v3':'workspace-fit/v2';
 return JSON.stringify([version,plan.signature,zone.inputParameters,site.constraints,draft?.officeModes,draft?.flatDeepMode,
  nativeFlat?undefined:draft?.flatDeepCoverage,nativeFlat?undefined:draft?.flatDeepSetback,targets&&Object.keys(targets).length?targets:null,draft?.distributeWorkspaceForms,rules]);
}

export function isWorkspaceArea(plan:Plan){
 return plan.strategy==='area'&&plan.territories.length>0&&plan.territories.every(t=>t.typology===flatDeepId||isOffice(t.typology));
}

// A different cut can improve the shape of a parcel, but cannot enlarge its share.
// Use the registered native dimensions and allow the allocation solver's tolerance.
function checkFixedFieldAreas(plan:Plan,registry:Registry,draft?:MethodDrafts){
 if(!isWorkspaceArea(plan))return;
 for(const {typology:id,requestedPercent} of plan.territories){
  if(id!==flatDeepId&&!isOffice(id))continue;
  const mode=id===flatDeepId?draft?.flatDeepMode??'native':siteOfficePlacement(draft,id);
  if(mode!=='native')continue;
  const {width,depth}=WORKSPACE_DEFAULT_FIELDS[id];
  const available=plan.allocatableArea*requestedPercent/100;
  if(available+allocationAreaTolerance(plan.allocatableArea)<width*depth){
   const name=registry.items.find(t=>t.id===id)!.name;
   throw Error(name+' needs '+(width*depth)+' ft² for a fixed '+width+' × '+depth+' ft field. Its '+requestedPercent+'% share provides '+available.toFixed(1)+' ft². Choose a different placement method or generate another territory independently.');
  }
 }
}

// A displayed Workspace allocation must have passed the same five formations
// and final mesh checks as Generate Design. Keep only the successful contours
// and attainable counts in the preview, never any provisional geometry.
export async function fitSiteZone(api:ManifoldToplevel,inputs:FitInputs,registry:Registry,initial:Plan,
 runId:string=crypto.randomUUID(),progress:(s:string)=>void=()=>{},distributed=false,plateLimit?:number,lobbyPlacement?:'site-fit'|'saved-layout'){
 const {site,zone,assignment,controls,draft,rules}=inputs;
 const form=(plan:Plan)=>composeZone(api,site,zone,plan,registry,controls.clustering!,draft?.letterTargets??{},rules,runId,progress,
   distributed,draft?.extendLobbyTerritories??true,false,draft,controls.minimumDiameter[flatDeepId],plateLimit,undefined,lobbyPlacement);
 async function test(plan:Plan){
  const record=await form(plan);
  if(isWorkspaceArea(plan)){
   const density=Object.fromEntries(record.architecture.provenance.members.map(m=>[
    m.typology,{counts:m.letterCounts??[],placed:m.sourceCount}
   ]));
   plan={...plan,workspaceIssue:undefined,workspaceFit:{input:workspaceFitInput(inputs,plan),density}};
  }
  return {plan,record};
 }
 if(!initial.metrics.valid)throw Error('Area allocation failed its coverage checks.');
 checkFixedFieldAreas(initial,registry,draft);
 try{return await test(initial);}
 catch(error){
  // Fixed and adaptive rectangles need a viable boundary too. They retain
  // their own footprint budgets and must pass the same containment checks.
  if(!isWorkspaceArea(initial)||initial.territories.length<2)throw error;
  progress('Refitting Workspace boundaries in '+zone.name+'…');
  const tried=new Set([initial.signature]);
  for(const candidate of workspaceRefits(api,site,zone,assignment,controls,registry,officePlacement(draft,'open-hall-workspace')==='boundary')){
   if(tried.has(candidate.signature))continue;
   tried.add(candidate.signature);
   try{return await test(candidate);}catch{ /* The next candidate must pass all the same checks. */ }
  }
  throw error;
 }
}

export async function prepareWorkspacePreview(inputs:FitInputs,registry:Registry,initial:Plan){
 if(!isWorkspaceArea(initial)||initial.workspaceFit?.input===workspaceFitInput(inputs,initial))return initial;
 return (await fitSiteZone(await geometryKernel(),inputs,registry,initial)).plan;
}

// A valid allocation can be used for individual studies even if the full
// composition cannot be formed. Never present that as a verified full fit.
export async function prepareWorkspaceAllocation(inputs:FitInputs,registry:Registry,initial:Plan):Promise<Plan>{
 if(!initial.metrics.valid)throw Error('Area allocation failed its coverage checks.');
 if(!isWorkspaceArea(initial)||initial.territories.length<2)return prepareWorkspacePreview(inputs,registry,initial);
 try{return await prepareWorkspacePreview(inputs,registry,initial);}
 catch(error){
  return {...initial,workspaceFit:undefined,workspaceIssue:error instanceof Error?error.message:String(error)};
 }
}

// Both the region menu and single generation must use the current placement
// method, including changes made after the last territory comparison.
export function workspacePlans(state:Experiment,zone:Zone){
 const site=state.site;
 if(!site)throw Error('Choose a site before selecting a Workspace territory.');
 const stored=state.territoryByZone[zone.id];
 const draft=state.generation?.zones[JSON.stringify([site.fingerprint,zone.id])];
 const controls=compositionControls(hallControls(stored?.controls,officePlacement(draft,'open-hall-workspace')==='boundary'));
 const assignment=state.assignments[zone.id]??newAssignment();
 const plans=Object.values(stored?.results??{}).filter((plan):plan is Plan=>
  !!plan&&currentTerritoryResult(site,zone,assignment,controls,plan)&&!needsWorkspaceRefit(plan,controls));
 return {stored,draft,controls,assignment,plans};
}

// Keep the comparison tool's geometry strategy. Its area strategy must
// describe the same parcel that independent and combined generation use.
export async function prepareTerritoryComparison(state:Experiment,registry:Registry,zone:Zone,readRules:(s:SiteInput,id:string)=>HeightRecord|null){
 const site=state.site;
 if(!site)throw Error('Choose a site before comparing territories.');
 const stored=state.territoryByZone[zone.id],assignment=state.assignments[zone.id]??newAssignment();
 const draft=state.generation?.zones[JSON.stringify([site.fingerprint,zone.id])];
 const workspaceOnly=Object.entries(assignment.shares).every(([id,n])=>!n||id===flatDeepId||isOffice(id));
 const controls=workspaceOnly?compositionControls(hallControls(stored?.controls,officePlacement(draft,'open-hall-workspace')==='boundary')):stored?.controls??defaults();
 const api=await geometryKernel();
 const initial=generateTerritories(api,site,zone,assignment,controls,'area',registry,stored?.results.area);
 const geometry=generateTerritories(api,site,zone,assignment,controls,'geometry',registry);
 if(!initial.metrics.valid||!geometry.metrics.valid)throw Error('Geometry validation failed. Prior results retained.');
 const area=workspaceOnly?await prepareWorkspaceAllocation({site,zone,assignment,controls,draft,rules:readRules(site,zone.id)},registry,initial):initial;
 return {controls,results:{area,geometry}};
}

export async function generateContinuousSite(state:Experiment,registry:Registry,readRules:(s:SiteInput,id:string)=>HeightRecord|null,progress:(s:string)=>void,lobbyPlacement:'site-fit'|'saved-layout'='site-fit'){
  const site=state.site;
  if(!site?.protectionMetadataComplete)throw Error('Load the site polygons with their protection geometry.');
  const zones=site.zones.filter(z=>z.enabled);
  if(!zones.length)throw Error('Enable a site polygon before generating.');
  const api=await geometryKernel(),runId=crypto.randomUUID(),records=[],previous:CrossSection[]=[];
  const plateZones=zones.filter(z=>(state.assignments[z.id]?.shares['inserted-plate']??0)>0);
  // Each occupied cluster needs four distributed bearings, with a fifth
  // available for a disconnected height tier. Do not divide these between zones.
  const columnBudget=new Map(plateZones.map(z=>[z.id,5]));
  const territoryByZone={...state.territoryByZone};
  try{
    for(const z of zones){
      try{
        const stored=territoryByZone[z.id],c=compositionControls(hallControls(stored?.controls,officePlacement(state.generation?.zones[JSON.stringify([site.fingerprint,z.id])],'open-hall-workspace')==='boundary')),assignment=state.assignments[z.id]??newAssignment();
        const saved=stored?.results.area;
        // Reuse a current mixed or non-Workspace survey exactly as saved.
        // Only Workspace-only allocations can require a new connectivity fit.
        const plan=saved&&!isWorkspaceArea(saved)&&currentTerritoryResult(site,z,assignment,c,saved)
          ?saved:generateTerritories(api,site,z,assignment,c,'area',registry,saved);
        if(!plan.metrics.valid)throw Error('Area allocation failed its coverage checks.');
        const shape=new api.CrossSection(plan.permitted,'NonZero');
        for(const prior of previous){
          const overlap=shape.intersect(prior),area=overlap.area();overlap.delete();
          if(area>allocationAreaTolerance(plan.allocatableArea)){shape.delete();throw Error('Enabled polygons overlap. Each occupied area must belong to one polygon.');}
        }
        previous.push(shape);
        const draft=state.generation?.zones[JSON.stringify([site.fingerprint,z.id])];
        const rules=readRules(site,z.id);
        const fit=await fitSiteZone(api,{site,zone:z,assignment,controls:c,draft,rules},registry,plan,runId,progress,
          state.lobbyLetterLayout==='distributed',columnBudget.get(z.id),lobbyPlacement);
        records.push(fit.record);
        territoryByZone[z.id]={controls:c,results:{...stored?.results,area:fit.plan}};
      }catch(e){throw new Error(z.name+' · '+(e instanceof Error?e.message:String(e)),{cause:e});}
    }
    return {records,territoryByZone};
  }finally{previous.forEach(s=>s.delete());}
}

// The planning disk alone cannot guarantee that a square native field fits.
// Check the same packing domain used by placement without resizing the field.
export function fixedVoidEdgeIssue(api:ManifoldToplevel,site:SiteInput,zone:Zone,plan:Plan,rules:HeightRecord|null){
 const territory=plan.territories.find(t=>t.typology==='void-edge-workspace');
 if(!territory)return;
 const {width,depth}=WORKSPACE_DEFAULT_FIELDS['void-edge-workspace'];
 const owned:{delete():void}[]=[],own=<T extends {delete():void}>(item:T)=>{owned.push(item);return item;};
 try{
  const xs=zone.polygon.map(p=>p[0]),ys=zone.polygon.map(p=>p[1]);
  const origin:Point=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2];
  const local=(rings:Ring[])=>own(new api.CrossSection(rings.map(r=>r.map(([x,y]):Point=>[x-origin[0],y-origin[1]])),'NonZero'));
  const {bands,zoneCap}=siteHeightBands(api,site,zone,rules,local(plan.permitted),origin,own);
  let allowed=own(local(territory.contours).offset(-Math.max(0,Number(zone.inputParameters.setbackFeet??0)),'Miter'));
  for(const band of bands)if(band.cap<20)allowed=own(allowed.subtract(band.section));
  if(zoneCap<20||allowed.isEmpty())return 'Void-Edge needs at least 20 ft of eligible height.';
  if(allowed.decompose().map(own).some(piece=>!packNativeFields(api,piece,width,depth).length))
   return 'Void-Edge cannot seat a fixed '+width+' × '+depth+' ft field in this territory. Choose another region or try boundary-adaptive placement in Section 2.';
 }finally{owned.reverse().forEach(item=>item.delete());}
}

type IndependentWorkspaceId=OfficeId|typeof flatDeepId;
export type RegionDensityInput={
 state:Experiment;zone:Zone;rules:HeightRecord|null;territoryId:string;id:IndependentWorkspaceId;target?:number|null;
};

// Use the same saved survey, height bands and fallback sequence as the
// independent build. Only return the available counts to the panel.
export async function previewRegionDensity({state,zone,rules,territoryId,id,target}:RegionDensityInput,registry:Registry){
 const record=await generateSingleFlatDeep(state,registry,zone,rules,territoryId,id,target);
 const member=record.architecture.provenance.members[0];
 return {counts:member.letterCounts??[],placed:member.sourceCount};
}

export async function generateSingleFlatDeep(state:Experiment,registry:Registry,zone:Zone,rules:HeightRecord|null,territoryId?:string,id:IndependentWorkspaceId=flatDeepId,regionTarget?:number|null){
  const site=state.site;
  if(!site?.protectionMetadataComplete||!zone.enabled)throw Error('A current, enabled site polygon and its protected geometry are required.');
  const {stored,draft,controls,assignment,plans}=workspacePlans(state,zone);
  const saved=plans.find(p=>p.territories.some(t=>t.id===territoryId&&t.typology===id));
  if(territoryId&&!saved)throw Error('This territory is no longer current. Prepare site territories or compare both strategies again.');
  const api=await geometryKernel();
  let plan=saved??generateTerritories(api,site,zone,assignment,controls,'area',registry);
  // Only legacy area records predate fit receipts. Preserve their original
  // refit on first replay. New selections already have authoritative contours.
  if(saved&&isWorkspaceArea(saved)&&saved.territories.length>1&&!saved.workspaceFit&&!saved.workspaceIssue){
   plan=await prepareWorkspaceAllocation({site,zone,assignment,controls,draft,rules},registry,saved);
  }
  const territory=plan.territories.find(t=>t.typology===id&&(!territoryId||t.id===territoryId));
  if(!territory||!plan.metrics.valid||(!territoryId&&territory.requestedPercent!==100))throw Error('Select a current Workspace territory or allocate 100% to the polygon.');
  const selected={...plan,territories:[territory]};
  checkFixedFieldAreas(selected,registry,draft);
  if(id==='void-edge-workspace'&&siteOfficePlacement(draft,id)==='native'){
   const issue=fixedVoidEdgeIssue(api,site,zone,selected,rules);
   if(issue)throw Error(issue);
  }
  // A region-specific choice never overwrites the area plan's saved target.
  const targets={...draft?.letterTargets};
  if(plan.strategy==='geometry'){
   const requested=regionTarget===undefined?workspaceRegionChoice(state,zone,territory,plan.seed).target:regionTarget;
   if(requested===null)delete targets[id];
   else if(requested!==undefined)targets[id]=requested;
  }
  const build=(retry?:{origin?:Point;gridFrame?:number},counts=targets)=>composeZone(api,site,zone,selected,registry,controls.clustering!,counts,rules,crypto.randomUUID(),()=>{},false,false,true,draft,controls.minimumDiameter[flatDeepId],undefined,retry);
  const record=await build().catch(async error=>{
   if(id===flatDeepId&&error instanceof FlatDeepMeshRounding){
    // Rebase in feet, retaining the original survey and output coordinates.
    const points=territory.contours.flat();
    const axis=(n:number,ratio:number)=>{
     const values=points.map(p=>p[n]),min=Math.min(...values);
     return min+(Math.max(...values)-min)*ratio;
    };
    for(const ratio of [.5,.75,.25,0,1]){
     try{return await build({origin:[axis(0,ratio),axis(1,ratio)]});}
     catch(next){if(!(next instanceof FlatDeepMeshRounding))throw next;}
    }
    throw error;
   }
   if(id!=='folded-undulating-work-surface'||siteOfficePlacement(draft,id)!=='boundary'||
      !(error instanceof UndulatingGridFitError||error instanceof SteppedAssemblyError))throw error;
   // Pin a rotated territory to the first frame that passes Auto. A
   // density change must never move the grid on to the next candidate.
   const frames=new Set([15,30,45,60,75,...Array.from({length:89},(_,i)=>i+1)]);
   for(const gridFrame of frames){
    const auto=await build({gridFrame},{}).catch(()=>undefined);
    if(!auto)continue;
    return targets[id]===undefined?auto:build({gridFrame});
   }
   throw error;
  });
  const fittedArea=isWorkspaceArea(plan)&&(plan.workspaceFit||plan.workspaceIssue)?{controls,results:{...stored?.results,area:plan}}:undefined;
  return {...record,fittedArea};
}

