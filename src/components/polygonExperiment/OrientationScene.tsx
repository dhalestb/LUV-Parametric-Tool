'use client';
import {useEffect,useMemo,useState} from 'react';
import {ArchitectureGeometry,loadSavedArchitecture,useArchitecture} from './ArchitectureLayer';
import {useArchitecturalDisplay} from './architecturalDisplay';
import {Line} from '@react-three/drei';
import * as THREE from 'three';
import {importSite} from './model';
import type {SiteInput} from './model';
import {visibilityStatus} from './orientationPresentation';
import {LETTER_COLORS} from '../letterGeometry3d';
import {readSiteSelection,readOrientation,selectionDefault,type OrientationResult,type OrientationSelection} from './orientationStore';
function LetterMesh({component,sectionPlane}:{component:OrientationResult['components'][number];sectionPlane?:THREE.Plane}){const g=useMemo(()=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(component.mesh.positions,3));g.setIndex(component.mesh.indices);g.computeVertexNormals();return g;},[component]);useEffect(()=>()=>g.dispose(),[g]);return <mesh name={component.id} geometry={g}><meshStandardMaterial clippingPlanes={sectionPlane?[sectionPlane]:[]} side={sectionPlane?THREE.DoubleSide:THREE.FrontSide} color={LETTER_COLORS[component.letter]}/></mesh>;}
export function OrientationGeometry({result,view,sectionPlane}:{result:OrientationResult;view:OrientationSelection;sectionPlane?:THREE.Plane}){const display=useArchitecturalDisplay(),z=result.site.zones.find(z=>z.id===result.zoneId);return <group name={'Rule-A-'+result.id}><ArchitectureGeometry orientation={result} sectionPlane={sectionPlane}/>{display.letters&&result.components.map(c=><LetterMesh key={c.id} component={c} sectionPlane={sectionPlane}/>)}{view.organizing&&<>{result.layers.map(l=><Line key={l.level} points={[...l.world,l.world[0]]} color='#D6AD4F' lineWidth={1}/>)}{result.organizingEdges.map(e=><Line key={e.id} points={e.points} color='#9BD5E4' lineWidth={2}/>)}</>}{view.boundaries&&z&&<><Line points={[...z.polygon,z.polygon[0]].map(p=>[p[0],result.parameters.datum,p[1]])} color='#9BD5E4' lineWidth={2}/>{[...result.site.exclusions.map(e=>e.polygon),...z.holes].map((r,i)=><Line key={i} points={[...r,r[0]].map(p=>[p[0],result.parameters.datum+.02,p[1]])} color='#D6AD4F' lineWidth={3}/>)}</>}</group>;}
export function useSiteOrientation(zones:{id:string;polygon:[number,number][]}[],sourceRaw:string){
 const [view,setView]=useState<OrientationSelection>(selectionDefault),[records,setRecords]=useState<OrientationResult[]>([]);
 const display=useArchitecturalDisplay();
 const [meshErrors,setMeshErrors]=useState<Record<string,string>>({});
 const [site,setSite]=useState<SiteInput|null>(null),[loadedSource,setLoadedSource]=useState(''),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
   let sequence=0,lastLoadKey='';
   async function load(){
     let n=sequence;
     try{
       const next=readSiteSelection();
       setView(next);
       const ids=next.siteGroup?.length?next.siteGroup.map(s=>s.id).sort():next.id?[next.id]:[];
       const needsSource=next.placement!=='saved-clusters'&&(!next.siteGroup?.length||next.siteGroup.some(item=>!item.direct));
       const key=JSON.stringify([ids,needsSource,!!next.siteGroup?.length]);
       if(key===lastLoadKey)return;
       lastLoadKey=key;n=++sequence;setLoading(true);
       let sourceError='';
       const [saved,source]=await Promise.all([Promise.all(ids.map(readOrientation)),
         needsSource?importSite(sourceRaw,'file').catch(e=>{sourceError=String(e);return null;}):null]);
       if(n!==sequence)return;
       const errors:Record<string,string>={};
       if(next.siteGroup?.length&&display.architecture){
         await Promise.all(saved.map(async record=>{
           if(!record)return;
           try{
             const mesh=await loadSavedArchitecture(record.id);
             if(mesh.parentGeometryHash!==record.geometryHash||mesh.parentOrientationId!==record.id||!mesh.architecture.indices.length)
               throw Error('Saved architectural mesh does not match its source.');
           }catch(e){errors[record.id]=String(e);}
         }));
       }
       if(n!==sequence)return;
       setMeshErrors(errors);setRecords(saved.filter((r):r is OrientationResult=>!!r));setSite(source);setLoadedSource(sourceRaw);setError(sourceError);
      }catch(e){
       if(n===sequence){lastLoadKey='';setRecords([]);setSite(null);setLoadedSource(sourceRaw);setError('Cannot read saved orientation or Site source. '+String(e));setLoading(false);}
     }
     if(n===sequence)setLoading(false);
   }
   void load();window.addEventListener('storage',load);window.addEventListener('luv-orientation-change',load);
   return()=>{sequence++;window.removeEventListener('storage',load);window.removeEventListener('luv-orientation-change',load);};
 },[sourceRaw,display.architecture]);
 const single=records.find(r=>r.id===view.id),architecture=useArchitecture(single);
 const effectiveView={...view,letters:display.letters},pending=loading||loadedSource!==sourceRaw;
 if(view.siteGroup?.length){
   const visible:OrientationResult[]=[],framingRecords:OrientationResult[]=[],reasons:string[]=[];
   for(const item of view.siteGroup){
     const r=records.find(r=>r.id===item.id&&r.geometryHash===item.hash&&r.zoneId===item.zoneId);
     const direct=item.direct||view.placement==='saved-clusters';
     const status=visibilityStatus({...effectiveView,siteVisible:true,id:item.id,placement:direct?'saved-clusters':undefined},r,zones,site,pending,direct?'':error,display.architecture);
     if(r&&status.visible)framingRecords.push(r);
     if(item.hidden||!view.siteVisible)continue;
     if(!status.visible||!r)reasons.push(status.message);
     else if(display.architecture&&meshErrors[item.id]&&(direct||!display.letters))reasons.push(r.typologyName+' · '+meshErrors[item.id]);
     else {visible.push(r);if(display.architecture&&meshErrors[item.id])reasons.push(meshErrors[item.id]);}
   }
   return {records:visible,framingRecords,view:effectiveView,grouped:true,message:pending?'Loading selected designs…':
     'Combined site selection · '+visible.length+' of '+view.siteGroup.length+' designs visible. '+
     (visible.length&&(view.placement==='saved-clusters'||view.siteGroup.some(item=>item.direct&&!item.hidden))?'Saved placement preview. Current site constraints have not been checked. ':'')+[...new Set(reasons)].join(' ')};
 }
 const status=visibilityStatus(effectiveView,single,zones,site,pending,error,!!architecture.result&&architecture.visible);
 const unavailable=single&&display.architecture&&!architecture.result?' Rule B: '+(architecture.loading?'loading saved geometry.':architecture.error||'unavailable.'):'';
 return {records:status.visible&&single?[single]:[],framingRecords:[],view:effectiveView,grouped:false,message:status.message+unavailable};
}
