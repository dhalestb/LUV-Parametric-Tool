'use client';
import {useEffect,useLayoutEffect,useMemo,useRef,type ReactNode} from 'react';
import {OrbitControls,OrthographicCamera,Line} from '@react-three/drei';
import {useThree} from '@react-three/fiber';
import {RegionalContours} from './RegionalContours';
import type {Inheritance} from './inheritance';
import {BoardCanvas} from '../BoardCanvas';
import * as T from 'three';
import {normal,translated,type Point3,type Mode,type Field,type Cluster,type Region,typeColors} from './investigation';
export type Component={id:string;sources:string[];mesh:{positions:number[];indices:number[]}};
export type Model={c:Cluster;parts:Component[];offset:Point3};
export type Cut={center:Point3;angle:number;reverse:boolean;clip:number};
export function clipPlane(cut:Cut){
  const axis=new T.Vector3(...normal(cut.angle)),p=new T.Vector3(...cut.center).addScaledVector(axis,cut.clip);
  return new T.Plane().setFromNormalAndCoplanarPoint(axis.multiplyScalar(cut.reverse?-1:1),p);
}
const partType=(p:Component)=>p.id.startsWith('boundary-')?'flat-deep-plan-plate':p.id.split('/')[0];
function buildGroups(parts:Component[]){
  const groups=new Map<string,Component[]>();
  for(const part of parts){const key=partType(part),list=groups.get(key)??[];list.push(part);groups.set(key,list);}
  return Array.from(groups,([type,items])=>{
    const pos=new Float32Array(items.reduce((n,c)=>n+c.mesh.positions.length,0)),ix=new Uint32Array(items.reduce((n,c)=>n+c.mesh.indices.length,0));
    const ends:number[]=[];let v=0,i=0;
    for(const {mesh} of items){pos.set(mesh.positions,v);for(const index of mesh.indices)ix[i++]=index+v/3;v+=mesh.positions.length;ends.push(i/3);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setIndex(new T.BufferAttribute(ix,1));g.computeVertexNormals();
    return {type,g,items,ends};
  });
}
function Mass({model,mode,planes,onPart}:{model:Model;mode:Mode;planes:T.Plane[];onPart:(m:Model,p:Component)=>void}){
  const groups=useMemo(()=>buildGroups(model.parts),[model.parts]);
  useEffect(()=>()=>groups.forEach(o=>o.g.dispose()),[groups]);
  const solid=mode==='Original architecture'||mode==='Original typologies'||mode==='Section planes';
  return <group position={model.offset}>{groups.map(({type,g,items,ends})=><mesh key={type} geometry={g} onClick={e=>{
    if(!solid||e.faceIndex==null)return;
    const part=items[ends.findIndex(end=>end>e.faceIndex!)];if(part){e.stopPropagation();onPart(model,part);}
  }}><meshStandardMaterial color={mode==='Original typologies'?typeColors[type]??'#bbb':'#d4d3c8'} side={T.DoubleSide} transparent={!solid} opacity={solid?1:.12} depthWrite={solid} clippingPlanes={planes}/></mesh>)}</group>;
}
function FloorMap({fields,models,paint,onPick,selected}:{fields:Field[];models:Model[];paint:(v:Field)=>string;onPick:(r:Region)=>void;selected:string}){
  const mesh=useRef<T.InstancedMesh>(null);
  const cells=useMemo(()=>fields.flatMap(f=>f.r.cells.map(([ix,iz])=>({f,ix,iz}))),[fields]);
  useLayoutEffect(()=>{
    if(!mesh.current)return;
    const obj=new T.Object3D(),col=new T.Color();
    for(const [i,{f,ix,iz}] of cells.entries()){
      const offset=models.find(m=>m.c.id===f.c.id)!.offset;
      obj.position.set(ix*5+offset[0],f.r.center[1]+offset[1]+.3,iz*5+offset[2]);obj.rotation.x=-Math.PI/2;obj.updateMatrix();
      mesh.current.setMatrixAt(i,obj.matrix);mesh.current.setColorAt(i,col.set(paint(f)));
    }
    mesh.current.instanceMatrix.needsUpdate=true;if(mesh.current.instanceColor)mesh.current.instanceColor.needsUpdate=true;
    mesh.current.computeBoundingSphere();
  },[cells,models,paint,selected]);
  if(!cells.length)return null;
  return <instancedMesh key={cells.length} ref={mesh} args={[undefined,undefined,cells.length]} renderOrder={2} onClick={e=>{if(e.instanceId!=null){e.stopPropagation();onPick(cells[e.instanceId].f.r);}}}>
    <planeGeometry args={[4.9,4.9]}/><meshBasicMaterial side={T.DoubleSide} toneMapped={false}/></instancedMesh>;
}
import {sectionLines} from './sectionGeometry';
export function SectionDrawing({models,cut}:{models:Model[];cut:Cut}){
  const lines=useMemo(()=>sectionLines(models,cut),[models,cut]);
  const datum=models[0]?models[0].c.datum+models[0].offset[1]:0;
  const path:string[]=[];
  for(let i=0;i<lines.length;i+=4)path.push('M'+lines[i].toFixed(2)+' '+(datum-lines[i+1]).toFixed(2)+'L'+lines[i+2].toFixed(2)+' '+(datum-lines[i+3]).toFixed(2));
  return <figure><svg viewBox="-52 -68 104 73" aria-label="Section intersected from saved triangles" role="img" className="aa-section"><path d="M-50 0H50" stroke="#83959a" strokeWidth=".15"/><path d={path.join('')} fill="none" stroke="#e8c38c" strokeWidth=".17"/></svg><figcaption>100 ft section · {lines.length/4} intersected triangle segments · elevations relative to the site datum</figcaption></figure>;
}
export default function AnalysisScene({models,heights,fields,mode,paint,selected,onPick,onPart,cut,plan,isolate,context,candidates,links,frameMargin=1}:{
  models:Model[];heights:Inheritance[];fields:Field[];mode:Mode;paint:(v:Field)=>string;selected:Field|null;onPick:(r:Region)=>void;onPart:(m:Model,p:Component)=>void;cut:Cut|null;plan:boolean;isolate:boolean;context:ReactNode;candidates:Field[];links:Point3[][];frameMargin?:number;
}){
  const box=new T.Box3();
  models.forEach(m=>m.c.polygon.forEach(([x,z])=>box.expandByPoint(new T.Vector3(x+m.offset[0],m.c.datum+m.offset[1],z+m.offset[2]))));
  const point=(f:Field)=>translated(f.r.center,models.find(m=>m.c.id===f.c.id)!.offset);
  const focus=isolate&&selected?point(selected):box.isEmpty()?[0,0,0]:box.getCenter(new T.Vector3()).toArray();
  const [x,y,z]=focus,span=isolate?100:Math.max(125,box.getSize(new T.Vector3()).length()*frameMargin);
  const planes=cut&&mode==='Section planes'?[clipPlane(cut)]:[];
  if(isolate&&selected)planes.push(new T.Plane(new T.Vector3(1,0,0),45-x),new T.Plane(new T.Vector3(-1,0,0),45+x),new T.Plane(new T.Vector3(0,0,1),45-z),new T.Plane(new T.Vector3(0,0,-1),45+z));
  const local=(f:Field)=>!isolate||!selected||f.r.id===selected.r.id;
  const filter=useMemo(()=>fields.filter(local),[fields,isolate,selected?.r.id]);
  const cameraKey=[plan,isolate,...focus,span].join('/');
  return <BoardCanvas dpr={[1,1.25]} gl={{antialias:true,localClippingEnabled:true}} style={{height:'100%',background:'#14272d'}}>
    <color attach="background" args={['#14272d']}/><ambientLight intensity={1.35}/><directionalLight position={[x+240,y+400,z-300]} intensity={2.1}/>
    <Framing key={cameraKey} focus={[x,y,z]} span={span} plan={plan}/>
    {!isolate&&context}
    {models.map(m=><Mass key={m.c.id} model={m} mode={mode} planes={planes} onPart={onPart}/>)}
    {!isolate&&models.map(m=><Line key={m.c.id} points={[...m.c.polygon,m.c.polygon[0]].map(([a,b])=>translated([a,m.c.datum+.2,b],m.offset))} color="#93a7a9" lineWidth={1}/>)}
    {heights.map(s=><group key={s.id} position={models.find(m=>m.c.id===s.id)?.offset}><RegionalContours source={s}/></group>)}
    {mode!=='Inherited height regions'&&mode!=='Original architecture'&&mode!=='Original typologies'&&mode!=='Section planes'&&<FloorMap models={models} fields={filter} paint={paint} onPick={onPick} selected={selected?.r.id??''}/>}
    {mode==='Existing and potential circulation'&&filter.filter(f=>f.r.walk.length>1).map(f=><Line key={f.r.id} points={f.r.walk.map(p=>translated(p,models.find(m=>m.c.id===f.c.id)!.offset))} color="#eafaf7" lineWidth={1.3}/>)}
    {mode==='Existing and potential circulation'&&!isolate&&links.map((link,i)=><Line key={i} points={link} color="#ffc469" dashed dashSize={4} gapSize={3} lineWidth={2}/>)} 
    {mode==='Candidate clusters'&&candidates.filter(local).map(f=><mesh key={f.r.id} position={point(f)} onClick={e=>{e.stopPropagation();onPick(f.r);}}><cylinderGeometry args={[3,3,6,12]}/><meshBasicMaterial color="#ffe5ac" depthTest={false}/></mesh>)}
    {selected&&<mesh position={point(selected)} renderOrder={8}><sphereGeometry args={[2.6,12,8]}/><meshBasicMaterial color="#fff3b5" depthTest={false}/></mesh>}
    {cut&&mode==='Section planes'&&<group position={translated(cut.center,[cut.clip*Math.cos(cut.angle*Math.PI/180),0,cut.clip*Math.sin(cut.angle*Math.PI/180)])} rotation={[0,Math.PI/2-cut.angle*Math.PI/180,0]}>
      <mesh position={[0,18,0]}><planeGeometry args={[100,68]}/><meshBasicMaterial transparent opacity={.19} color="#f9b57e" side={T.DoubleSide} depthWrite={false}/></mesh>
      <Line points={[[-50,0,0],[50,0,0]]} color="#ffbb72" lineWidth={2}/>
    </group>}
  </BoardCanvas>;
}

function Framing({focus:[x,y,z],span,plan}:{focus:Point3;span:number;plan:boolean}){
  const {size}=useThree();
  const zoom=Math.max(.1,Math.min(size.width,size.height)/(span*(plan?1.05:.66)));
  return <><OrthographicCamera makeDefault position={plan?[x,y+950,z+.01]:[x+span*.85,y+span*.98,z+span*.6]} up={[0,1,0]} zoom={zoom} near={.1} far={15000} onUpdate={camera=>{camera.lookAt(x,y,z);camera.updateProjectionMatrix();}}/>
    <OrbitControls makeDefault target={[x,y,z]} enableRotate={!plan}/></>;
}

