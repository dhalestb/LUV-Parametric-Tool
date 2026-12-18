'use client';
import {useEffect,useState} from 'react';
import {modes,sections,type Mode} from './investigation';
export type InvestigationView={page:number;mode:Mode;scale:string;sectors:number[];condition:string;aggregation:string;selectedId:string;isolate:boolean;plan:boolean;siteOn:boolean;heightOn?:boolean};
type Saved={id:string;name:string;sources:{id:string;hash:string}[];view:InvestigationView;created:string};
const key='architectural-articulation/production-1/investigations/v1';
function read():Saved[]{
 const data:unknown=JSON.parse(localStorage.getItem(key)??'[]');
 if(!Array.isArray(data)||!data.every((s:Saved)=>s&&typeof s.id==='string'&&typeof s.name==='string'&&Array.isArray(s.sources)&&s.sources.every(v=>typeof v?.id==='string'&&typeof v.hash==='string')&&s.view&&modes.includes(s.view.mode)&&sections[s.view.page]&&['Whole development','Hybrid cluster','Individual business'].includes(s.view.scale)&&['All','Corner','Edge','Internal'].includes(s.view.condition)&&typeof s.view.aggregation==='string'&&typeof s.view.selectedId==='string'&&Array.isArray(s.view.sectors)&&s.view.sectors.length&&s.view.sectors.every(i=>Number.isInteger(i)&&i>=0&&i<5)&&[s.view.plan,s.view.isolate,s.view.siteOn].every(v=>typeof v==='boolean')))throw Error('Existing investigations could not be read.');
 return data;
}
export default function StudyLibrary({view,sources,onLoad}:{view:InvestigationView;sources:Saved['sources'];onLoad:(v:InvestigationView)=>void}){
 const [name,setName]=useState(''),[list,setList]=useState<Saved[]>([]),[message,setMessage]=useState('');
 useEffect(()=>{const sync=()=>{try{setList(read());}catch(e){setMessage(String(e));}};sync();window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync);},[]);
 function save(){try{const newStudy:Saved={id:crypto.randomUUID(),name:name.trim()||sections[view.page],view,sources,created:new Date().toISOString()};const next=[newStudy,...read()];localStorage.setItem(key,JSON.stringify(next));setList(next);setMessage('Investigation saved.');}catch(e){setMessage(String(e));}}
 function load(id:string){const s=list.find(row=>row.id===id);if(!s)return;
  if(s.sources.length!==sources.length||!s.sources.every(ref=>sources.some(v=>v.id===ref.id&&v.hash===ref.hash))){setMessage('Match the saved cluster selection before reopening '+s.name+'.');return;}
  onLoad(s.view);setMessage('Reopened '+s.name+'.');
 }
 return <details className="aa-library"><summary>Saved articulation investigations</summary><div className="aa-tools"><label>Investigation name <input value={name} onChange={e=>setName(e.target.value)} placeholder="Name this investigation"/></label><button type="button" disabled={!sources.length} onClick={save}>Save investigation</button><label>Reopen investigation <select value="" onChange={e=>load(e.target.value)}><option value="">Choose an investigation</option>{list.map(s=><option value={s.id} key={s.id}>{s.name} · {new Date(s.created).toLocaleString()}</option>)}</select></label></div><p role="status">{message}</p></details>;
}

