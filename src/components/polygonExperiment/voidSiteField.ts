import * as THREE from 'three';
import type {CrossSection,Manifold,ManifoldToplevel} from 'manifold-3d';
import {getLetterShape,getLetterVolumeGeometry} from '../../../vendor/architectural-board/src/components/letterGeometry3d';
import nativeVoid from '../../../vendor/architectural-board/scripts/source-void-field.cjs';
import nativeProfiles from '../../../vendor/architectural-board/scripts/source-profile-envelope.cjs';
import reference from './voidSiteReference.json';
import {candidates,siteMesh,type Letter} from './continuousFormation';
import type {HeightBand} from './compositionHeights';
import type {Point} from './territories';

type Own=<T extends {delete():void}>(s:T)=>T;
type Vec3=[number,number,number];
type Emit=(id:string,body:Manifold,sources:string[])=>void;
type Guide={letter:Letter;matrix:THREE.Matrix4;normal:THREE.Vector3;type:Letter['letter'];size:number};
type Wall={id:string;source:string;body:Manifold;start:Vec3[];end:Vec3[];normal:number[];tilt:number};
const perimeterPoses=reference.request.source.filter(p=>p.architecturalRole==='perimeter');
const interiorPoses=reference.request.source.filter(p=>p.architecturalRole==='interior');
const length=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

function guide(type:Letter['letter'],size:number,tilt:number,yaw:number,at:Vec3,id:string,origin:Point,datum:number):Guide{
 const matrix=new THREE.Matrix4().compose(new THREE.Vector3(...at),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt*Math.PI/180,0,yaw,'ZYX')),
  new THREE.Vector3(size/.92,size/.92,size/.92));
 const g=getLetterVolumeGeometry(type,12),a=g.getAttribute('position'),positions:number[]=[],indices:number[]=[];
 for(let i=0;i<a.count;i++){
  const p=new THREE.Vector3().fromBufferAttribute(a,i).applyMatrix4(matrix);
  positions.push(origin[0]+p.x,datum+p.z,origin[1]+p.y);
 }
 for(let i=0;i<(g.index?.count??a.count);i+=3)for(const j of [i,i+2,i+1])indices.push(g.index?.getX(j)??j);
 return {type,size,matrix,normal:new THREE.Vector3(0,0,1).applyMatrix3(new THREE.Matrix3().getNormalMatrix(matrix)).normalize(),
  letter:{id,letter:type,nominalSizeFeet:size,mesh:{positions,indices}}};
}

// Rule B uses the actual outer L/U/V edges. The sweep direction is the
// transformed source-face normal, not the global vertical axis.
function facade(api:ManifoldToplevel,g:Guide,top:number,own:Own){
 const shape=getLetterShape(g.type),center=new THREE.Box2().setFromPoints(shape.getPoints(16)).getCenter(new THREE.Vector2());
 const curves=g.type==='L'?shape.curves.slice(0,1):g.type==='U'?shape.curves.slice(1,3):shape.curves.slice(4,7);
 const profile=(nativeProfiles.featurePoints({curves},g.size/.92) as THREE.Vector2[])
  .map(p=>new THREE.Vector3(p.x-center.x,p.y-center.y,0).applyMatrix4(g.matrix));
 const {normal:n}=g,wall=.85;
 const at=(p:THREE.Vector3,z:number):Vec3=>[p.x+(z-p.z)*n.x/n.z,p.y+(z-p.z)*n.y/n.z,z];
 const sections=profile.map((p,i)=>{
  const before=profile[Math.max(0,i-1)],after=profile[Math.min(profile.length-1,i+1)];
  const tangent=new THREE.Vector2(after.x-before.x,after.y-before.y).normalize();
  const side=new THREE.Vector3(-tangent.y*wall/2,tangent.x*wall/2,0);
  return [at(p.clone().add(side),0),at(p.clone().sub(side),0),at(p.clone().add(side),top),at(p.clone().sub(side),top)];
 });
 const tiles=sections.slice(1).map((s,i)=>own(api.Manifold.hull([...sections[i],...s])));
 const cap=(i:number,j:number)=>[...sections[i],...sections[i].map((p,k):Vec3=>{
  const q=sections[j][k],f=Math.min(.25,.05/Math.max(.001,Math.hypot(q[0]-p[0],q[1]-p[1])));
  return p.map((v,axis)=>v+(q[axis]-v)*f) as Vec3;
 })];
 return {body:own(api.Manifold.union(tiles)),start:cap(0,1),end:cap(sections.length-1,sections.length-2)};
}

