'use client';
import {useMemo,useState} from 'react';
import {descriptors,type Code,type State} from './refinementData';
const entries=Object.entries(descriptors) as [Code,string][];
const volumetrics=[['dominant','Largest qualifying floor field','ft²'],['combined','Combined qualifying floor area','ft²'],['air','Sampled clear volume of largest field','ft³'],['doubleArea','Covered double-height floor','ft²'],['doubleAir','Covered double-height clear volume','ft³'],['sight','Clear same-floor sightlines','%'],['walk','Connected walkable floor','ft²'],['approaches','Gathering footprints reached',''],['integrated','Integrated gathering footprints','']];
export const fmt=(v:number|null|undefined)=>v==null?'Pending':v.toLocaleString('en-US',{maximumFractionDigits:1});
export function Comparisons({states}:{states:[State,State,State]}){
 const [candidate,setCandidate]=useState(false);
 return <section><h3>Fixed-boundary performance</h3><div className="aa-tools">{['Published methods','Experimental candidate methods'].map((t,i)=><button key={t} aria-pressed={candidate===(i===1)} onClick={()=>setCandidate(i===1)}>{t}</button>)}</div>
 <table><thead><tr>{['Descriptor or measurement','Original','Production 2A','Selected alternative'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>
 {entries.map(([k,title],i)=><tr key={k}><th>{title}<small style={{display:'block'}}>{candidate?states[0].versions.refined[k]:states[0].versions.published[i]}</small></th>{states.map((s,j)=><td key={j}>{fmt(s[candidate?'refined':'published'][k])}</td>)}</tr>)}
 {volumetrics.map(([k,title,unit])=><tr key={k}><th>{title} {unit&&'('+unit+')'}</th>{states.map((s,j)=><td key={j}>{s.measures[k]==null?'Unavailable':fmt(s.measures[k])}</td>)}</tr>)}
 <tr><th>Verified local approach paths</th>{states.map((s,j)=>{const n=s.drawings.circulationActivated.find(l=>l.id==='ref-ca-route')?.lines.length??0;return <td key={j}>{n===250?'250+':n}</td>;})}</tr></tbody></table>
 <p>The approved published settings include top decks. The clear-volume measurement uses sampled headroom. Covered double-height evidence and verified movement use the experimental physical methods.</p></section>;
}
export function Evidence({state,scope}:{state:State;scope:number[][][]}){
 const [id,choose]=useState<Code>('openVolume'),[index,setIndex]=useState(-1);
 const bounds=useMemo(()=>{const pts=scope.flat(),x=pts.map(v=>v[0]),z=pts.map(v=>v[1]);return [Math.min(...x)-2,Math.min(...z)-2,Math.max(...x)-Math.min(...x)+4,Math.max(...z)-Math.min(...z)+4];},[scope]);
 const chosen=state.floors[index],levels=state.floors.map(f=>f.level);
 const include=(z:number)=>!chosen||levels.reduce((best,v)=>Math.abs(v-z)<Math.abs(best-z)?v:best,chosen.level)===chosen.level;
 const layers=state.drawings[id];
 return <section><h3>Descriptor drawings</h3><div className="aa-tools"><label>Evidence <select value={id} onChange={e=>choose(e.target.value as Code)}>{entries.map(([k,t])=><option key={k} value={k}>{t}</option>)}</select></label>
 <label>Measurement floor <select value={chosen?index:-1} onChange={e=>setIndex(+e.target.value)}><option value={-1}>All elevations</option>{levels.map((z,i)=><option key={i} value={i}>{fmt(z)} ft</option>)}</select></label></div>
 <svg role="img" aria-label={descriptors[id]+' evidence plan'} viewBox={bounds.join(' ')} style={{width:'100%',height:290,background:'#112328'}}>
 {scope.map((r,i)=><polygon key={i} points={r.map(p=>p.join(',')).join(' ')} fill="#283c40" stroke="#adbbbd" strokeWidth=".16"/>)}
 {layers.map(l=>{let path='';for(let i=0;i<l.triangles.length;i+=9){const t=l.triangles;if(include(t[i+2]))path+='M'+t[i]+' '+(-t[i+1])+'L'+t[i+3]+' '+(-t[i+4])+'L'+t[i+6]+' '+(-t[i+7])+'Z';}
 return <g key={l.id}><path d={path} fill={l.color} opacity={.8}/>{l.lines.filter(r=>r.length&&include(r[0][2])).map((r,i)=><polyline key={i} points={r.map(p=>p[0]+','+(-p[1])).join(' ')} fill="none" stroke={l.color} strokeWidth=".22"/>)}{l.points.filter(p=>include(p[2]-5.5)).map((p,i)=><circle key={i} cx={p[0]} cy={-p[1]} r={.42} fill={l.color}/>)}</g>;})}</svg>
 <p>{layers.map(l=>l.label).join(' · ')||'No qualifying evidence on this geometry.'} {layers.some(l=>l.stride>1)&&'Drawing samples are thinned for display.'}</p>
 {id==='centralized'&&<table><thead><tr><th>Floor elevation</th><th>Verified floor</th><th>Proposed gathering regions</th><th>Approach traces for review</th><th>Reachable area</th></tr></thead><tbody>{(chosen?[chosen]:state.floors).map((f,i)=><tr key={i}><td>{fmt(f.level)} ft</td><td>{fmt(f.area)} ft²</td><td>{f.candidates.map(c=>'#'+c.region+' · '+fmt(c.area)+' ft²').join(', ')||'Unresolved'}</td><td>{f.approaches.length}</td><td>Awaiting review</td></tr>)}</tbody></table>}</section>;
}
