'use client';
import {useEffect,useState} from 'react';
import PhysicalStudyScene,{views,type StudyView} from './PhysicalStudyScene';
import {elementColors,inventoryColors,readVersion,type Collection,type Inventory,type StudyGeometry} from './productionTwoData';
import type {Model} from './AnalysisScene';
import type {Inheritance} from './inheritance';
import {ProductionTwoReport} from './ProductionTwoReport';

const roles=Object.keys(elementColors);
export default function ProductionTwo({models,limits}:{models:Model[];limits:Inheritance[]}){
 const [index,setIndex]=useState<Collection>(),[selection,select]=useState(''),[data,setData]=useState<StudyGeometry>(),[scan,setScan]=useState<Inventory>(),[error,setError]=useState('');
 const [view,setView]=useState<StudyView>('Axonometric'),[before,setBefore]=useState(false),[retain,setRetain]=useState(true),[glass,setGlass]=useState(true),[visible,setVisible]=useState(roles);
 const [inventory,showInventory]=useState(false),[prior,showPrior]=useState(false),[heights,showHeights]=useState(false),[program,showProgram]=useState(false),[voids,showVoids]=useState(false);
 const [floor,setFloor]=useState(''),[layer,setLayer]=useState(-1),[category,setCategory]=useState(-1);
 useEffect(()=>{const abort=new AbortController();readVersion<Collection>('index.json',abort.signal).then(setIndex).catch(e=>{if(!abort.signal.aborted)setError(String(e));});
   select(new URLSearchParams(location.search).get('study')??'');return()=>abort.abort();},[]);
 const options=index?.studies.filter(s=>models.some(m=>m.c.id===s.parent&&m.c.hash===s.hash))??[];
 const study=options.find(s=>s.id===selection)??options[0],parent=index?.clusters.find(c=>c.id===study?.parent);
 const model=models.find(m=>m.c.id===study?.parent),source=limits.find(c=>c.id===study?.parent&&c.geometryHash===study?.hash);
 useEffect(()=>{setData(undefined);setFloor('');if(!study)return;const abort=new AbortController();setError('');
   readVersion<StudyGeometry>(study.file,abort.signal,study.sha256).then(d=>{if(d.version!==1||d.parent!==study.parent||d.parentGeometry!==study.hash)throw Error('Study source mismatch');if(!abort.signal.aborted)setData(d);}).catch(e=>{if(!abort.signal.aborted)setError(String(e));});return()=>abort.abort();
 },[study]);
 useEffect(()=>{setScan(undefined);if(!inventory||!parent)return;const abort=new AbortController();
   readVersion<Inventory>(parent.file,abort.signal,parent.sha256).then(v=>{if(!abort.signal.aborted)setScan(v);}).catch(e=>{if(!abort.signal.aborted)setError(String(e));});return()=>abort.abort();},[parent,inventory]);
 function choose(id:string){select(id);setFloor('');const url=new URL(location.href);url.searchParams.set('review','development');url.searchParams.set('study',id);history.replaceState(null,'',url);}
 return <section className="aa-physical" aria-label="Production 2A physical studies"><h3>Developed interiors</h3>
 {error&&<p role="alert">{error}</p>}
 {!index?<p>Reading the study register…</p>:!study?<p>Enable a saved Miami cluster above to inspect its architectural studies.</p>:<>
 <div className="aa-tools"><label>Physical study <select value={study.id} onChange={e=>choose(e.target.value)}>{options.map(s=><option key={s.id} value={s.id}>{s.field} · {s.title}</option>)}</select></label>
 <label>Geometry <select value={before?'original':'developed'} onChange={e=>setBefore(e.target.value==='original')}><option value="developed">Developed study</option><option value="original">Original saved geometry</option></select></label>
 <label>View <select value={view} onChange={e=>setView(e.target.value as StudyView)}>{views.map(v=><option key={v}>{v}</option>)}</select></label>
 <label>Floor <select value={floor} onChange={e=>setFloor(e.target.value)}><option value="">All floors</option>{study.ledger.map((f,i)=><option key={f.top} value={i}>World Y {f.top.toFixed(2)} ft</option>)}</select></label></div>
 <div className="aa-tools">{([
 ['Retained source geometry',retain,setRetain],['Transparent envelope',glass,setGlass],['Program colors',program,showProgram],['Interior clear volume',voids,showVoids],['Height regions',heights,showHeights],['Previous floor survey',prior,showPrior],['Spatial inventory',inventory,showInventory],
 ] as const).map(([name,val,set])=><label key={name}><input type="checkbox" checked={val} onChange={e=>set(e.target.checked)}/>{name}</label>)}</div>
 {inventory&&<div className="aa-tools"><label>Inventory elevation <select value={layer} onChange={e=>setLayer(+e.target.value)}><option value={-1}>All strata</option>{[0,10,20,30,40,50].map(n=><option value={n} key={n}>{n} ft above datum</option>)}</select></label><label>Opportunity <select value={category} onChange={e=>setCategory(+e.target.value)}><option value={-1}>All conditions</option>{parent?.classes.map((c,i)=><option key={c} value={i}>{c}</option>)}</select></label></div>}
 <div className="aa-view" data-study={data?.metrics.id===study.id?study.id:undefined}>{data&&model&&source&&data.metrics.id===study.id?<PhysicalStudyScene {...{study,data,source,view,before,retain,glass,roles:visible,floor,inventory,prior,limits:heights,layer,category,program,voids,scan}} parent={model.c}/>:<p role="status">Loading the saved study geometry…</p>}</div>
 <p>{study.program.join(' · ')} · {study.objectives}</p>
 <details><summary>Architectural elements</summary><div className="aa-tools">{roles.map(r=><label key={r}><input type="checkbox" checked={visible.includes(r)} onChange={e=>setVisible(prev=>e.target.checked?[...prev,r]:prev.filter(v=>v!==r))}/>{r}</label>)}</div></details>
 {inventory&&<p role="status" data-inventory-columns={scan?.columns}>{scan?scan.columns.toLocaleString()+' surveyed plan columns · '+scan.rows.length.toLocaleString()+' height samples':'Loading the spatial inventory…'}</p>}
 {inventory&&<div className="aa-legend">{parent?.classes.map((c,i)=><span key={c}><i style={{backgroundColor:inventoryColors[i]}}/>{c}</span>)}</div>}
 <ProductionTwoReport index={index} study={study}/>
 </>}</section>;
}