/** Study 41 site extension: native source contours/normals, one protected atrium
 * volume through all occupied levels. New source arrangements precede all solids. */
export function voidSiteField(api:ManifoldToplevel,domain:CrossSection,origin:Point,datum:number,height:number,
 bands:HeightBand[],label:Point,target:number|undefined,seed:number,own:Own,emit:Emit){
 const letters:Letter[]=[],staged:{id:string;body:Manifold;sources:string[]}[]=[];
 const walls:Wall[]=[],joints:{id:string;sources:string[];volume:number}[]=[];
 const floors:{id:string;bottom:number;top:number;region:string}[]=[];
 const atriums:{source:string;section:CrossSection;center:Point;area:number;delta:number;cutter:Manifold;cutting:Manifold;region:string;top:number}[]=[];
 const regions=bands.length?bands.map(b=>({id:b.id,cap:b.cap,shape:own(domain.intersect(b.section))})).filter(b=>b.shape.area()>.01):[{id:'field',cap:height,shape:domain}];
 const add=(id:string,body:Manifold,sources:string[])=>{if(!body.isEmpty())staged.push({id,body,sources});};
 const fits=(body:Manifold,land:CrossSection)=>own(own(body.project()).subtract(land)).area()<1e-6;
 for(const region of regions){
  const top=region.cap,land=region.shape,size=reference.request.preferredFeet;
  // Room for the full source, the normal sweep and its joint. A failed bay is
  // repositioned as source geometry; completed architecture is never clipped.
  const clearance=size*.8+Math.tan(10*Math.PI/180)*top+1;
  let route=own(land.offset(-clearance,'Round',2,24));
  if(route.isEmpty())route=own(land.offset(-size*.8-1,'Round',2,24));
  for(const [loopIndex,loop] of route.toPolygons().entries()){
   const lengths=loop.map((p,i)=>length(p,loop[(i+1)%loop.length])),total=lengths.reduce((a,b)=>a+b,0);
   if(total<size*2)continue;
   const count=Math.max(3,Math.ceil(total/(size*1.2))),local:Wall[]=[];
   for(let i=0;i<count;i++){
    let d=(i+.5)*total/count,k=0;while(k<loop.length-1&&d>lengths[k])d-=lengths[k++];
    const a=loop[k],b=loop[(k+1)%loop.length],heading=Math.atan2(b[1]-a[1],b[0]-a[0]);
    const pose=perimeterPoses[(i+Math.abs(seed))%perimeterPoses.length];
    const id=region.id+'/perimeter-'+loopIndex+'-'+i;
    const g=guide(pose.letter as Letter['letter'],size,pose.rx,heading+pose.rz*Math.PI/180,
     [a[0]+Math.cos(heading)*d,a[1]+Math.sin(heading)*d,2.5],id,origin,datum);
    const wall=facade(api,g,top,own);
    const glyphPlan=own(api.CrossSection.hull([Array.from({length:g.letter.mesh.positions.length/3},(_,j):Point=>
     [g.letter.mesh.positions[3*j]-origin[0],g.letter.mesh.positions[3*j+2]-origin[1]])]));
    if(!fits(wall.body,land)||own(glyphPlan.subtract(land)).area()>1e-6)continue;
    letters.push(g.letter);
    const record={id:id+'/face-normal wall',source:id,...wall,normal:g.normal.toArray(),tilt:pose.rx};
    local.push(record);walls.push(record);add(record.id,wall.body,[id]);
   }
   for(let i=0;i<local.length;i++){
    const a=local[i],b=local[(i+1)%local.length];
    // Join the closest actual source endpoints with a single ruled solid.
    const choices=[[a.start,b.start],[a.start,b.end],[a.end,b.start],[a.end,b.end]];
    choices.sort((p,q)=>Math.hypot(p[0][0][0]-p[1][0][0],p[0][0][1]-p[1][0][1])-Math.hypot(q[0][0][0]-q[1][0][0],q[0][0][1]-q[1][0][1]));
    const [from,to]=choices[0],body=own(api.Manifold.hull([...from,...to]));
    if(!fits(body,land))continue;
    const id=region.id+'/clean source-edge joint-'+loopIndex+'-'+i,sources=[a.source,b.source];
    add(id,body,sources);joints.push({id,sources,volume:body.volume()});
   }
  }
  // Native innerProfile resolves the real L quadrant and U/V mouth contours.
  // Interior letters retain Study 41's horizontal poses and 75/90/105-degree yaw.
  const pool=candidates(land,label),chosen:Point[]=[];
  const requested=target===undefined?Math.max(2,Math.ceil(land.area()/1800)):
   Math.max(2,Math.round(target*.25*land.area()/domain.area()));
  const obstacles=own(api.CrossSection.union(staged.filter(s=>s.id.startsWith(region.id+'/')).map(s=>own(s.body.project()))));
  const templates=new Map<string,{section:CrossSection;expanded:CrossSection;full:CrossSection;center:Point}>();
  for(let i=0;i<requested;i++){
   const pose=interiorPoses[i%interiorPoses.length],type=pose.letter as Letter['letter'];
   const ranked=pool.slice().sort((a,b)=>{
    const score=(p:Point)=>chosen.length?Math.min(...chosen.map(q=>length(p,q))):-length(p,label);
    return score(b)-score(a);
   });
   let entry:typeof atriums[number]|undefined;
   for(const {point,sourceSize} of [size,10,8].flatMap(sourceSize=>ranked.map(point=>({point,sourceSize})))){
    if(chosen.some(q=>length(point,q)<size*1.7))continue;
    const key=type+'/'+sourceSize;
    let template=templates.get(key);
    if(!template){
     const g=guide(type,sourceSize,0,pose.rz*Math.PI/180,[0,0,.75+sourceSize*.08],'template',origin,datum);
     const p=nativeVoid.innerProfile(api,{id:g.letter.id,p:{letter:type,scale:sourceSize/.92,scaleX:1,scaleY:1},matrix:g.matrix.toArray()});
     const section=own(p.cs) as CrossSection,expanded=own(section.offset(4,'Round',2,24));
     const full=own(api.CrossSection.hull([Array.from({length:g.letter.mesh.positions.length/3},(_,j):Point=>[g.letter.mesh.positions[3*j]-origin[0],g.letter.mesh.positions[3*j+2]-origin[1]])]));
     template={section,expanded,full,center:p.origin as Point};templates.set(key,template);
    }
    const expanded=template.expanded.translate(point),full=template.full.translate(point);
    const outside=expanded.subtract(land),glyphOutside=full.subtract(land),collision=expanded.intersect(obstacles);
    const fits=outside.area()<1e-7&&glyphOutside.area()<1e-7&&collision.area()<1e-7;
    for(const shape of [expanded,full,outside,glyphOutside,collision])shape.delete();
    if(!fits)continue;
    const section=own(template.section.translate(point));
    const g=guide(type,sourceSize,0,pose.rz*Math.PI/180,[point[0],point[1],.75+sourceSize*.08],region.id+'/atrium-'+i+'-'+type,origin,datum);
    letters.push(g.letter);chosen.push(point);
    entry={source:g.letter.id,section,center:[template.center[0]+point[0],template.center[1]+point[1]],area:section.area(),delta:0,cutter:undefined as unknown as Manifold,cutting:undefined as unknown as Manifold,region:region.id,top};
    atriums.push(entry);break;
   }
   if(!entry)break;
  }
  // A thin height-region sliver shares its floor with the adjoining region;
  // do not squeeze a source into it merely to put a separate shaft in each band.
  const sources=letters.filter(l=>l.id.startsWith(region.id+'/')).map(l=>l.id);
  // Only the ground contains an atrium court floor. Every elevated slab and
  // roof is cut by the SAME full-height protected volume below.
  const elevations=[.75];
  for(let z=15;z<top-2;z+=15)elevations.push(z);
  elevations.push(top);
  const supportedPieces=land.decompose().map(own).filter(piece=>walls.some(w=>w.id.startsWith(region.id+'/')&&own(own(w.body.project()).intersect(piece)).area()>.01));
  const supported=own(api.CrossSection.union(supportedPieces));
  for(const [i,z] of elevations.entries()){
   const plate=i?supported:land;
   if(plate.isEmpty())continue;
   const id=region.id+'/'+(i?'occupied deck-'+i:'ground concourse');
   add(id,own(own(plate.extrude(.75)).translate([0,0,z-.75])),sources);
   floors.push({id,bottom:z-.75,top:z,region:region.id});
  }
 }
 if(!atriums.length||!walls.length)throw Error('Void Field requires perimeter source walls and an open atrium.');
 for(const a of atriums){
  const neighbor=atriums.filter(b=>b!==a).sort((b,c)=>length(a.center,b.center)-length(a.center,c.center))[0]??a;
  a.delta=.35*Math.max(-.2,Math.min(.2,(Math.sqrt(neighbor.area/a.area)-1)*.25));
  const bottom=.75,upper=a.top+.05,scale=(z:number)=>1+a.delta*(z-15)/a.top;
  const local=own(a.section.translate([-a.center[0],-a.center[1]]));
  const sweep=(profile:CrossSection)=>own(own(own(profile.scale(scale(bottom))).extrude(upper-bottom,0,0,[scale(upper)/scale(bottom),scale(upper)/scale(bottom)]))
   .translate([a.center[0],a.center[1],bottom]));
  a.cutter=sweep(local);
  a.cutting=sweep(own(local.offset(.001,'Round',2,32)));
  // Low edge upstands leave the floor-to-atrium opening unobstructed. No
  // opaque tube surrounds the void and no intermediate court floor caps it.
  for(const f of floors.filter(f=>f.region===a.region&&f.top>1&&f.top<a.top)){
   const outer=own(own(local.scale(scale(f.top))).offset(.85,'Round',2,32));
   const inner=own(local.scale(scale(f.top)));
   const ring=own(outer.subtract(inner));
   add(a.source+'/floor-edge-'+f.top,own(own(ring.extrude(.25)).translate([a.center[0],a.center[1],f.top])),[a.source]);
  }
 }
 const cuts=own(api.Manifold.union(atriums.map(a=>a.cutting)));
 const finished=staged.map(s=>({...s,body:own(s.body.subtract(cuts))}));
 for(const s of finished)emit(s.id,s.body,s.sources);
 const final=own(api.Manifold.union(finished.map(s=>s.body)));
 const daylight=atriums.map(a=>{
  const core=own(a.section.offset(-.3,'Round',2,24));
  const points=candidates(core,a.center),ray=points.find(p=>a.cutter.rayCast([p[0],p[1],0],[p[0],p[1],a.top+1]).length===2&&final.rayCast([p[0],p[1],.8],[p[0],p[1],a.top+1]).length===0);
  const views=floors.filter(f=>f.region===a.region&&f.top<a.top).map(f=>{
   const outline=a.section.toPolygons()[0];
   let witness:{from:Vec3;to:Vec3;foot:Vec3}|undefined;
   for(let i=0;i<outline.length;i++){
    const p=outline[i],q=outline[(i+1)%outline.length],d=length(p,q);if(d<.2)continue;
    const mid:Point=[(p[0]+q[0])/2,(p[1]+q[1])/2],out:Point=[(q[1]-p[1])/d,(p[0]-q[0])/d];
    const from:Vec3=[mid[0]+out[0]*2,mid[1]+out[1]*2,f.top+4];
    const to:Vec3=[mid[0]-out[0]*.7,mid[1]-out[1]*.7,f.top+4];
    if(final.rayCast(from,to).length===0&&final.rayCast([from[0],from[1],f.top+.1],[from[0],from[1],f.bottom-.1]).length){witness={from,to,foot:[from[0],from[1],(f.top+f.bottom)/2]};break;}
   }
   return {floor:f.id,clear:!!witness,...witness};
  });
  const obstruction=own(final.intersect(a.cutter)).volume();
  if(!ray||views.some(v=>!v.clear)||obstruction>1e-7)throw Error('Void Field atrium failed its all-floor opening or sky-path check: '+a.source);
  return {source:a.source,areaFeet2:a.area,taperDelta:a.delta,remainingObstructionFeet3:obstruction,skyRay:ray,views,cutter:siteMesh(a.cutter,origin,datum)};
 });
 return {letters,report:{version:'void-field-site/2',studyId:reference.studyId,daylightPerformanceVerified:false,
  floors,atriums:daylight,walls:walls.map(w=>({id:w.id,source:w.source,normal:w.normal,tiltDegrees:w.tilt})),joints}};
}
