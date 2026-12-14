'use client';
import {useEffect,useMemo,useState,useDeferredValue,type ReactNode} from 'react';
import {useSiteOrientation} from '../polygonExperiment/OrientationScene';
import {DesignSiteSelector} from '../polygonExperiment/DesignPublication';
import {usePublished} from '../polygonExperiment/SharedAlternatives';
import {loadSavedArchitecture} from '../polygonExperiment/ArchitectureLayer';
import {savedClusterOffset} from '../polygonExperiment/savedClusterPlacement';
import {inheritedSiteConstraints, heightColors, type Inheritance} from './inheritance';
import {DescriptorRegister} from './DescriptorRegister';
import {LiveSiteComparison} from './LiveSiteComparison';
import {HeightReview} from './HeightReview';
import {developmentRecord,developmentStage} from './development';
import type {SiteDevelopmentProject} from '../siteDevelopment/types';

import AnalysisScene,{SectionDrawing,type Model,type Cut,type Component} from './AnalysisScene';
import ProductionTwo from './ProductionTwo';
import Refinement from './Refinement';
import dynamic from 'next/dynamic';
const Campus=dynamic(()=>import('./Campus'),{ssr:false});
const SourceDevelopment=dynamic(()=>import('./SourceDevelopment'),{ssr:false});
import ReferenceSite from './ReferenceSite';
import StudyLibrary from './StudyLibrary';
import {Findings,Priorities,fmt} from './Findings';
import {sections,modes,type Mode,profiles,globalPriorities,shortlist,distribution,priority,combinedFit,forumValue,order,translated,studyKey,validStudy,typeColors,typeNames,type Point3,type Cluster,type Field,type PlaneStudy} from './investigation';
import './articulation.css';
const programColors=[...profiles.map(p=>p.color),'#e4cc87','#65777b'];
const recoveryColors=['#78c8bd','#e4be88'];
const heat=['#788c90','#7ab1a4','#e5c784'];
const sectionModes:Mode[]=['Original typologies','Individual suitability','Program distribution','Recoverable floors','Original architecture','Existing and potential circulation','Candidate clusters','Section planes'];
const full=[0,1,2,3,4];
let surveyRequest:Promise<{clusters:Cluster[]}>|undefined;
function getSurvey(){
  if(!surveyRequest)surveyRequest=fetch('/architectural-articulation/survey.json').then(r=>{if(!r.ok)throw Error('Floor survey unavailable');return r.json();}).catch(e=>{surveyRequest=undefined;throw e;});
  return surveyRequest;
}
export default function Workspace({project,surface,context}:{project:SiteDevelopmentProject;surface?:number;context:ReactNode}){
 const projectRaw=useMemo(()=>JSON.stringify(project),[project]);
 useEffect(()=>{if(location.hash==='#architectural-articulation')document.getElementById('architectural-articulation')?.scrollIntoView();},[]);
 const orientation=useSiteOrientation(project.zones,projectRaw),pub=usePublished();
 const [models,setModels]=useState<Model[]>([]),[loadError,setLoadError]=useState(''),[busy,setBusy]=useState(false);
 const [constraints,setConstraints]=useState<Inheritance[]>([]),[heightOn,setHeightOn]=useState(false),[constraintError,setConstraintError]=useState('');
 useEffect(()=>{let live=true;inheritedSiteConstraints().then(value=>{if(live)setConstraints(value.clusters);}).catch(e=>{if(live)setConstraintError(String(e));});return()=>{live=false;};},[]);
 const recordsKey=JSON.stringify(orientation.records.map(r=>[r.id,r.geometryHash,orientation.view.placement==='saved-clusters'||orientation.view.siteGroup?.some(s=>s.id===r.id&&s.direct)]));
 useEffect(()=>{
   let active=true;setBusy(true);setModels([]);setLoadError('');
   (async()=>{const {clusters}=await getSurvey(),next:Model[]=[],missing:string[]=[];
     for(const r of orientation.records){
       const c=clusters.find(s=>s.id===r.id&&s.orientationHash===r.geometryHash);
       if(!c){missing.push(r.id.slice(0,8));continue;}
       const saved=await loadSavedArchitecture(r.id);if(!active)return;
       if(saved.geometryHash!==c.hash){missing.push(r.id.slice(0,8));continue;}
       const direct=orientation.view.placement==='saved-clusters'||orientation.view.siteGroup?.some(s=>s.id===r.id&&s.direct);
       next.push({c,parts:saved.components as Component[],offset:direct?savedClusterOffset(r,project,surface):[0,0,0]});
     }
     if(active){setModels(next);setLoadError(missing.length?'Survey unavailable for selected revision '+missing.join(', '):'');}
   })().catch(e=>{if(active)setLoadError(String(e));}).finally(()=>{if(active)setBusy(false);});
   return()=>{active=false;};
 },[recordsKey,projectRaw,surface]);
 const [review,setReview]=useState('');
 useEffect(()=>{setReview(new URLSearchParams(location.search).get('review')??'');},[]);
 const [page,setPage]=useState(2),[mode,setMode]=useState<Mode>('Program distribution'),[scale,setScale]=useState('Whole development');
 const [sectors,setSectors]=useState<number[]>(full),[condition,setCondition]=useState('All'),[aggregation,setAggregation]=useState('both');
 const [selectedId,setSelectedId]=useState(''),[selectedPart,setSelectedPart]=useState(''),[isolate,setIsolate]=useState(false),[plan,setPlan]=useState(false),[siteOn,setSiteOn]=useState(false);
 const [plane,setPlane]=useState<Cut|null>(null),[studies,setStudies]=useState<PlaneStudy[]>([]),[notice,setNotice]=useState('');
 const [title,setTitle]=useState(''),[restoredId,setRestoredId]=useState('');
 useEffect(()=>{try{const data:unknown=JSON.parse(localStorage.getItem(studyKey)??'[]');if(!Array.isArray(data)||!data.every(validStudy))throw Error();setStudies(data);}catch{setNotice('Stored section alternatives could not be read. Existing records have been retained.');}},[]);
 const originalFrame=mode==='Inherited height regions'||heightOn;
 const activeModels=useMemo(()=>models.filter(m=>aggregation==='both'||m.c.id===aggregation).map(m=>originalFrame?{...m,offset:[0,0,0] as Point3}:m),[models,aggregation,originalFrame]);
 const inherited=useMemo(()=>constraints.filter(s=>activeModels.some(m=>s.id===m.c.id&&s.geometryHash===m.c.hash&&s.zoneId===m.c.zoneId)),[constraints,activeModels]);
 const checks=inherited.map(s=>s.name+' · '+s.faces.toLocaleString()+' original faces checked against the archived street, intermediate and waterfront contours. '+s.bands.reduce((n,b)=>n+b.highFaces,0)+' faces exceed their applicable cap.');
 const all=useMemo(()=>activeModels.flatMap(({c})=>c.regions.map(r=>({r,c}))),[activeModels]);
 const fields=useMemo(()=>all.filter(f=>condition==='All'||f.r.condition===condition),[all,condition]);
 const assign=useMemo(()=>distribution(models.flatMap(({c})=>c.regions.map(r=>({r,c})))),[models]),candidates=useMemo(()=>shortlist(fields),[fields]);
 const ranked=useMemo(()=>priority(fields,sectors,scale==='Whole development'),[fields,sectors,scale]);
 const selected=fields.find(f=>f.r.id===selectedId)??(page===6||page===7?candidates[0]:ranked[0])??null;
 const source=inherited.find(s=>s.id===selected?.c.id);
 const developmentSector=(f:Field)=>scale==='Whole development'?(f.r.id==='N001'?5:(assign.get(f.r.id)??6)):sectors[0];
 const operation=useMemo(()=>selected&&source?developmentRecord(selected,source,developmentSector(selected)):null,[selected,source,scale,sectors,assign]);

 useEffect(()=>{if(new URLSearchParams(location.search).get('review')==='heights'){setPage(4);setMode('Inherited height regions');}},[]);
 const world=(f:Field)=>translated(f.r.center,activeModels.find(m=>m.c.id===f.c.id)!.offset);
 const pose=selected?world(selected):null;
 const defaultPlane=useMemo(()=>pose&&selected?{center:pose,angle:selected.r.angle,clip:0,reverse:false}:null,[selected?.r.id,pose?.join('/')]);
 const cut=plane??defaultPlane,deferredCut=useDeferredValue(cut);
 function pick(f:Field,section=false){setSelectedId(f.r.id);setSelectedPart('');setPlane(null);setRestoredId('');if(section){setMode('Section planes');setPage(7);setIsolate(true);}}
 function changePage(i:number){setPage(i);setMode(sectionModes[i]);setSelectedPart('');if(i===6||i===7){setSelectedId(candidates[0]?.r.id??'');setPlane(null);} }
 function changeSelection(){setPlane(null);setSelectedPart('');setRestoredId('');}
 function changeScale(s:string){setScale(s);setSectors(s==='Individual business'?[sectors[0]]:s==='Whole development'?full:sectors);setMode(s==='Individual business'?'Individual suitability':'Combined suitability');changeSelection();}
 function save(){if(!selected||!cut)return;
   try{const list:unknown=JSON.parse(localStorage.getItem(studyKey)??'[]');if(!Array.isArray(list)||!list.every(validStudy))throw Error('Existing section storage is unreadable');
     const item:PlaneStudy={id:crypto.randomUUID(),title:title.trim()||selected.r.id+' · '+cut.angle+'°',candidate:selected.r.id,source:selected.c.id,hash:selected.c.hash,aggregation,originalFrame,contextSources:activeModels.map(m=>({id:m.c.id,hash:m.c.hash})),...cut,isolate,plan};
     const next=[item,...list];localStorage.setItem(studyKey,JSON.stringify(next));setStudies(next);setRestoredId(item.id);setNotice('Section alternative saved at its world coordinates.');}
   catch(e){setNotice(String(e));}
 }
 function restore(id:string){const s=studies.find(v=>v.id===id);if(!s)return;const m=models.find(m=>m.c.id===s.source&&m.c.hash===s.hash);
   if(!m||!m.c.regions.some(r=>r.id===s.candidate)){setNotice('Select the matching saved cluster revision to restore this section.');return;}
   if(s.contextSources?.some(v=>!models.some(m=>m.c.id===v.id&&m.c.hash===v.hash))){setNotice('Enable the saved context clusters to restore this section.');return;}
   setAggregation(s.aggregation??m.c.id);setCondition('All');setSelectedId(s.candidate);setPlane({center:s.center,angle:s.angle,clip:s.clip,reverse:s.reverse});
   setMode('Section planes');setPage(7);setHeightOn(s.originalFrame??false);setPlan(s.plan);setIsolate(s.isolate);setTitle(s.title);setRestoredId(id);setNotice('Restored '+s.title);
 }
 const links=useMemo(()=>{
   const gateways=activeModels.flatMap(({c})=>order(all.filter(f=>f.c===c&&f.r.covered&&f.r.center[1]-c.datum<5),forumValue).slice(0,1));
   const points=(f:Field)=>translated(world(f),[0,2,0]);const result:Point3[][]=[];
   if(gateways.length===2)result.push(gateways.map(points));
   for(const gate of gateways){
     const next=order(all.filter(f=>f.c===gate.c&&f.r!==gate.r&&Math.abs(f.r.center[1]-gate.r.center[1])<1&&f.r.nearby.length>=2),f=>-Math.hypot(f.r.center[0]-gate.r.center[0],f.r.center[2]-gate.r.center[2]))[0];
     if(next)result.push([points(gate),points(next)]);
   }return result;
 },[all,activeModels]);
 const color=(f:Field)=>{if(mode==='Required modifications')return programColors[developmentSector(f)];if(mode==='Development potential'){const stage=developmentStage(f,developmentSector(f));return stage==='Further floor investigation'?'#778386':stage==='Exterior opportunity'?'#72b5cb':stage==='Test existing floor'?'#8cb6a2':'#d49d71';}if(mode==='Original typologies')return typeColors[f.r.typology];if(mode==='Program distribution')return programColors[assign.get(f.r.id)??6];
   if(mode==='Individual suitability'||mode==='Combined suitability'){const list=mode==='Individual suitability'?[sectors[0]]:sectors;const fit=combinedFit(f,list,mode==='Combined suitability'&&scale==='Whole development');return heat[fit<.45?0:fit<.7?1:2];}
   if(mode==='Candidate clusters')return candidates.some(k=>k.r===f.r)?'#e8ba73':'#50676a';
   return recoveryColors[f.r.covered?0:1];};
 const legend=mode==='Inherited height regions'?Object.entries(heightColors).map(([role,color])=>[role,color]):mode==='Required modifications'?['Controlled lab partitions','Secure meeting node','Connected work floors','Clear-span bay','Layered studio','Shared forum and thresholds','Further floor investigation'].map((label,i)=>[label,programColors[i]]):mode==='Development potential'?[['Test existing floor','#8cb6a2'],['Interior reconstruction study','#d49d71'],['Exterior opportunity','#72b5cb'],['Further floor investigation','#778386']]:mode==='Original typologies'?activeModels.flatMap(m=>m.c.typologies).filter((x,i,a)=>a.findIndex(v=>v.id===x.id)===i).map(t=>[t.name,typeColors[t.id]]):
 mode==='Program distribution'?[...profiles.map(p=>p.short),'Shared','Unassigned'].map((n,i)=>[n,programColors[i]]):
 mode.includes('suitability')?['Below 0.45','0.45–0.69','0.70 and above'].map((n,i)=>[n,heat[i]]):mode==='Candidate clusters'?[['Ranked candidate','#e8ba73'],['Other field','#50676a']]:
 mode==='Section planes'?[['Section plane','#f9b57e'],['Original architecture','#d4d3c8']]:mode==='Original architecture'?[['Original architecture','#d4d3c8']]:
 [['Sheltered floor',recoveryColors[0]],['Open terrace',recoveryColors[1]],...(mode==='Existing and potential circulation'?[['Chest-clear local path','#eafaf7'],['Proposed link','#ffc469']]:[])];
 const values=scale==='Whole development'?globalPriorities:globalPriorities.map((_,i)=>sectors.reduce((s,k)=>s+profiles[k].values[i],0)/sectors.length);
 const current={page,fields,selected,shortlist:candidates,program:assign,pick,checks};
 return <div id="architectural-articulation" className="aa"><header className="aa-head"><div><span className="aa-kicker">Miami waterfront / {review==='b1'?'Production 3.2 Stage B1':review==='landscape'?'Production 3.2 Stage A':review==='coordination'?'Production 3.1':review==='resolution'?'Production 3':review==='detail'?'Production 2B.3':review==='interiors'?'Production 2B.2':review==='source'?'Production 2B.1':review==='campus'?'Production 2B':review==='refinement'?'Production 2A.1':review==='development'?'Production 2A':'Production 1A'}</span><h2>The Interface</h2><p>Miami Innovation Exchange</p></div><div>{models.length} saved aggregation{models.length===1?'':'s'}<br/><strong>{fmt(all.reduce((s,f)=>s+f.r.area,0))} ft²</strong> sampled floor</div></header>
 <DesignSiteSelector designs={pub.designs??[]} view={orientation.view}/>
 {constraintError&&<p role="alert">{constraintError}</p>}{loadError&&<p role="alert">{loadError}</p>}
 <nav aria-label="Articulation workspace" className="aa-tools">{[['Architectural investigation',''],['Developed interiors','development'],['Descriptor-driven interiors','refinement'],['Architecture and landscape','campus'],['Source geometry development','source'],['Client interiors and gardens','interiors'],['Interior detailing and rendering','detail'],['Schematic architecture and three studies','resolution'],['Coordinated architecture · 3.1','coordination'],['Inter-cluster landscape · 3.2 Stage A','landscape'],['Circulation and cores · B1','b1']].map(([name,value])=><button type="button" key={name} aria-pressed={(review==='heights'?'':review)===value} onClick={()=>{setReview(value);const url=new URL(location.href);if(value)url.searchParams.set('review',value);else url.searchParams.delete('review');url.searchParams.delete('study');history.replaceState(null,'',url);}}>{name}</button>)}</nav>
 {review==='interiors'||review==='source'||review==='detail'||review==='resolution'||review==='coordination'||review==='landscape'||review==='b1'?<SourceDevelopment b1={review==='b1'} stageA={review==='landscape'} coordination={review==='coordination'||review==='landscape'||review==='b1'} resolution={review==='resolution'||review==='coordination'||review==='landscape'||review==='b1'} key={review} interiors={review!=='source'} detail={review==='detail'}/>:review==='campus'?<Campus models={models}/>:review==='refinement'?<Refinement models={models} limits={constraints}/>:review==='development'?<ProductionTwo models={models} limits={constraints}/>:<div className="aa-layout"><aside><h3>Investigation</h3><nav aria-label="Architectural investigation">{sections.map((s,i)=><button key={s} aria-current={page===i?'page':undefined} onClick={()=>changePage(i)}>{s}</button>)}</nav>
 <div className="aa-filters"><label>Site aggregation<select value={aggregation} onChange={e=>{setAggregation(e.target.value);changeSelection();}}><option value="both">Combined site development</option>{models.map(m=><option key={m.c.id} value={m.c.id}>{m.c.name} · {m.c.id.slice(0,8)}</option>)}</select></label>
 <label>Evaluation scale<select value={scale} onChange={e=>changeScale(e.target.value)}>{['Individual business','Hybrid cluster','Whole development'].map(s=><option key={s}>{s}</option>)}</select></label>
 <fieldset><legend>Business sectors</legend>{profiles.map((p,i)=><label key={p.name}><input type={scale==='Individual business'?'radio':'checkbox'} name="aa-sectors" checked={sectors.includes(i)} disabled={scale==='Whole development'} onChange={()=>{if(scale==='Individual business')setSectors([i]);else if(!sectors.includes(i))setSectors([...sectors,i]);else if(sectors.length>1)setSectors(sectors.filter(k=>k!==i));}}/>{p.short}</label>)}</fieldset>
 <label>Positional condition<select value={condition} onChange={e=>{setCondition(e.target.value);changeSelection();}}>{['All','Corner','Edge','Internal'].map(s=><option key={s}>{s}</option>)}</select></label></div></aside>
 <main><h3>{sections[page]}</h3><div className="aa-tools"><label>3D display<select value={mode} onChange={e=>setMode(e.target.value as Mode)}>{modes.map(s=><option key={s}>{s}</option>)}</select></label>
 <button aria-pressed={plan} onClick={()=>setPlan(!plan)}>{plan?'Show axonometric':'Show plan'}</button><label><input type="checkbox" checked={isolate} onChange={e=>setIsolate(e.target.checked)}/>Isolate field</label>
 <label><input type="checkbox" checked={heightOn||mode==='Inherited height regions'} onChange={e=>{setHeightOn(e.target.checked);if(!e.target.checked&&mode==='Inherited height regions')setMode('Original architecture');}}/>Original height regions</label>
 <label><input type="checkbox" checked={siteOn} onChange={e=>{setSiteOn(e.target.checked);}}/>Site model</label></div>
 {originalFrame&&<p>Original saved site frame · regional contours at their maximum elevations</p>}
 <div className="aa-view">{activeModels.length?<AnalysisScene models={activeModels} heights={heightOn||mode==='Inherited height regions'?inherited:[]} fields={fields} mode={mode} paint={color} selected={selected} onPick={r=>{const f=fields.find(f=>f.r.id===r.id);if(f)pick(f);}} onPart={(m,p)=>{const f=fields.find(f=>f.c===m.c&&f.r.sources.includes(p.id));if(f)pick(f);setSelectedPart(p.id+' · '+p.sources.length+' source letters'+(f?'':' · no measured floor field on this component'));}} cut={cut} plan={plan} isolate={isolate} context={siteOn?((originalFrame?null:context)??<ReferenceSite scale={activeModels[0].c.scale} onError={setNotice}/>):null} candidates={candidates} links={links}/>:
 <p role="status">{busy?'Reading saved architecture…':models.length?'Enable the selected aggregation under Saved cluster forms.':'Choose Restore approved Miami clusters under Saved cluster forms to begin.'}</p>}</div>
 <div className="aa-legend">{legend.map(([n,col])=><span key={n}><i style={{backgroundColor:col}}/>{n}</span>)}</div>{selectedPart&&<p role="status">{selectedPart}</p>}
 {fields.length>0&&<div className="aa-selection"><label>Inspect field<select value={selected?.r.id??''} onChange={e=>{const f=fields.find(f=>f.r.id===e.target.value);if(f)pick(f);}}>{ranked.map(({r,c})=><option key={r.id} value={r.id}>{r.id} · {c.name.split(' ')[0]} · {typeNames[r.typology]} · {fmt(r.area)} ft²</option>)}</select></label>{selected&&<p>{selected.r.condition} · World X, Y, Z {world(selected).map(n=>n.toFixed(2)).join(', ')} ft</p>}</div>}
 {mode==='Section planes'&&selected&&cut&&<div className="aa-cut"><h4>Section through {selected.r.id}</h4><div className="aa-tools">{(['X','Y','Z'] as const).map((s,i)=><label key={s}>World {s} (ft)<input type="number" step=".25" value={Number(cut.center[i].toFixed(3))} onChange={e=>{if(Number.isFinite(e.target.valueAsNumber)){const center:Point3=[...cut.center];center[i]=e.target.valueAsNumber;setPlane({...cut,center});}}}/></label>)}
 <label>Normal angle (°)<input type="number" value={cut.angle} onChange={e=>Number.isFinite(e.target.valueAsNumber)&&setPlane({...cut,angle:e.target.valueAsNumber})}/></label><label>Clip offset (ft)<input type="number" step=".5" value={cut.clip} onChange={e=>Number.isFinite(e.target.valueAsNumber)&&setPlane({...cut,clip:e.target.valueAsNumber})}/></label><button aria-pressed={cut.reverse} onClick={()=>setPlane({...cut,reverse:!cut.reverse})}>Reverse view</button></div>
 {deferredCut&&<SectionDrawing models={activeModels} cut={deferredCut}/>}<div className="aa-tools"><label>Alternative name<input value={title} placeholder={selected.r.id+' section'} onChange={e=>setTitle(e.target.value)}/></label><button onClick={save}>Save section alternative</button></div></div>}
 {(studies.length>0||page===7)&&<label>Saved section alternatives<select value={restoredId} onChange={e=>restore(e.target.value)}><option value="">Choose a saved section</option>{studies.map(s=><option value={s.id} key={s.id}>{s.title} · {s.source.slice(0,8)}</option>)}</select></label>}{notice&&<p role="status">{notice}</p>}
 {page===0&&<><h4>{scale==='Whole development'?'Proposed whole-development priorities':sectors.map(i=>profiles[i].short).join(' + ')}</h4><Priorities values={values} name={scale}/></>}
 <Findings {...current}/>
 {page===4&&<LiveSiteComparison project={project} models={models}/>}
 {page===0&&<DescriptorRegister/>}
 {(page===4||mode==='Inherited height regions')&&<HeightReview sources={inherited} selected={selected}/>}
 {(mode==='Development potential'||mode==='Required modifications'||page===6)&&operation&&<article className="aa-details"><h3>{operation.region} · {operation.objective}</h3><p>{operation.sector} · {operation.phase1aAssessment}. Architectural hypothesis.</p><p>{operation.specificTest}</p><p><strong>Remove or open</strong> · {operation.subtractive}</p><p><strong>Add</strong> · {operation.additive}</p><p><strong>Protect</strong> · {operation.protectedCharacteristics.join('. ')}</p><p>{operation.prerequisites}</p><p>{operation.validateAfter[0]}</p>{scale==='Hybrid cluster'&&sectors.length>1&&<details><summary>Other selected business requirements</summary>{sectors.slice(1).map(i=><p key={i}>{profiles[i].name} · {developmentStage(selected!,i)}. {profiles[i].gate}</p>)}</details>}</article>}
 <p><a href="/architectural-articulation/production-1a.html" target="_blank" rel="noreferrer">Production 1A report and study records</a></p>
 <StudyLibrary sources={models.map(m=>({id:m.c.id,hash:m.c.hash}))} view={{page,mode,scale,sectors,condition,aggregation,selectedId:selected?.r.id??'',isolate,plan,siteOn,heightOn}} onLoad={v=>{
   setPage(v.page);setMode(v.mode);setScale(v.scale);setSectors(v.sectors);setCondition(v.condition);
   setAggregation(v.aggregation);setSelectedId(v.selectedId);setIsolate(v.isolate);setPlan(v.plan);setSiteOn(v.siteOn);setHeightOn(v.heightOn??false);changeSelection();
 }}/>
 </main></div>}</div>;
}
