'use client';
import {requestSiteWorker} from './workerClient';
import {useEffect,useState} from 'react';
import {importSite,type SiteInput} from './model';
import type {SiteDevelopmentProject} from '../siteDevelopment/types';
export const SITE_RULE_KEY='luv-experiment-site-rule-plans-v1';
export type HeightRecord={source:{zoneId:string;polygon:number[][];coordinates:SiteInput['coordinates']};regions:{id:string;role:'street'|'intermediate'|'water';heightFeet:20|40|60;contours?:number[][][];polygon:number[][]}[]};
export function readSiteRules(site:SiteInput,zoneId:string):HeightRecord|null {const zone=site.zones.find(z=>z.id===zoneId);if(!zone)return null;const source={zoneId,polygon:zone.polygon,coordinates:site.coordinates};const records=JSON.parse(localStorage.getItem(SITE_RULE_KEY)??'[]') as HeightRecord[];if(!Array.isArray(records))throw Error('Site-rule storage invalid; original record retained');return records.slice().reverse().find(r=>JSON.stringify(r.source)===JSON.stringify(source))??null;}
type Plan={status:string;blockers:string[];siteRules:{requestedTerritoryAreaFeet2:number;actualDomainAreaFeet2:number;unassignedAreaFeet2:number;overlapAreaFeet2:number;legacyZoneMaxHeightFeet:number|null;regions:{id:string;heightFeet:number;areaFeet2:number;contours:number[][][]}[]}};
export default function SiteRulePanel({site,zoneId,allocationPercent=100,territory,typologyId='linear-edge-gallery'}:{site:SiteInput|null;zoneId:string|null;allocationPercent?:number;territory?:unknown;typologyId?:string}){
 const [plan,setPlan]=useState<Plan|null>(null),[notice,setNotice]=useState(''),[revision,setRevision]=useState(0);const zone=site?.zones.find(z=>z.id===zoneId),signature=JSON.stringify({site,zoneId,allocationPercent,territory});
 useEffect(() => {
   // The importing panel already has the validated plan. Other tabs receive a storage event.
   const update = (event: StorageEvent) => {
     if (event.storageArea === localStorage && (event.key === SITE_RULE_KEY || event.key === null)) {
       setRevision(value => value + 1);
     }
   };
   window.addEventListener('storage', update);
   return () => window.removeEventListener('storage', update);
 }, []);
 async function validate(record?:HeightRecord|null){if(!site||!zoneId)throw Error('Select a Site polygon');const saved=record===undefined?readSiteRules(site,zoneId):record;const response=await requestSiteWorker('/experiment/site-polygon-morphogenesis/site-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({site,zoneId,allocationPercent,territory,heightRegions:saved?.regions??[],heightSource:saved?.source})});const result=await response.json();if(!response.ok)throw Error(result.error);return result as Plan;}
 useEffect(() => {
   let active = true;
   setPlan(null);
   setNotice('');
   if (!site || !zone) return;
   if (site.coordinates.unitAssumption !== 'confirmed') {
     setNotice('Confirm site units before checking the polygon area and height limits.');
     return;
   }
   validate().then(p => { if (active) setPlan(p); })
     .catch(e => { if (active) setNotice(String(e)); });
   return () => { active = false; };
 }, [signature, revision]);
 async function load(file?:File){if(!file)return;try{const record=JSON.parse(await file.text()) as HeightRecord,p=await validate(record);if(p.blockers.length)throw Error(p.blockers.join(' '));const raw=localStorage.getItem(SITE_RULE_KEY),old=JSON.parse(raw??'[]');if(!Array.isArray(old))throw Error('Existing site-rule records invalid; refusing overwrite');localStorage.setItem(SITE_RULE_KEY,JSON.stringify([...old,{...record,savedAt:new Date().toISOString()}]));setPlan(p);setNotice('Validated height regions appended to separate experimental storage. No saved geometry changed.');window.dispatchEvent(new Event('luv-site-rules'));}catch(e){setNotice(String(e))}}
 function template(){if(!site||!zone)return;const value={source:{zoneId:zone.id,polygon:zone.polygon,coordinates:site.coordinates},regions:[{id:'street-region',role:'street',heightFeet:60,polygon:[]},{id:'intermediate-region',role:'intermediate',heightFeet:40,polygon:[]},{id:'water-region',role:'water',heightFeet:20,polygon:[]}]};const u=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='site-height-boundaries-template.json';a.click();URL.revokeObjectURL(u)}
 return <section aria-label='Polygon Site rules' style={{border:'1px solid var(--line, #456)',padding:12,margin:'12px 0'}}><h3>Site rules · polygon territory and 20 / 40 / 60 ft heights</h3><p>{typologyId==='vertical-walls'?'Authentic Stepped A/B governs source-contoured walls, stepped terraces, transitions and directional openings. The explicit organizing field and Site territory remain separate.':typologyId==='inserted-plate'?'Authentic Plate A/B governs source-edge walls, inserted plates and the corner pier. The accepted adapter seats the horizontal L at the pier top. Site rules supply the territory and height; the organizing field remains independent.':'Print-Contour follows each region with running-bond letter courses. The November 25 rules generate walls, daylight returns and terraces from the letter edges.'}</p><p>{zone?.name??'Select a development polygon'} · allocation {allocationPercent}% of permitted territory, not perimeter length. Actual built coverage must be measured after authentic Rule B; assigning territory does not itself create architecture.</p>{plan&&<><p>Requested territory: {plan.siteRules.requestedTerritoryAreaFeet2.toFixed(3)} ft² · available domain: {plan.siteRules.actualDomainAreaFeet2.toFixed(3)} ft². Height-unassigned: {plan.siteRules.unassignedAreaFeet2.toFixed(3)} ft².</p><p>Street region: 60 ft · intermediate region: 40 ft · water region: 20 ft. Explicit user-provided boundaries only. Historical zone cap {plan.siteRules.legacyZoneMaxHeightFeet??'unspecified'} ft is recorded, not silently substituted for the new tier policy.</p>{plan.siteRules.regions.map(r=><p key={r.id}>{r.id}: {r.heightFeet} ft over {r.areaFeet2.toFixed(3)} ft²</p>)}{plan.blockers.map(b=><p key={b} role='status'>{b}</p>)}</>}<p>{typologyId==='vertical-walls'?'Controlled Stepped proof: explicit 60-ft regions and a supplied 40 × 40-ft rectangular sampling field. Full source and architecture containment is checked; irregular sampling remains deferred.':typologyId==='inserted-plate'?'Plate integration: explicit 60-ft regions only. Native rectangular sampling must fit inside your independent field. Unsupported height or geometry configurations are rejected; no letter distortion.':'Each buildable height region receives a separate gallery. Generation checks every letter and the finished shell against the assigned territory and height tier.'}</p><button type='button' disabled={!zone} onClick={template}>Download height-boundary template</button><label style={{marginLeft:12}}>Import supplied height boundaries<input aria-label='Import height boundaries' type='file' accept='.json' onChange={e=>void load(e.target.files?.[0])}/></label><p role='status'>{notice}</p></section>;
}
export function SiteRulesForProject({project,zoneId}:{project:SiteDevelopmentProject;zoneId:string|null}){const [site,setSite]=useState<SiteInput|null>(null);const raw=JSON.stringify(project);useEffect(()=>{let active=true;importSite(raw,'file').then(s=>{if(active)setSite(s)}).catch(()=>{if(active)setSite(null)});return()=>{active=false}},[raw]);return <SiteRulePanel site={site} zoneId={zoneId}/>}
