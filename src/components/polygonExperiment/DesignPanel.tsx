'use client';
import {officeRules} from './officeRegistry';
import {requestSiteWorker} from './workerClient';
import {downloadDesignRecord,removeAllocatedArchitectures,saveBrowserDesign} from './browserDesigns';
import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {reveal,type RunAction} from './WorkflowAction';
import styles from './workflow.module.css';
import adaptiveCatalog from './adaptive-registry.json';
import registry from './polygonRegistry';
import {flatDeepRule} from './flatDeepRule';
import {fixedVoidEdgeIssue,generateSingleFlatDeep,previewRegionDensity,workspacePlans,type RegionDensityInput} from './continuousDesign';
const catalog={items:[...adaptiveCatalog.items,...officeRules.map(t=>({...t,adaptiveAdapter:t.id,supportedAdaptiveVariants:t.variants})),{...flatDeepRule,adaptiveAdapter:flatDeepRule.id,supportedAdaptiveVariants:flatDeepRule.variants}]};
import {useSiteHandoff} from './siteHandoffStore';
import SiteRulePanel,{readSiteRules} from './SiteRulePanel';
import {newAssignment,officePlacement,workspaceRegionChoice,type Experiment} from './model';
import {currentTerritoryResult,defaults as territoryDefaults,geometryKernel,workspaceRegionLabel} from './territories';
import {saveOrientation,removeAllocatedOrientations,ensureSiteSelection,type OrientationResult} from './orientationStore';
import {saveDesignReference} from './alternatives';
const key='luv-experiment-design-controls-v1',defaults={typologyId:'linear-edge-gallery',variant:'print-contour',targetBuildingCoveragePercent:40,spatialExtentPercent:65,heightFeet:20,setbackFeet:0,nativeFieldInsetFeet:1,distribution:'distributed-connected',region:'zone',plateProfile:'study135-exact-v1',platePreferredFeet:13,plateSpacingFeet:13.5,plateInsetFeet:2,plateFieldKind:'rectangle',plateFieldBoundary:'',steppedFieldBoundary:'[[-20,-20],[20,-20],[20,20],[-20,20]]'};
export default function DesignPanel({state,revision,patch,controls,onSaved,renderAction,commonBlocked,openTerritories,onBusy}:{renderAction:(a:RunAction)=>ReactNode;commonBlocked:boolean;openTerritories:()=>void;onBusy:(value:boolean)=>void;state:Experiment;revision:number;patch:(p:Partial<Experiment>)=>void;controls:{seed:number;rotationSeed:number;spacing:number;heading:number;datum:number};onSaved:(r:OrientationResult)=>void}){
 const generation=useRef(0);
 const [ruleBasis,setRuleBasis]=useState('polygon-site-v1');
 const [settings,setSettings]=useState(defaults),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{try{const raw=localStorage.getItem(key);if(raw){const saved=JSON.parse(raw);setSettings({...defaults,plateProfile:'parameterized-corner-top-v1',...saved});if(saved.ruleBasis==='historical-study')setRuleBasis(saved.ruleBasis);}}catch{}setReady(true);},[]);useEffect(()=>{if(ready&&state.site)localStorage.setItem(key,JSON.stringify({...settings,ruleBasis}));},[settings,ruleBasis,ready,state.site]);
 const shared=useSiteHandoff(),sharedRecord=shared.enabled?shared.active:null,selectedTypologyId=sharedRecord?.selection.typologyId??settings.typologyId;
 const isWorkspace=selectedTypologyId===flatDeepRule.id||officeRules.some(t=>t.id===selectedTypologyId);
 const isStepped=selectedTypologyId==='vertical-walls';
 const isPlate=selectedTypologyId==='inserted-plate',isStudy135=isPlate&&settings.plateProfile==='study135-exact-v1',isPolygonPlate=isPlate&&settings.plateProfile==='inserted-horizontal-plate/polygon-responsive-v1';
 const site=state.site,zone=site?.zones.find(z=>z.id===state.focus),entry=catalog.items.find(e=>e.id===selectedTypologyId),allocation=state.assignments[state.focus??'']?.shares[selectedTypologyId as keyof Experiment['assignments'][string]['shares']]??0,diameter=state.territoryByZone[state.focus??'']?.controls.minimumDiameter[settings.typologyId as keyof Experiment['assignments'][string]['shares']]??20;
 const plans=isWorkspace&&site&&zone?workspacePlans(state,zone).plans:
  Object.values(state.territoryByZone[state.focus??'']?.results??{}).filter(r=>r&&site&&zone&&
   currentTerritoryResult(site,zone,state.assignments[zone.id]??newAssignment(),state.territoryByZone[zone.id]?.controls??territoryDefaults(),r));
 const territories=plans.flatMap(r=>r?r.territories.filter(t=>t.typology===selectedTypologyId&&(isWorkspace||t.contours.length===1)&&t.screen!=='infeasible')
  .map(t=>({t,source:r.source,strategy:r.strategy})):[]);
 const requestedRegion=zone&&settings.region.startsWith(zone.id+':')?settings.region:'zone',selected=requestedRegion!=='zone'?territories.find(x=>x.t.id===requestedRegion):(allocation>0&&allocation<100?territories.find(x=>x.t.id===zone?.id+':area:'+settings.typologyId):undefined),region=selected?.t.id??requestedRegion,enabled=(entry?.supportedAdaptiveVariants as string[]|undefined)?.includes(settings.variant)&&!!zone&&site?.coordinates.unitAssumption==='confirmed'&&(!isStepped||(ruleBasis==='polygon-site-v1'&&(settings.steppedFieldBoundary??defaults.steppedFieldBoundary).trim().length>0))&&(!isPlate||(ruleBasis==='polygon-site-v1'&&settings.plateFieldBoundary.trim().length>0));

 // Section 2 and independent previews share the same local and cross-tab rule revision.
 const placement=site&&zone?state.generation?.zones[JSON.stringify([site.fingerprint,zone.id])]:undefined;
 const fixedPlan=selectedTypologyId==='void-edge-workspace'&&selected&&officePlacement(placement,selectedTypologyId)==='native'
   ?plans.find(plan=>plan?.strategy===selected.strategy):undefined;
 const [checked,setChecked]=useState<{plan:typeof fixedPlan;revision:number;zone:typeof zone;issue?:string}>();
 useEffect(()=>{
  if(!site||!zone||!fixedPlan)return;
  let active=true;
  geometryKernel().then(api=>{
   if(active)setChecked({plan:fixedPlan,revision,zone,issue:fixedVoidEdgeIssue(api,site,zone,fixedPlan,readSiteRules(site,zone.id))});
  }).catch(error=>{if(active)setChecked({plan:fixedPlan,revision,zone,issue:String(error)});});
  return ()=>{active=false;};
 },[site,zone,fixedPlan,revision]);
 const fieldIssue=fixedPlan&&(checked?.plan===fixedPlan&&checked.revision===revision&&checked.zone===zone
   ?checked.issue:'Checking the fixed Void-Edge field…');
 // Invalidate even a switch away and back to the same selection while work is pending.
 useLayoutEffect(()=>()=>{generation.current++;},[state,settings,selectedTypologyId,region,revision,sharedRecord?.receipt.id]);
 const geometry=isWorkspace&&!shared.enabled&&selected?.strategy==='geometry'&&!fieldIssue?selected.t:undefined;
 const geometryPlan=geometry&&plans.find(p=>p?.strategy==='geometry');
 const choice=geometry&&geometryPlan&&zone?workspaceRegionChoice(state,zone,geometry,geometryPlan.seed):undefined;
 const override=choice?.target;
 const densityKey=geometry&&geometryPlan&&JSON.stringify([site?.fingerprint,site?.revision,zone?.id,geometry.id,geometry.contours,
  geometryPlan.signature,placement,revision]);
 const [preview,setPreview]=useState<{key:string;target?:number|null;density?:Awaited<ReturnType<typeof previewRegionDensity>>;error?:string}>();
 const current=preview&&preview.key===densityKey&&preview.target===override?preview:undefined;
 useEffect(()=>{
  if(!densityKey||!geometry||!site||!zone)return;
  const region:RegionDensityInput={state,zone,rules:readSiteRules(site,zone.id),
   territoryId:geometry.id,id:geometry.typology as RegionDensityInput['id'],target:override};
  let active=true,worker:Worker|undefined;
  function finish(result:Pick<NonNullable<typeof preview>,'density'|'error'>){
   worker?.terminate();
   if(active)setPreview({...result,key:densityKey!,target:override});
  }
  const timer=setTimeout(()=>{
   if(typeof Worker==='undefined'){
    previewRegionDensity(region,registry).then(density=>finish({density})).catch(error=>finish({error:String(error)}));
    return;
   }
   worker=new Worker(new URL('./workspacePreview.worker.ts',import.meta.url),{type:'module'});
   worker.onmessage=({data})=>finish(data);
   worker.onerror=()=>finish({error:'Could not preview this territory. Generate to check the current selection.'});
   worker.postMessage({region});
  },250);
  return ()=>{active=false;clearTimeout(timer);worker?.terminate();};
 },[densityKey,geometry,site,zone,override,state]);
 const inherited=geometry&&placement?.letterTargets?.[geometry.typology];
 // Keep the slider mounted during a drag, but never show an old result
 // against a different count or carry its options into another territory.
 const density=preview&&preview.key===densityKey?preview.density:undefined;
 const continuous=geometry?.typology===flatDeepRule.id&&(placement?.flatDeepMode==='boundary'||placement?.flatDeepMode==='proportional');
 const editSettings=<button onClick={()=>reveal('independent-inputs')}>Open independent generation settings</button>;
 let reason='',fix:ReactNode=editSettings;
 if(!ready)reason='Restoring generation settings…';
 else if(shared.enabled){
   if(!sharedRecord)reason='The applied site handoff is unavailable.';
   else if(site?.fingerprint!==sharedRecord.selection.source.fingerprint||site?.revision!==sharedRecord.selection.source.revision||zone?.id!==sharedRecord.selection.source.zoneId)reason='The applied handoff belongs to another site or polygon.';
   else if(!sharedRecord.receipt.compatibility.ready)reason=sharedRecord.receipt.compatibility.blockers.join(' ');
   else if(Math.abs(allocation-sharedRecord.receipt.territory.allocationPercent)>0.00001)reason='The applied handoff allocates '+sharedRecord.receipt.territory.allocationPercent+'% to this typology. The current area setting is '+allocation+'%.';
   fix=<button onClick={()=>shared.setEnabled(false)}>Use current area settings</button>;
 }else if(isStepped&&site&&site.coordinates.feetPerModel!==1){reason='The independent Stepped adapter currently requires a source model in feet. Check the declared model units or choose another allocated typology.';fix=<button onClick={()=>reveal('area-target')}>Review design typology</button>;}
 else if(isPlate&&!settings.plateFieldBoundary.trim())reason='Enter the Plate organizing-field vertices in site X/Z feet under independent generation settings.';
 else if(!enabled)reason='Choose a verified variant and supply its required organizing field.';
 else if(fieldIssue){reason=fieldIssue;fix=<button onClick={()=>reveal('site-generation-methods')}>Review placement settings</button>;}
 else if(!allocation){reason='The selected independent typology has a 0% area allocation.';fix=<button onClick={()=>reveal('area-target')}>Choose the allocated typology</button>;}
 else if(!selected&&(requestedRegion!=='zone'||allocation!==100)){
   reason='Select a current assigned territory for this typology. The whole polygon requires a 100% share.';
   fix=territories.length?<button onClick={()=>reveal('area-target')}>Choose a generation region</button>:<button onClick={openTerritories}>Prepare assigned territories</button>;
 }else if(ruleBasis==='polygon-site-v1'&&!isWorkspace&&!isPlate&&!isStepped&&!(selectedTypologyId==='linear-edge-gallery'&&settings.variant==='print-contour')){reason='Choose a supported Gallery, Plate or Stepped variant for polygon generation.';fix=<button onClick={()=>reveal('area-target')}>Choose design typology</button>;} else if(ruleBasis==='polygon-site-v1'&&!isWorkspace&&site&&zone&&!readSiteRules(site,zone.id)?.regions.length)reason='Define the site height regions for this polygon before generation.';
 useEffect(()=>{setMessage('');},[site?.fingerprint,zone?.id,selectedTypologyId,settings.variant,region,revision,override]);
 async function generate(){
  if(!site||!zone||commonBlocked||reason||busy)return;
  const token=++generation.current;
  const currentRun=()=>generation.current===token;
  setBusy(true);onBusy(true);setMessage('Generating actual source letters, then architectural geometry…');
  try{
   if(!sharedRecord&&region!=='zone'&&!selected)throw Error('Selected territory is missing, stale, or outside the current allocation precision. Regenerate territories from current shares and controls; saved alternatives are retained.');
   if(!sharedRecord&&!selected&&allocation!==100)throw Error('Full-zone generation requires 100% allocation; select the assigned territory instead.');
   if(isWorkspace){
    const rules=readSiteRules(site,zone.id);
    const result=await generateSingleFlatDeep(state,registry,zone,rules,selected?.t.id,selectedTypologyId as RegionDensityInput['id'],override);
    // A storage event can still be queued when a long geometry operation finishes.
    const valid=()=>currentRun()&&JSON.stringify(rules)===JSON.stringify(readSiteRules(site,zone.id));
    if(!valid())return;
    ensureSiteSelection();
    await saveBrowserDesign(result.orientation,result.architecture,{architecture:result.architecture});
    // The design insert succeeded with this run's fresh ID. Remove only that
    // run if a selection changes during either asynchronous store write.
    let savedOrientation=false,published=false;
    try{
     if(!valid())return;
     await saveOrientation(result.orientation);
     savedOrientation=true;
     if(!valid())return;
     saveDesignReference({orientation:result.orientation,architecture:result.architecture,status:'complete'});
     published=true;
    }finally{
     if(!published){
      const ids=[result.orientation.id];
      await Promise.all([removeAllocatedArchitectures(ids),savedOrientation&&removeAllocatedOrientations(ids)]);
     }
    }
    if(result.fittedArea)patch({territoryByZone:{...state.territoryByZone,[zone.id]:result.fittedArea}});
    onSaved(result.orientation);
    setMessage((result.architecture.provenance.adapter.startsWith('flat-deep-boundary')?'Boundary-adaptive design generated · ':'Workspace design generated · ')+result.orientation.components.length+' letter guides · '+result.architecture.measurements.buildingFootprintFeet2.toFixed(2)+' ft² architectural footprint.');return;
  }ensureSiteSelection();const response=await requestSiteWorker('/experiment/site-polygon-morphogenesis/design',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({site,zoneId:zone.id,...controls,...(sharedRecord?{siteHandoffSelection:sharedRecord.selection}:{}),seed:isStudy135?2923755707:controls.seed,recipe:settings.variant,...(!sharedRecord&&isStepped?{stepped:{population:6,preferredFeet:8,levels:3,spacingFeet:15,organizingField:{kind:'rectangle',boundary:JSON.parse(settings.steppedFieldBoundary??defaults.steppedFieldBoundary)}}}:{}),...(!sharedRecord&&isPlate?{plate:{profile:settings.plateProfile,preferredFeet:isStudy135?13:settings.platePreferredFeet,spacingFeet:isStudy135?15:settings.plateSpacingFeet,insetFeet:isStudy135?0:settings.plateInsetFeet,setbackFeet:settings.setbackFeet,organizingField:{kind:settings.plateFieldKind,boundary:JSON.parse(settings.plateFieldBoundary)}}}:{}),development:{...settings,ruleBasis,planningDiameterFeet:diameter},siteRulePlan:!sharedRecord&&ruleBasis==='polygon-site-v1'?readSiteRules(site,zone.id):undefined,adaptive:{typologyId:selectedTypologyId,allocationPercent:selected?.t.requestedPercent??allocation,coveragePercent:settings.targetBuildingCoveragePercent,heightFeet:settings.heightFeet,setbackFeet:settings.setbackFeet,descriptorDistribution:false,descriptorSpatialTargeting:false,...(selected?{territory:{id:selected.t.id,zoneId:zone.id,typologyId:selected.t.typology,sourceFingerprint:site.fingerprint,polygon:selected.t.contours[0]}}:{})},reserved:state.territoryByZone[zone.id]?.controls.reserved??[]})});const result=await response.json();if(!response.ok)throw Error(result.error);if(result.payload)await saveBrowserDesign(result.orientation,result.architecture,result.payload);await saveOrientation(result.orientation);saveDesignReference(result);onSaved(result.orientation);if(result.status==="rule-a-only")downloadDesignRecord(result,"luv-rule-a-recovery-"+result.runId+".json");setMessage(result.status==='complete'?`Completed separate design: ${result.orientation.components.length} letters → ${result.architecture.components} architectural components. Building coverage ${result.architecture.measurements.buildingCoveragePercent.toFixed(3)}% versus ${settings.targetBuildingCoveragePercent}% planning target. ${result.warnings?.join(' ')??''} Site display unchanged; use Send to Site Development below, then explicitly select it in Site.`:`Rule A saved (${result.orientation.components.length} letters), INCOMPLETE: ${result.error.stage}: ${result.error.message}. Download the exact Rule A and failure record from this panel.`);}
  catch(e){if(!isWorkspace||currentRun())setMessage(String(e));}
  finally{
   if(isWorkspace&&!currentRun())setMessage('');
   setBusy(false);onBusy(false);
  }
 }
 return <>
  {site&&<div className={styles.areaTarget} id="area-target">{sharedRecord?<span>Applied site handoff · {entry?.name} · {sharedRecord.receipt.territory.allocationPercent}% of polygon</span>:<><label>Typology<select aria-label='Design typology' value={settings.typologyId} onChange={e=>{const next=catalog.items.find(t=>t.id===e.target.value)!;if(next.id!=='linear-edge-gallery')setRuleBasis('polygon-site-v1');setSettings({...settings,typologyId:next.id,variant:next.supportedAdaptiveVariants[0]??next.variants[0],region:'zone'});}}>{catalog.items.map(t=><option key={t.id} value={t.id}>{t.name}{t.adaptiveAdapter?'':' — adapter deferred'}</option>)}</select></label><label>Authentic variant<select aria-label='Design variant' value={settings.variant} onChange={e=>setSettings({...settings,variant:e.target.value})}>{entry?.variants.map(v=><option key={v} value={v}>{v}{(entry.supportedAdaptiveVariants as string[]).includes(v)?'':' — unsupported for integrated generation'}</option>)}</select></label><label>Generation region<select aria-label='Design region' value={region} onChange={e=>setSettings({...settings,region:e.target.value})}>{!selected&&requestedRegion!=='zone'&&<option value={requestedRegion} disabled>Previously selected territory needs preparation</option>}<option value='zone' disabled={allocation!==100}>Selected polygon (requires 100% allocation)</option>{territories.map(({t,strategy},i)=><option key={t.id+'-'+i} value={t.id}>{isWorkspace?workspaceRegionLabel(strategy,t):<>{t.typology} territory · {t.requestedPercent}% · {t.area.toFixed(1)} ft²</>}</option>)}</select></label></>}</div>}
  {densityKey&&choice&&<div className={styles.areaTarget}>
   <label>Letter density · Geometry-informed territory
    <select aria-label="Geometry-informed letter count" disabled={busy}
     value={override===undefined?'inherit':override===null?'auto':String(override)}
     onChange={e=>{
      const value=e.currentTarget.value;
      patch(choice.change(value==='inherit'?undefined:value==='auto'?null:Number(value)));
     }}>
     <option value="inherit">Use Section 2 target · {inherited??'Auto'}</option>
     <option value="auto">Automatic for this territory</option>
     {typeof override==='number'&&!density?.counts.includes(override)&&<option value={override}>{override} requested</option>}
     {density?.counts.map(n=><option key={n} value={n}>{n} letters</option>)}
    </select>
   </label>
   {continuous&&density&&density.counts.length>1&&<input type="range" aria-label="Geometry-informed target letters"
    min={density.counts[0]} max={density.counts[density.counts.length-1]} step={1} disabled={busy}
    value={override??density.placed} onChange={e=>patch(choice.change(Number(e.currentTarget.value)))}/>}
   <output aria-live="polite">{current?.error??(current?.density?current.density.placed+' placed':'Checking territory…')}</output>
  </div>}
  {renderAction({run:generate,busy,reason,fix,message,target:site?(entry?.name??'')+(ruleBasis==='historical-study'&&selectedTypologyId==='linear-edge-gallery'?' · rectangular Gallery study':''):undefined,correction:editSettings})}
  {isWorkspace?<p>Uses this polygon’s Workspace placement method from Section 2.</p>:<details className={styles.advanced} id="independent-inputs"><summary>Independent generation settings, fields &amp; height regions</summary><div style={{border:'1px solid #578498',padding:12,marginBottom:12}}><label><input type='checkbox' aria-label='Use shared site constraints' checked={shared.enabled} disabled={!shared.active} onChange={e=>shared.setEnabled(e.target.checked)}/>Use applied site territory, field and height constraints</label><a href='/experiment/site-polygon-morphogenesis/site-rules-proof'>Edit shared site and field controls</a>{sharedRecord&&<><p>Applied {sharedRecord.receipt.id.slice(0,8)} · {sharedRecord.selection.typologyId} · territory {sharedRecord.receipt.territory.areaFeet2.toFixed(3)} ft² · field {sharedRecord.receipt.organizingField.areaFeet2.toFixed(3)} ft² · requested native height {sharedRecord.selection.requestedHeightFeet??'unselected'} ft.</p><p>These explicit constraints supply the existing generator for this run. Stored legacy controls remain available when this option is off. Existing saved geometry and allocations are unchanged.</p>{sharedRecord.receipt.compatibility.blockers.map(b=><p key={b} role='status'>{b}</p>)}{(site?.fingerprint!==sharedRecord.selection.source.fingerprint||site?.revision!==sharedRecord.selection.source.revision||zone?.id!==sharedRecord.selection.source.zoneId)&&<p role='status'>Applied constraints do not match the currently selected Site polygon/revision. Generation is blocked.</p>}</>}{shared.error&&<p role='status'>{shared.error}</p>}</div>{!sharedRecord&&<fieldset disabled={shared.enabled} style={{border:0,padding:0}}><h3>Generate Design · typology A/B and separate Site rules</h3><label>Rule basis<select aria-label='Design rule basis' value={ruleBasis} onChange={e=>setRuleBasis(e.target.value)}><option value='polygon-site-v1'>Corrected polygon territory + explicit site height regions</option><option value='historical-study'>Historical rectangular Print-Contour study (explicit legacy mode)</option></select></label>{ruleBasis==='polygon-site-v1'&&<SiteRulePanel typologyId={settings.typologyId} site={site} zoneId={zone?.id??null} allocationPercent={allocation} territory={selected?{zoneId:zone!.id,sourceFingerprint:site!.fingerprint,polygon:selected.t.contours[0]}:undefined}/>} <p>{site?.name??'Retrieve Site polygons'} · {zone?.name??'Select polygon'} · units {site?.coordinates.unitAssumption??'unresolved'}. Existing typology allocation: {allocation}% (unchanged; not footprint coverage).</p>{isStepped?<><h4>Stepped Amphitheater · native vertical walls</h4><p>Controlled integration: six native 8-ft letters, three levels, 15-ft spacing and an explicitly assigned 60-ft Site envelope. Seed 69 is the validated fixture case. Other seeds may be rejected for collisions or native formation failures. No automatic source correction.</p><label>Independent rectangular organizing field · X/Z feet<textarea aria-label='Stepped field vertices' rows={4} style={{width:'100%'}} value={settings.steppedFieldBoundary} onChange={e=>setSettings({...settings,steppedFieldBoundary:e.target.value})}/></label><p>Supply an explicitly sized rectangle aligned with the heading. The former 40 × 40-ft adapter lock is removed. Irregular sampling is deferred; no inscribed rectangle fallback. Finished source-derived terraces, walls, steps and openings may extend beyond the organizing field but must remain inside the allocated territory. The numerical workspace does not prescribe the footprint. No imported architectural meshes.</p></>:isPlate?<><h4>Inserted Horizontal Plate</h4><label>Generation profile<select aria-label='Plate generation profile' value={settings.plateProfile} onChange={e=>setSettings({...settings,plateProfile:e.target.value})}><option value='study135-exact-v1'>Verified Study 135 · exact source poses</option><option value='parameterized-corner-top-v1'>Parameterized population · corner-l-top-v1</option><option value='inserted-horizontal-plate/polygon-responsive-v1'>Polygon-responsive v1 · validated Miami proof</option></select></label>{isPolygonPlate&&<p>Experimental polygon-responsive v1: 15 letters, four levels, one pier. This first proof supports seed 39, 12-ft letters and 15-ft levels in a convex organizing polygon. Source centers use 40% of each direction’s available full-letter travel, not 40% building coverage. Native sampling inset is unused; the supplied field and territory setback govern containment. Native junction failures reject the design.</p>}{isStudy135&&<p>Study 135: 13-ft letters, 15-ft levels, original 60 × 60 × 60-ft native field, seed 2923755707. Fresh A/B geometry from the saved poses; only site heading and base translation change. No cap adjustment or 2-ft clearance rule. The known V-5 / U-9 source overlap is retained and reported. The seed and sampling controls above do not resample this profile.</p>}<p>Explicit 60-ft Site region required. Native source geometry and source-edge walls/plates are preserved. The independent field supplies a fitting domain; no polygon-traced wall or floor is created.</p><label>Organizing field<select aria-label='Plate field kind' value={settings.plateFieldKind} onChange={e=>setSettings({...settings,plateFieldKind:e.target.value})}><option value='rectangle'>Independent rectangle</option><option value='polygon'>Independent polygon</option></select></label><label style={{display:'block'}}>Organizing-field vertices · site X/Z feet<textarea aria-label='Plate field vertices' rows={4} style={{width:'100%'}} placeholder='[[x,z],[x,z],[x,z],…]' value={settings.plateFieldBoundary} onChange={e=>setSettings({...settings,plateFieldBoundary:e.target.value})}/></label><p>{isStudy135?'The independent field must contain the actual unchanged Study 135 letters; it does not resize its native study field.':isPolygonPlate?'Letter positions use the actual convex organizing polygon. No inscribed rectangular sampling field is used.':'The native generator currently samples a fitted rectangle inside this input field.'} This explicit compatibility limit is recorded with the result; the resulting letter-derived footprint can differ from both field and territory.</p>{(['platePreferredFeet','plateSpacingFeet','plateInsetFeet','setbackFeet','targetBuildingCoveragePercent'] as const).map(k=><label key={k} style={{display:'inline-block',margin:8}}>{{platePreferredFeet:'Native preferred letter size ft',plateSpacingFeet:'Native level spacing ft (12–15)',plateInsetFeet:'Native sampling inset ft',setbackFeet:'Territory / protection setback ft',targetBuildingCoveragePercent:'Coverage evaluation target %'}[k]}<input aria-label={'Design '+k} type='number' disabled={(isStudy135&&['platePreferredFeet','plateSpacingFeet','plateInsetFeet'].includes(k))||(isPolygonPlate&&k==='plateInsetFeet')} step={k==='plateSpacingFeet'?0.1:'any'} value={isStudy135&&k==='platePreferredFeet'?13:isStudy135&&k==='plateSpacingFeet'?15:isStudy135&&k==='plateInsetFeet'?0:settings[k]} onChange={e=>setSettings({...settings,[k]:Number(e.target.value)})}/></label>)}<p>13.5 ft is a selectable spacing, not a fixed rule. Each run checks cap headroom, native openings, support contacts, mesh intersections and territory containment. Unsupported combinations report their constraint. Planning disk: {diameter} ft diameter.</p></>:ruleBasis==='polygon-site-v1'?<p>Print-Contour places full-size letters along each height region. Their receiving edges form walls, floors and rotated terraces. The finished footprint and height are checked before the design is saved.</p>:<><label>Historical field-search preset<select disabled={ruleBasis!=='historical-study'} aria-label='Design distribution' value={settings.distribution} onChange={e=>setSettings({...settings,distribution:e.target.value,spatialExtentPercent:e.target.value==='compact'?25:e.target.value==='perimeter-oriented'?75:65})}><option value='compact'>Compact organization</option><option value='distributed-connected'>Distributed but connected organization</option><option value='perimeter-oriented'>Perimeter-oriented organization</option></select></label><p>Historical mode only: these are experimental domain-search presets around the same authentic field-perimeter rule. They change spatial extent, not letter shapes or rule semantics. Free-form site-perimeter tracing is unsupported. Connected architecture is accepted only if native Rule B passes its single-solid and terrace-threshold checks.</p>{(['targetBuildingCoveragePercent','spatialExtentPercent','heightFeet','setbackFeet','nativeFieldInsetFeet'] as const).map(k=><label key={k} style={{display:'inline-block',margin:8}}>{{targetBuildingCoveragePercent:'Target building coverage % (after B)',spatialExtentPercent:'Organizing-region extent budget %',heightFeet:'Historical Proto-Form height ft (not Site tier)',setbackFeet:'Boundary / protection setback ft',nativeFieldInsetFeet:'Native field inset ft'}[k]}<input aria-label={'Design '+k} type='number' disabled={ruleBasis!=='historical-study'} value={settings[k]} onChange={e=>setSettings({...settings,[k]:Number(e.target.value)})}/></label>)}<p>Existing planning clearance: {diameter} ft <strong>disk diameter</strong> feasibility screen, independently preserved—not a blanket setback. Zero disables this extra screen in Generate Design; Territory Studio still requires a positive diameter for subdivision. Native quantities are calculated from field/perimeter capacity; this mixed variant supports no independent count override. Native nominal sizes are 4 / 5 / 6 ft, fixed by the authenticated variant. Course spacing, seeds, heading and datum use the controls above. Letter setbacks [0, 1, 2, 0.5] ft and height-dependent lifts remain native; the editable field inset is a separate supported parameter.</p></>}<p>Coverage is measured only after B. No exact-40% constraint, letter scaling, descriptors or blending. All runs preserve original source and prior alternatives.</p></fieldset>}</details>}
 </>;
}
