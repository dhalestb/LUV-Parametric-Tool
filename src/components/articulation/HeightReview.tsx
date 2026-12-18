import {useId,useState} from 'react';
import original from '../polygonExperiment/miami-height-regions.json';
import {fmt} from './Findings';
import {heightColors,limitsAt,type Inheritance} from './inheritance';
import type {Field} from './investigation';

const path=(rings:number[][][],scale=1)=>rings.map(r=>'M'+r.map(([x,z])=>(x*scale)+','+(z*scale)).join('L')+'Z').join('');
export function HeightReview({sources,selected}:{sources:Inheritance[];selected:Field|null}){
 const [probe,setProbe]=useState<{id:string;x:number;z:number}|null>(null);
 const prefix=useId().replace(/:/g,'');
 return <section className="aa-details"><h3>Original polygon height regions</h3>
 <p>The saved polygon order is Southern 1 and Northern 2. The archive identifies each polygon by the persistent ID below. A separate numbered drawing or study identifier has not been established.</p>
 {sources.map(s=>{const xs=s.polygon.map(p=>p[0]),zs=s.polygon.map(p=>p[1]);const clip=prefix+s.id;
 const viewBox=[Math.min(...xs)-4,Math.min(...zs)-4,Math.max(...xs)-Math.min(...xs)+8,Math.max(...zs)-Math.min(...zs)+8].join(' ');
 return <article key={s.id}><h4>{s.name} · saved polygon {s.zoneOrder}</h4><small>{s.zoneId} · design {s.id.slice(0,8)}</small>
 <div className="aa-comparison">{[false,true].map(inherited=><figure key={String(inherited)}><svg viewBox={viewBox} onClick={e=>{const svg=e.currentTarget,matrix=svg.getScreenCTM();if(!matrix)return;const v=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());setProbe({id:s.id,x:v.x,z:v.y});}} role="img" aria-label={(inherited?'Inherited':'Original')+' height regions for '+s.name}>
 {inherited?s.bands.map(b=><path key={b.role} d={path(b.contours)} fillRule="evenodd" fill={heightColors[b.role]}/>):<><defs><clipPath id={clip}><path d={path([s.polygon])}/></clipPath></defs><g clipPath={'url(#'+clip+')'}>{original.regions.map(b=><path key={b.id} d={path(b.contours,s.model.scale)} fillRule="evenodd" fill={heightColors[b.id]}/>)}</g></>}
 {probe?.id===s.id&&<circle cx={probe.x} cy={probe.z} r="2" fill="white" stroke="#14272d"/>}<path d={path([s.polygon])} stroke="#c1ceca" strokeWidth=".65" fill="none"/></svg><figcaption>{inherited?'Inherited contours in site feet':'Polygon-Driven Architecture source map'}</figcaption></figure>)}</div>
 <p>{probe?.id===s.id?'At X '+probe.x.toFixed(2)+', Z '+probe.z.toFixed(2)+' ft · '+(limitsAt(s,probe.x,probe.z).map(b=>b.role+' '+b.cap+' ft').join(' / ')||'outside this polygon'):'Select a point on either plan to inspect its height limit.'}</p>
 <table><thead><tr>{['Region','Limit (ft)','Measured (ft)','Allowance (ft)','Area (ft²)','Faces over'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{s.bands.map(b=><tr key={b.role}><td>{b.role}</td><td>{b.cap}</td><td>{b.max.toFixed(3)}</td><td>{Math.abs(b.allowance)<1e-5?'0':b.allowance.toFixed(3)}</td><td>{fmt(b.area)}</td><td>{b.highFaces}</td></tr>)}</tbody></table>
 <p>{fmt(s.vertices)} vertices and {fmt(s.faces)} faces checked. Plan tolerance 0.002 ft, height tolerance 0.02 ft. Polygon and parcel exceedances: {s.coverage.polygon.outsideFaces} and {s.coverage.parcel.outsideFaces} faces.</p></article>;})}
 {selected&&<p>At {selected.r.id}, {sources.filter(s=>s.id===selected.c.id).flatMap(s=>limitsAt(s,selected.r.center[0],selected.r.center[2]).map(b=>b.role+' · '+b.cap+' ft')).join(' / ')||'no inherited region found'}.</p>}
 </section>;
}
