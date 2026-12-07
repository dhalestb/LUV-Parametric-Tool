'use client';
import {useState} from 'react';
import {Html,Line} from '@react-three/drei';
import AnalysisScene,{type Model} from './AnalysisScene';
import ReferenceSite from './ReferenceSite';
import type {Point3} from './investigation';
import type {Entry} from './refinementData';
export default function RefinementLocator({models,entries,select}:{models:Model[];entries:Entry[];select:(id:string)=>void}){
 const [plan,setPlan]=useState(true),[error,setError]=useState('');
 if(!models.length)return null;
 return <section><h3>Study locator</h3><div className="aa-tools">{['Site plan','Combined axonometric'].map((name,i)=><button key={name} aria-pressed={plan===(i===0)} onClick={()=>setPlan(i===0)}>{name}</button>)}</div>
 <p>Gold outlines mark the four Production 2A studies. Teal marks the Northern recovery study. The arrows show section viewing directions.</p>
 <div className="aa-view"><AnalysisScene frameMargin={1.4} models={models.map(m=>({...m,offset:[0,0,0]}))} heights={[]} fields={[]} mode="Original architecture" paint={()=>''} selected={null} onPick={()=>{}} onPart={()=>{}} cut={null} plan={plan} isolate={false} candidates={[]} links={[]} context={<><ReferenceSite scale={models[0].c.scale} onError={setError}/>
 {entries.map(e=>{const s=e.study,[x,,z]=s.center,h=s.datum+1,point=(u:number,v:number):Point3=>[x+u*Math.cos(s.angle)-v*Math.sin(s.angle),h,z+u*Math.sin(s.angle)+v*Math.cos(s.angle)];
 const color=s.kind==='recovery'?'#62c6b2':'#D6AD4F';return <group key={s.id}>
 {e.scope.map((r,i)=><Line key={i} points={[...r,r[0]].map(p=>[p[0],h,p[1]] as Point3)} color={color} depthTest={false} renderOrder={15} lineWidth={2.5}/>)}
 <Line points={[point(-15,0),point(15,0),point(15,-8),point(13,-5),point(15,-8),point(17,-5)]} color="white" lineWidth={1} depthTest={false} renderOrder={16}/>
 <Html center position={point(0,-7)} zIndexRange={[4,1]}><button onClick={()=>select(s.id)} style={{color,whiteSpace:'nowrap',fontSize:11}}>{s.field}</button></Html>
 {s.routeEnds&&<><Line points={s.routeEnds.map(([a,b])=>[a,h,b] as Point3)} color="#92dce2" depthTest={false} renderOrder={17}/><Html position={[s.routeEnds[1][0],h,s.routeEnds[1][1]]} zIndexRange={[3,1]}>N008</Html></>}
 </group>})}</>}/></div>{error&&<p role="alert">{error}</p>}</section>;
}
