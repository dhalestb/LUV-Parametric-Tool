import {restoreGeometryRecord} from './restoreGeometryRecord';
import type {SiteInput} from './model';
export type OrientationResult={createdAt?:string;version:1;id:string;kind:'orientation-only';typologyId?:string;typologyName?:string;site:SiteInput;zoneId:string;geometryHash:string;counts:{L:number;U:number;V:number};parameters:{recipe:string;seed:number;spacing:number;heading:number;datum:number;field:{width:number;depth:number;height:number}};frame:{center:[number,number];angle:number;corners:[number,number][]};components:{id:string;letter:'L'|'U'|'V';nominalSizeFeet:number;mesh:{positions:number[];indices:number[]}}[];layers:{level:number;world:[number,number,number][]}[];organizingEdges:{id:string;points:[number,number,number][]}[];validation:{outsideArea:number;maxElevationError:number;triangles:number;attempts:number;grossArea:number;permittedArea:number;protectedArea:number;milliseconds:number};limitations:string[];provenance:{entry:string;ruleInfluence?:unknown;B:{executed:false}}};
export const ORIENTATION_KEY='luv-experiment-orientation-selection-v1';
export type SiteClusterEntry={id:string;hash:string;zoneId:string;hidden?:boolean;direct?:boolean};
export type OrientationSelection={placement?:'saved-clusters';siteGroup?:SiteClusterEntry[];id:string|null;letters:boolean;organizing:boolean;boundaries:boolean;siteVisible:boolean};
export const selectionDefault:OrientationSelection={id:null,letters:true,organizing:true,boundaries:true,siteVisible:false};
export function savedClusterSelection(records:Pick<OrientationResult,'id'|'zoneId'|'geometryHash'>[]):OrientationSelection {
  return {...selectionDefault,placement:'saved-clusters',siteVisible:true,organizing:false,boundaries:false,
    siteGroup:records.map(r=>({id:r.id,zoneId:r.zoneId,hash:r.geometryHash}))};
}

export function selectSiteClusterForm(view:OrientationSelection, form:SiteClusterEntry, visible:boolean):OrientationSelection {
  const group=view.siteGroup??[];
  const next=group.filter(item=>item.zoneId!==form.zoneId)
    .map(item=>view.siteVisible?item:{...item,hidden:true});
  next.push({...form,direct:true,hidden:!visible});
  return {...(group.length?view:{...selectionDefault,placement:'saved-clusters' as const,organizing:false,boundaries:false}),
    id:null,siteVisible:true,siteGroup:next};
}
function db():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const r=indexedDB.open('luv-experiment-orientations-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('results',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
export async function restoreOrientation(result: OrientationResult) {
  await restoreGeometryRecord(await db(), 'results', result.id, result, existing =>
    existing.geometryHash === result.geometryHash && existing.zoneId === result.zoneId);
}
export async function saveOrientation(result:OrientationResult){const d=await db();try{await new Promise<void>((resolve,reject)=>{const t=d.transaction('results','readwrite');t.objectStore('results').put(result);t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});}finally{d.close();}}
export async function removeAllocatedOrientations(ids:string[]){
  const database=await db();
  try{await new Promise<void>((resolve,reject)=>{
    const tx=database.transaction('results','readwrite');
    for(const id of ids)tx.objectStore('results').delete(id);
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
  });}finally{database.close();}
}

export async function readOrientation(id:string):Promise<OrientationResult|undefined>{const d=await db();try{return await new Promise((resolve,reject)=>{const r=d.transaction('results').objectStore('results').get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}finally{d.close();}}
export async function listOrientations():Promise<OrientationResult[]>{const d=await db();try{return await new Promise((resolve,reject)=>{const r=d.transaction('results').objectStore('results').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}finally{d.close();}}
export function readSelection():OrientationSelection{const s=localStorage.getItem(ORIENTATION_KEY);return s?{...selectionDefault,...JSON.parse(s)}:selectionDefault;}
export function writeSelection(s:OrientationSelection){localStorage.setItem(ORIENTATION_KEY,JSON.stringify(s));window.dispatchEvent(new Event('luv-orientation-change'));}

export const SITE_ORIENTATION_KEY='luv-experiment-site-orientation-selection-v1';
export function readSiteSelection():OrientationSelection{const raw=localStorage.getItem(SITE_ORIENTATION_KEY);return raw?{...selectionDefault,...JSON.parse(raw)}:readSelection();}
export function writeSiteSelection(value:OrientationSelection){localStorage.setItem(SITE_ORIENTATION_KEY,JSON.stringify(value));window.dispatchEvent(new Event('luv-orientation-change'));}
export function ensureSiteSelection(){if(!localStorage.getItem(SITE_ORIENTATION_KEY))writeSiteSelection(readSelection());}
