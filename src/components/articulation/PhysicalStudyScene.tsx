'use client';
import {useEffect,useLayoutEffect,useMemo,useRef} from 'react';
import {OrbitControls,OrthographicCamera,PerspectiveCamera,Line} from '@react-three/drei';
import {useThree} from '@react-three/fiber';
import * as T from 'three';
import {BoardCanvas} from '../BoardCanvas';
import {RegionalContours} from './RegionalContours';
import type {Inheritance} from './inheritance';
import type {Cluster,Point3} from './investigation';
import {elementColors,inventoryColors,type StudyMesh,type Study,type StudyGeometry,type Inventory} from './productionTwoData';

export const views=['Axonometric','Interior perspective','Plan','Section','Exploded floors'] as const;
export type StudyView=typeof views[number];
function Surface({data,color,opacity=1,planes,dy=0}:{data:StudyMesh;color:string;opacity?:number;planes:T.Plane[];dy?:number}){
 const geometry=useMemo(()=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(data.positions,3));g.setIndex(data.indices);g.computeVertexNormals();return g;},[data]);
 useEffect(()=>()=>geometry.dispose(),[geometry]);
 return <mesh geometry={geometry} position-y={dy}><meshStandardMaterial color={color} roughness={.9} flatShading side={T.DoubleSide} clippingPlanes={planes} transparent={opacity<1} opacity={opacity} depthWrite={opacity===1}/></mesh>;
}
function Camera({study:s,view,overview,source,data,eyeLevel}:{study:Study;view:StudyView;overview:boolean;source:Inheritance;data:StudyGeometry;eyeLevel?:number}){
 const {size}=useThree();
 const frame=useMemo(()=>{
  const min=s.localBounds.min,max=s.localBounds.max,angle=s.angle,u=new T.Vector3(Math.cos(angle),0,Math.sin(angle)),v=new T.Vector3(-u.z,0,u.x);
  const target=new T.Vector3((min[0]+max[0])/2,(s.roof+s.level)/2,(min[2]+max[2])/2);
  let width=Math.hypot(max[0]-min[0],max[2]-min[2])*.87;
  if(overview){
    const xs=source.polygon.map(p=>p[0]),zs=source.polygon.map(p=>p[1]);
    target.set((Math.min(...xs)+Math.max(...xs))/2,s.datum+14,(Math.min(...zs)+Math.max(...zs))/2);
    width=Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...zs)-Math.min(...zs));
  }
  const dir=new T.Vector3(.9,.85,1).normalize(),up=new T.Vector3(0,1,0);
  if(view==='Plan'){dir.set(0,1,0);up.set(0,0,-1);}
  if(view==='Section'){dir.copy(v);target.set(...s.center).y=(s.level+s.roof)/2;if(overview)width=180;}
  if(view==='Exploded floors'){target.y+=10;width*=1.15;}
  let zoom=Math.min(size.width/(width*1.2),size.height/(width*.86));
  if(!overview&&view!=='Interior perspective'){
    const right=up.clone().cross(dir).normalize(),vertical=dir.clone().cross(right).normalize();
    let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
    const frameMesh=(m:StudyMesh,dy:number)=>{
      for(let i=0;i<m.positions.length;i+=3){
        const x=m.positions[i]-target.x,y=m.positions[i+1]+dy-target.y,z=m.positions[i+2]-target.z;
        const u=x*right.x+y*right.y+z*right.z,v=x*vertical.x+y*vertical.y+z*vertical.z;
        xmin=Math.min(xmin,u);xmax=Math.max(xmax,u);ymin=Math.min(ymin,v);ymax=Math.max(ymax,v);
      }
    };
    frameMesh(data.original,0);
    for(const m of data.parts)frameMesh(m,view==='Exploded floors'?m.storey*12:0);
    target.addScaledVector(right,(xmin+xmax)/2).addScaledVector(vertical,(ymin+ymax)/2);
    zoom=Math.min(size.width/Math.max(1,xmax-xmin),size.height/Math.max(1,ymax-ymin))*.89;
  }
  let pos=target.clone().addScaledVector(dir,width*2);
  if(view==='Interior perspective'){
    pos=new T.Vector3(...s.center).addScaledVector(u,-(s.kind==='shop'?17:s.kind==='forum'?13:7)).addScaledVector(v,1);
    pos.y=(eyeLevel??s.level)+5.3;target.copy(pos).addScaledVector(u,17).addScaledVector(v,-2);target.y+=.6;
  }
  return {pos,target,up,zoom};
 },[eyeLevel,s,view,overview,source,data,size.width,size.height]);
 const pose={position:frame.pos.toArray() as Point3,up:frame.up.toArray() as Point3,near:.04,far:4000};
 return <>{view==='Interior perspective'?<PerspectiveCamera makeDefault {...pose} fov={64}/>:<OrthographicCamera makeDefault {...pose} zoom={frame.zoom}/>}
 <OrbitControls key={s.id+view+overview} makeDefault target={frame.target.toArray() as Point3} enableDamping={false}/></>;
}
function Cells({items,coarse=false}:{items:number[][];coarse?:boolean}){
 const ref=useRef<T.InstancedMesh>(null);
 useLayoutEffect(()=>{if(!ref.current)return;const o=new T.Object3D(),c=new T.Color();
  items.forEach(([x,y,z,category],i)=>{o.position.set(x,y,z);o.updateMatrix();ref.current!.setMatrixAt(i,o.matrix);ref.current!.setColorAt(i,c.set(inventoryColors[category]));});
  ref.current.instanceMatrix.needsUpdate=true;if(ref.current.instanceColor)ref.current.instanceColor.needsUpdate=true;ref.current.computeBoundingSphere();
 },[items]);
 if(!items.length)return null;
 return <instancedMesh key={items.length} ref={ref} args={[undefined,undefined,items.length]}><boxGeometry args={[4.6,coarse?1.35:.22,4.6]}/><meshBasicMaterial toneMapped={false}/></instancedMesh>;
}
type Props={study:Study;data:StudyGeometry;parent:Cluster;source:Inheritance;scan?:Inventory;view:StudyView;before:boolean;retain:boolean;glass:boolean;roles:string[];floor:string;inventory:boolean;prior:boolean;limits:boolean;layer:number;category:number;program:boolean;voids:boolean;showReference?:boolean;airProfiles?:{id:string;y:number;height:number;rings:number[][][]}[]};
function CutEdges({solids,plane}:{solids:StudyMesh[];plane:T.Plane}){
 const lines=useMemo(()=>{
   const points:number[]=[],{x,y,z}=plane.normal;
   // Intersect the actual triangle edges. The section stays registered to
   // the solids even when the original fragment or partitions are hidden.
   for(const m of solids){
     const p=m.positions,t=m.indices;
     for(let i=0;i<t.length;i+=3){
       const ix=[3*t[i],3*t[i+1],3*t[i+2]],ds=ix.map(a=>x*p[a]+y*p[a+1]+z*p[a+2]+plane.constant);
       if(ds.every(d=>d>=0)||ds.every(d=>d<0))continue;
       for(let j=0;j<3;j++){const k=(j+1)%3;if((ds[j]<0)===(ds[k]<0))continue;
         const a=ix[j],b=ix[k],f=ds[j]/(ds[j]-ds[k]);
         for(let axis=0;axis<3;axis++)points.push(p[a+axis]+f*(p[b+axis]-p[a+axis]));
       }
     }
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));return g;
 },[solids,plane]);
 useEffect(()=>()=>lines.dispose(),[lines]);
 return <lineSegments geometry={lines} renderOrder={5}><lineBasicMaterial color="#213a3b" depthTest={false} toneMapped={false}/></lineSegments>;
}
export default function PhysicalStudyScene(p:Props){
 const {study:s,view}=p;
 const floorIndex=Number(p.floor),top=Number.isInteger(floorIndex)&&p.floor!==''?s.ledger[floorIndex]?.top:undefined;
 const overview=p.inventory||p.prior;
 const samples=useMemo(()=>p.inventory&&p.scan?p.scan.rows.filter(r=>(p.category<0||r[3]===p.category)&&(p.layer<0||r[1]===p.layer)&&(view!=='Section'||Math.abs((r[0]-s.center[0])*(-Math.sin(s.angle))+(r[2]-s.center[2])*Math.cos(s.angle))<3.6)).map(r=>[r[0],s.datum+r[1],r[2],r[3]]):[],[p.scan,p.inventory,p.category,p.layer,view,s]);
 const previous=useMemo(()=>p.prior?p.parent.regions.flatMap(r=>r.cells.map(([x,z])=>[x*5,r.center[1]+.18,z*5,r.covered?0:7])):[],[p.prior,p.parent]);
 const planes=useMemo(()=>{
  const cuts:T.Plane[]=[];
  if(view==='Section'){const n=new T.Vector3(Math.sin(s.angle),0,-Math.cos(s.angle));cuts.push(new T.Plane().setFromNormalAndCoplanarPoint(n,new T.Vector3(...s.center)));}
  if(top!==undefined){cuts.push(new T.Plane(new T.Vector3(0,1,0),-top+1.1));}
  if((view==='Plan'&&!overview)||top!==undefined)cuts.push(new T.Plane(new T.Vector3(0,-1,0),(top??s.level)+(view==='Plan'?4:7)));
  return cuts;
 },[s,view,top,overview]);
 const drawn=useMemo(()=>p.before?[p.data.original]:[...(p.retain?[p.data.retained]:[]),...p.data.parts.filter(v=>p.roles.includes(v.role))],[p.before,p.data,p.retain,p.roles]);
 const edgePlane=view==='Plan'?planes.at(-1):view==='Section'?planes[0]:undefined;
 return <BoardCanvas dpr={[1,1.5]} gl={{antialias:true}} onCreated={({gl})=>{gl.localClippingEnabled=true;}}>
 <color attach="background" args={['#132328']}/><ambientLight intensity={1.3}/><directionalLight position={[8,16,6]} intensity={2.4}/>
 <Camera study={s} view={view} overview={overview} source={p.source} data={p.data} eyeLevel={top}/>
 {p.before?<Surface data={p.data.original} planes={planes} color="#c5c4ba"/>:<>
 {p.retain&&<Surface data={p.data.retained} planes={planes} color="#a7a8a0" opacity={p.glass?.34:1}/>}
 {p.data.parts.filter(v=>p.roles.includes(v.role)).map((v,i)=><Surface key={i} data={v} planes={planes} color={p.program&&v.role==='floor'?(v.id.includes('fintech')?'#ad9ae0':({forum:'#7abdda',shop:'#d19a63',studio:'#c790ad',suite:'#77bca5'}[s.kind]??elementColors.floor)):elementColors[v.role]}
 opacity={v.role==='glazing'?0.52:p.glass&&['roof','envelope','partitions'].includes(v.role)?0.21:1} dy={view==='Exploded floors'&&top===undefined?v.storey*12:0}/>)}</>}
 {p.voids&&!p.before&&s.probes.filter(v=>!v.route).map(v=><group key={v.id}>{v.points.map((r,i)=><group key={i}>{[s.level,s.level+v.height].map(y=><Line key={y} points={[...r,r[0]].map(([x,z]):Point3=>[x,y+.04,z])} color="#72c6ca"/>)}{r.map(([x,z],j)=><Line key={j} points={[[x,s.level,z],[x,s.level+v.height,z]]} color="#72c6ca"/>)}</group>)}</group>)}
 {!p.before&&p.showReference&&<Surface data={p.data.original} planes={planes} color="#79b5c3" opacity={.12}/>}
 {p.voids&&!p.before&&p.airProfiles?.map(a=><group key={a.id}>{a.rings.map((r,i)=><group key={i}>{[a.y,a.y+a.height].map(y=><Line key={y} points={[...r,r[0]].map(([x,z]):Point3=>[x,y,z])} color="#72c6ca"/>)}{r.map(([x,z],j)=><Line key={j} points={[[x,a.y,z],[x,a.y+a.height,z]]} color="#72c6ca"/>)}</group>)}</group>)}
 {edgePlane&&!overview&&<CutEdges solids={drawn} plane={edgePlane}/>}
 {p.inventory&&<Cells items={samples} coarse/>}{p.prior&&<Cells items={previous}/>}
 {p.limits&&<RegionalContours source={p.source}/>}
 </BoardCanvas>;
}
