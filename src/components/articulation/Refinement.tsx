'use client';
import {useState,useEffect,useMemo} from 'react';
import {elementColors,readVersion,type StudyGeometry,type FloorResult} from './productionTwoData';
import PhysicalStudyScene,{views,type StudyView} from './PhysicalStudyScene';
import {profiles,globalPriorities} from './investigation';
import type {Model} from './AnalysisScene';
import type {Inheritance} from './inheritance';
import CentralizedVerification from '../evaluations-v50e47fa/CentralizedVerification';
import type {ImportedObj} from '../lattice/types';
import {assemble,reviewMesh,loadReviewTopology,loadGathering,type GatheringProposals,type ReviewTopology,root,type Entry,type Revision} from './refinementData';
import {Comparisons,Evidence,fmt} from './RefinementEvidence';
import RefinementLocator from './RefinementLocator';
const names:Record<string,string>={original:'Original source',baseline:'Production 2A',occupation:'More upper occupation',openness:'More open volume',feedback:'Measured refinement',sightlines:'Opposing studio loggias'};
const allRoles=Object.keys(elementColors);
function Review({geometry,study,id,original,topology,proposal}:{geometry:StudyGeometry;study:Entry['study'];id:string;original:boolean;topology:ReviewTopology;proposal:GatheringProposals[string]}){
 const [objects,setObjects]=useState<ImportedObj[]>(),[error,setError]=useState(''),[candidate,setCandidate]=useState(false),[message,setMessage]=useState('');
 return <section><h3>Centralized architectural review</h3><p>Inspect gathering boundaries, occupied floor areas, independent approaches and reachable regions. Confirmation is an architectural decision for each floor.</p>
 <div className="aa-tools"><label>Review method <select value={candidate?'candidate':'published'} onChange={e=>{setCandidate(e.target.value==='candidate');setMessage('');}}><option value="published">Published architectural review</option><option value="candidate">Experimental floor-mean review</option></select></label>
 {!objects&&<button onClick={()=>{try{setObjects([reviewMesh(geometry,study,id,original,topology)]);}catch(e){setError(String(e));}}}>Prepare gathering review</button>}</div>
 {objects&&<CentralizedVerification key={String(candidate)} initialPublished={proposal} meshes={objects} unit="feet" upAxisMode="y" refined={candidate} onApply={(_,d)=>{setMessage(d.available?'Reviewed Centralized grade '+fmt(d.absoluteScore):d.unavailableReason??'Floor confirmation pending.');return true;}}/>}
 {(error||message)&&<p role="status">{error||message}</p>}</section>;
}
export default function Refinement({models,limits}:{models:Model[];limits:Inheritance[]}){
 const [entries,setEntries]=useState<Entry[]>([]),[selected,select]=useState(''),[choice,choose]=useState(''),[pair,setPair]=useState<{entry:Entry;rev:Revision;base:StudyGeometry;topology:ReviewTopology;gathering:GatheringProposals}>(),[error,setError]=useState('');
 const [view,setView]=useState<StudyView>('Axonometric'),[floor,setFloor]=useState(''),[retain,setRetain]=useState(true),[glass,setGlass]=useState(true),[roles,setRoles]=useState(allRoles);
 useEffect(()=>{const a=new AbortController();const q=new URLSearchParams(location.search);select(q.get('study')??'N072-studio');choose(q.get('alternative')??'');
 readVersion<{entries:Entry[]}>('index.json',a.signal,undefined,root).then(i=>setEntries(i.entries)).catch(e=>{if(!a.signal.aborted)setError(String(e));});return()=>a.abort();},[]);
 const available=entries.filter(e=>models.some(m=>m.c.id===e.study.parent&&m.c.hash===e.study.hash));
 const entry=available.find(e=>e.study.id===selected)??available[0];
 useEffect(()=>{if(!entry)return;const a=new AbortController();setError('');setFloor('');setPair(undefined);
 Promise.all([readVersion<Revision>(entry.file,a.signal,entry.sha256,root),readVersion<StudyGeometry>(entry.baseline.file,a.signal,entry.baseline.sha256,entry.baseline.root==='2a1'?root:undefined),loadReviewTopology(entry.study.id,a.signal),loadGathering(entry.study.id,a.signal)])
 .then(([rev,base,topology,gathering])=>{if(base.parent!==entry.study.parent||base.parentGeometry!==entry.study.hash)throw Error('Saved cluster identity mismatch');if(!a.signal.aborted)setPair({entry,rev,base,topology,gathering});}).catch(e=>{if(!a.signal.aborted)setError(String(e));});return()=>a.abort();},[entry]);
 function locationFor(id:string,alt:string){const u=new URL(location.href);u.searchParams.set('study',id);if(alt)u.searchParams.set('alternative',alt);else u.searchParams.delete('alternative');history.replaceState(null,'',u);}
 function pick(id:string){select(id);choose('');locationFor(id,'');}
 const ready=entry&&pair?.entry===entry?pair:undefined,rev=ready?.rev,form=rev?.forms.find(f=>f.id===choice)??rev?.forms.find(f=>f.id===rev.recommended)??rev?.forms[0];
 const phase=choice==='original'||choice==='baseline'?choice:form?.id;
 const geometry=useMemo(()=>ready&&form?(phase==='original'||phase==='baseline'?ready.base:assemble(ready.base,ready.rev,form)):undefined,[ready,form,phase]);
 const s=entry?.study,source=limits.find(c=>c.id===s?.parent&&c.geometryHash===s.hash),model=models.find(m=>m.c.id===s?.parent);
 const shown=useMemo(()=>s&&form?{...s,ledger:form.floors.map(f=>({top:f.level}) as FloorResult)}:s,[s,form]);
 const state=phase==='original'?rev?.source:phase==='baseline'?rev?.developed:form?.state;
 const [locator,setLocator]=useState(false);
 const [reference,showReference]=useState(false),[air,showAir]=useState(false);
 return <div className="aa-refinement"><h3>Descriptor-driven interiors</h3><div className="aa-tools"><label>Study <select value={s?.id??''} onChange={e=>pick(e.target.value)}>{available.map(e=><option value={e.study.id} key={e.study.id}>{e.study.field} · {e.study.title}</option>)}</select></label>
 <button aria-pressed={locator} onClick={()=>setLocator(!locator)}>{locator?'Close site locator':'Study location plan'}</button></div>
 {locator&&<RefinementLocator models={models} entries={available} select={pick}/>}
 {error&&<p role="alert">{error}</p>}{!ready&&!error&&<p role="status">{!models.length?'Select the approved Miami forms in Saved cluster forms to load their architectural studies.':'Loading saved refinement geometry…'}</p>}
 {shown&&source&&model&&rev&&form&&state&&geometry&&<><h3>{shown.title}</h3><p>{shown.objectives}</p>
 <div className="aa-tools"><label>Geometry state <select value={phase} onChange={e=>{choose(e.target.value);locationFor(shown.id,e.target.value);}}>{['original','baseline',...rev.forms.map(f=>f.id)].map(id=><option key={id} value={id}>{names[id]}{rev.recommended===id?' · selected by measurements':''}</option>)}</select></label>
 <label>Drawing <select value={view} onChange={e=>{setView(e.target.value as StudyView);if(e.target.value==='Plan'&&floor==='')setFloor('0');}}>{views.map(v=><option key={v}>{v}</option>)}</select></label>
 <label>Occupied level <select value={floor} onChange={e=>setFloor(e.target.value)}><option value="">All levels</option>{form.floors.map((f,i)=><option key={i} value={i}>{i?'Upper':'Ground'} · {fmt(f.level)} ft</option>)}</select></label>
 <label><input type="checkbox" checked={retain} onChange={e=>setRetain(e.target.checked)}/> Retained source</label><label><input type="checkbox" checked={glass} onChange={e=>setGlass(e.target.checked)}/> Transparent enclosure</label><label><input type="checkbox" checked={reference} onChange={e=>showReference(e.target.checked)}/> Original reference overlay</label><label><input type="checkbox" checked={air} onChange={e=>showAir(e.target.checked)}/> Clear-volume probes</label></div>
 <details><summary>Architectural elements</summary><div className="aa-tools">{allRoles.map(r=><label key={r}><input type="checkbox" checked={roles.includes(r)} onChange={()=>setRoles(roles.includes(r)?roles.filter(v=>v!==r):[...roles,r])}/>{r}</label>)}</div></details>
 <div className="aa-view" data-refinement={shown.id} data-alternative={phase}><PhysicalStudyScene study={shown} data={geometry} parent={model.c} source={source} view={view} before={phase==='original'||(phase==='baseline'&&rev.originalIs2A)} retain={retain} glass={glass} roles={roles} floor={floor} inventory={false} prior={false} limits={false} layer={-1} category={-1} program={false} showReference={reference} voids={air} airProfiles={phase==='baseline'?[]:form.validation.air}/></div>
 {rev.originalIs2A&&<p>The recovery boundary had no Production 2A intervention. Its original and 2A reference states coincide.</p>}
 {shown.kind==='studio'&&<p><a href={root+'N072-section.svg'} target="_blank" rel="noreferrer">Compare the original, Production 2A and revised studio sections</a></p>}
 <h3>{names[form.id]} · architectural operations</h3>{form.notes.map(n=><p key={n}>{n}</p>)}
 <table><thead><tr>{['Occupied level','Gross physical floors','New floor footprint since 2A','Net clear program','2A net program'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{form.floors.map(f=><tr key={f.level}><td>{fmt(f.level)} ft</td>{[f.gross,f.added,f.net,f.previousNet].map((v,i)=><td key={i}>{fmt(v)} ft²</td>)}</tr>)}</tbody></table>
 <p>Selection criterion among alternatives passing the geometry checks: {({dominant:'largest qualifying floor field',walk:'connected walkable floor',doubleArea:'covered double-height floor area'})[rev.ranking]??rev.ranking}. Floor area and headroom are measured on the saved solids.</p>
 {form.validation.air.map(a=><p key={a.id}>{a.id} · {fmt(a.area)} ft² × {fmt(a.height)} ft clear-height probe, {fmt(a.blocked)} ft³ obstruction.</p>)}
 <details><summary>Physical probes, client priorities and source evidence</summary>
 {form.validation.checks.map(p=><p key={p.id}>{p.id} · {fmt(p.area)} ft² × {fmt(p.height)} ft · {p.pass?'clear and supported':'requires review'}</p>)}
 {form.validation.treads.length>0&&<p>{form.validation.treads.filter(v=>v.pass).length} of {form.validation.treads.length} new stair treads passed support and headroom probes.</p>}
 {profiles.filter(p=>shown.program.includes(p.name)).map(p=><p key={p.name}>{p.name} · OV / VC / CA / VI / CE priorities {p.values.join(' / ')}. {p.gate}</p>)}<p>Overall client priorities {globalPriorities.join(' / ')}.</p>
 {rev.ablations.map(a=><p key={a.name}>2A with {a.name.toLowerCase()} removed in isolation · largest floor field {fmt(a.measures.dominant)} ft² · double-height floor {fmt(a.measures.doubleArea)} ft² · clear rays {fmt(a.measures.sight)}%.</p>)}
 {rev.pierIds.length>0&&<p>Perimeter pier sources checked for reuse at the lower boundary: {rev.pierIds.join(', ')}. Structural capacity awaits engineering review.</p>}</details>
 <Comparisons states={[rev.source,rev.developed,form.state]}/><Evidence state={state} scope={rev.sourceScope}/>
 <Review key={shown.id+phase} proposal={ready!.gathering[phase!]} topology={ready!.topology} geometry={geometry} study={shown} id={'Miami-2A1-v1-'+shown.id+'-'+phase} original={phase==='original'||(phase==='baseline'&&rev.originalIs2A)}/>
 </>}</div>;
}
