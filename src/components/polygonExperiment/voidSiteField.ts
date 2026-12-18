import * as THREE from 'three';
import type {CrossSection,Manifold,ManifoldToplevel} from 'manifold-3d';
import {getLetterShape,getLetterVolumeGeometry} from '../../../vendor/architectural-board/src/components/letterGeometry3d';
import nativeVoid from '../../../vendor/architectural-board/scripts/source-void-field.cjs';
import nativeProfiles from '../../../vendor/architectural-board/scripts/source-profile-envelope.cjs';
import reference from './voidSiteReference.json';
import {candidates,siteMesh,type Letter} from './continuousFormation';
import type {HeightBand} from './compositionHeights';
import type {Point} from './territories';
import {distancePointToSegment} from '../siteDevelopment/geometry';

type Own=<T extends {delete():void}>(s:T)=>T;
type Vec3=[number,number,number];
type Emit=(id:string,body:Manifold,sources:string[])=>void;
type Guide={letter:Letter;matrix:THREE.Matrix4;normal:THREE.Vector3;type:Letter['letter'];size:number};
type DeckSupport={body:Manifold;inward:Point};
type Wall=DeckSupport&{id:string;source:string;plan:CrossSection;start:Vec3[];end:Vec3[];normal:number[];tilt:number};
const perimeterPoses=reference.request.source.filter(p=>p.architecturalRole==='perimeter');
const interiorPoses=reference.request.source.filter(p=>p.architecturalRole==='interior');
const length=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const autoBayFeet=5.75;
const maxJointReach=9;
const deckThickness=.75;
const openEdgeSetback=8;
const occupiedLevelHeight=15;
const minOpenRunFeet=16;

function randomSequence(seed:number){
 let state=seed>>>0;
 return ()=>{
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  return state/4294967296;
 };
}

function endpointGap(a:Vec3[],b:Vec3[]){
 // Use both ends of the vertical sweep. Joining a short bottom gap alone
 // can produce a broad infill where two walls lean in opposite directions.
 return Math.max(Math.hypot(a[0][0]-b[0][0],a[0][1]-b[0][1]),
  Math.hypot(a[2][0]-b[2][0],a[2][1]-b[2][1]));
}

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
function facadeSections(g:Guide,bottom:number,top:number){
 const shape=getLetterShape(g.type),center=new THREE.Box2().setFromPoints(shape.getPoints(16)).getCenter(new THREE.Vector2());
 const curves=g.type==='L'?shape.curves.slice(0,1):g.type==='U'?shape.curves.slice(1,3):shape.curves.slice(4,7);
 const profile=(nativeProfiles.featurePoints({curves},g.size/.92) as THREE.Vector2[])
  .map(p=>new THREE.Vector3(p.x-center.x,p.y-center.y,0).applyMatrix4(g.matrix));
 const {normal:n}=g,wall=.85;
 const at=(p:THREE.Vector3,z:number):Vec3=>[p.x+(z-p.z)*n.x/n.z,p.y+(z-p.z)*n.y/n.z,z];
 return profile.map((p,i)=>{
  const before=profile[Math.max(0,i-1)],after=profile[Math.min(profile.length-1,i+1)];
  const tangent=new THREE.Vector2(after.x-before.x,after.y-before.y).normalize();
  const side=new THREE.Vector3(-tangent.y*wall/2,tangent.x*wall/2,0);
  return [at(p.clone().add(side),bottom),at(p.clone().sub(side),bottom),at(p.clone().add(side),top),at(p.clone().sub(side),top)];
 });
}

function facade(api:ManifoldToplevel,sections:Vec3[][],own:Own){
 const tiles=sections.slice(1).map((s,i)=>own(api.Manifold.hull([...sections[i],...s])));
 const cap=(i:number,j:number)=>[...sections[i],...sections[i].map((p,k):Vec3=>{
  const q=sections[j][k],f=Math.min(.25,.05/Math.max(.001,Math.hypot(q[0]-p[0],q[1]-p[1])));
  return p.map((v,axis)=>v+(q[axis]-v)*f) as Vec3;
 })];
 return {body:own(api.Manifold.union(tiles)),start:cap(0,1),end:cap(sections.length-1,sections.length-2)};
}

function atWallLevel(points:Vec3[],bottom:number,top:number):Vec3[]{
 return points.map(([x,y,z],i)=>{
  // Every section stores two edge points at the base and their two counterparts at the top.
  const lower=i%4<2;
  const [qx,qy,qz]=points[lower?i+2:i-2],height=lower?bottom:top;
  const t=(height-z)/(qz-z);
  return [x+(qx-x)*t,y+(qy-y)*t,height];
 });
}

function openRuns(samples:boolean[]){
 const firstCovered=samples.findIndex(open=>!open);
 const runs:number[][]=[];
 let run:number[]=[];
 for(let k=1;k<=samples.length;k++){
  const i=(firstCovered+k)%samples.length;
  if(samples[i])run.push(i);
  else if(run.length){runs.push(run);run=[];}
 }
 if(run.length)runs.push(run);
 return runs;
}

function boundaryRuns(ring:Point[]){
 const edges=ring.map((a,i)=>({a,b:ring[(i+1)%ring.length]})).map(edge=>({...edge,feet:length(edge.a,edge.b)}))
  .filter(edge=>edge.feet>1e-6);
 const total=edges.reduce((sum,edge)=>sum+edge.feet,0);
 function at(distance:number):Point{
  for(const {a,b,feet} of edges){
   if(distance<=feet)return [a[0]+(b[0]-a[0])*distance/feet,a[1]+(b[1]-a[1])*distance/feet];
   distance-=feet;
  }
  return ring[0];
 }
 return {total,at};
}

function deckPlan(api:ManifoldToplevel,land:CrossSection,levelBoundary:CrossSection,
 supports:DeckSupport[],top:number,own:Own){
 // The interior plate stays behind open bays. At a wall, extend only to the
 // actual bearing section across the slab thickness, including clean joints.
 const inset=own(levelBoundary.offset(-openEdgeSetback,'Round',2,24));
 const core=own(land.intersect(inset));
 if(core.isEmpty())return core;
 const receivers:CrossSection[]=[],contacts:CrossSection[]=[];
 for(const {body,inward} of supports){
  const low=own(body.slice(top-deckThickness+.01));
  const high=own(body.slice(top-.01));
  const contact=own(low.intersect(high));
  if(contact.isEmpty())continue;
  if(own(contact.intersect(core)).area()>.01){
   contacts.push(contact);
   receivers.push(contact);
   continue;
  }
  for(const reach of [3,6,9,12]){
   const receiver=own(api.CrossSection.hull([contact,own(contact.translate([reach*inward[0],reach*inward[1]]))]));
   const inside=own(receiver.intersect(land));
   if(own(inside.intersect(core)).area()<=.05)continue;
   contacts.push(contact);
   receivers.push(inside);
   break;
  }
 }
 if(!contacts.length)return own(new api.CrossSection([]));
 const seats=own(api.CrossSection.union(contacts));
 const assembled=own(api.CrossSection.union([core,...receivers]));
 const edgeBand=own(levelBoundary.offset(-4,'Round',2,24));
 const supportedEdge=own(seats.offset(2,'Round',2,16));
 const allowed=own(edgeBand.add(supportedEdge));
 const finished=own(assembled.intersect(allowed));
 return own(api.CrossSection.union(finished.decompose().map(own)
  .filter(piece=>own(piece.intersect(seats)).area()>.01)));
}

/** Study 41 site extension: native source contours/normals, one protected atrium
 * volume through all occupied levels. New source arrangements precede all solids. */
export function voidSiteField(api:ManifoldToplevel,domain:CrossSection,origin:Point,datum:number,height:number,
 bands:HeightBand[],label:Point,target:number|undefined,seed:number,own:Own,emit:Emit){
 const letters:Letter[]=[],staged:{id:string;body:Manifold;sources:string[]}[]=[];
 const walls:Wall[]=[],joints:{id:string;sources:string[];volume:number}[]=[];
 const floors:{id:string;bottom:number;top:number;region:string}[]=[];
 const atriums:{source:string;section:CrossSection;center:Point;area:number;delta:number;cutter:Manifold;cutting:Manifold;region:string;top:number}[]=[];
 const regions=bands.length?bands.map(b=>({id:b.id,cap:b.cap,shape:own(domain.intersect(b.section))})).filter(b=>b.shape.area()>1e-7):[{id:'field',cap:height,shape:domain}];
 const add=(id:string,body:Manifold,sources:string[])=>{if(!body.isEmpty())staged.push({id,body,sources});};
 const fits=(body:Manifold,land:CrossSection)=>own(own(body.project()).subtract(land)).area()<1e-6;
 const edgePoints=(boundary:CrossSection)=>boundary.toPolygons().flatMap(ring=>ring.map((a,i)=>[a,ring[(i+1)%ring.length]] as const));
 const exterior=edgePoints(domain);
 const nearEdge=(p:Point,edges:ReturnType<typeof edgePoints>)=>edges.some(([a,b])=>distancePointToSegment(p,a,b)<.8);
 const levelBoundaries=new Map<number,CrossSection>();
 function levelBoundary(z:number){
  const cached=levelBoundaries.get(z);
  if(cached)return cached;
  const boundary=own(api.CrossSection.union(regions.filter(r=>r.cap>=z).map(r=>r.shape)));
  levelBoundaries.set(z,boundary);
  return boundary;
 }
 for(const [regionIndex,region] of regions.entries()){
  const top=region.cap,land=region.shape,size=reference.request.preferredFeet;
  const supports:DeckSupport[]=[];
  const random=randomSequence(seed+Math.imul(regionIndex+1,2654435761));
  // Walk the real slab edges. The source and its entire tilted sweep govern
  // the inset at each bay, including on small runs and at concave corners.
  const loops=own(land.simplify(.35)).toPolygons().map(boundaryRuns);
  const routeLength=loops.reduce((sum,loop)=>sum+loop.total,0);
  const wallTemplates=new Map<string,{guide:Guide;sections:Vec3[][];hull:Point[];outerY:number}>();
  const secondBottom=occupiedLevelHeight-deckThickness;
  const secondTop=Math.min(top,2*occupiedLevelHeight);
  const secondEdges=secondTop>occupiedLevelHeight+2?edgePoints(levelBoundary(secondTop)):[];
  function placeWall(id:string,anchor:Point,heading:number,bottom:number,ceiling:number){
    const c=Math.cos(heading),s=Math.sin(heading);
    const poseStart=Math.floor(random()*perimeterPoses.length);
    // Fit an intact letter before making a wall. Smaller guides can round a
    // tighter bend without stretching a letter or trimming its wall.
    for(const nominal of [7,5.5,4,3]){
     for(let option=0;option<perimeterPoses.length;option++){
      const poseIndex=(poseStart+option)%perimeterPoses.length;
      const pose=perimeterPoses[poseIndex];
      const key=[nominal,poseIndex,bottom,ceiling].join('/');
      let template=wallTemplates.get(key);
      if(!template){
       const g=guide(pose.letter as Letter['letter'],nominal,pose.rx,pose.rz*Math.PI/180,[0,0,bottom+2.5],id,[0,0],0);
       const sections=facadeSections(g,bottom,ceiling);
       const points:Point[]=sections.flat().map(([x,y])=>[x,y]);
       const glyph=g.letter.mesh.positions;
       for(let j=0;j<glyph.length;j+=3)points.push([glyph[j],glyph[j+2]]);
       const hull=own(api.CrossSection.hull([points])).toPolygons()[0];
       template={guide:g,sections,hull,outerY:Math.min(...hull.map(p=>p[1]))};
       wallTemplates.set(key,template);
      }
      const {guide:g,sections,hull,outerY}=template;
      for(const clearance of [.15,.8,1.8,3.5]){
       const inset=clearance-outerY;
       const sitePoint=(x:number,y:number):Point=>[anchor[0]+c*x-s*(y+inset),anchor[1]+s*x+c*(y+inset)];
       const candidate=new api.CrossSection([hull.map(([x,y])=>sitePoint(x,y))],'NonZero');
       const outside=candidate.subtract(land),contained=outside.area()<1e-6;
       outside.delete();candidate.delete();
       if(!contained)continue;
       const wall=facade(api,sections.map(section=>section.map(([x,y,z]):Vec3=>[...sitePoint(x,y),z])),own);
       const plan=own(wall.body.project());
       // Sloping neighbours can overlap in plan at different heights. Only
       // reject a crossing where the swept panels actually share material.
       if(walls.some(other=>{
        const overlap=plan.intersect(other.plan);
        const mayCross=overlap.area()>1e-5;
        overlap.delete();
        if(!mayCross)return false;
        const shared=wall.body.intersect(other.body);
        const clashes=shared.volume()>(ceiling-bottom)*.6;
        shared.delete();
        return clashes;
       }))continue;
       const points=g.letter.mesh.positions,positions:number[]=[];
       for(let j=0;j<points.length;j+=3){
        const [x,y]=sitePoint(points[j],points[j+2]);
        positions.push(origin[0]+x,datum+points[j+1],origin[1]+y);
       }
       const n=g.normal;
       const record:Wall={id:id+'/face-normal wall',source:id,...wall,plan,inward:[-s,c],
        normal:[c*n.x-s*n.y,s*n.x+c*n.y,n.z],tilt:pose.rx};
       letters.push({...g.letter,id,mesh:{positions,indices:g.letter.mesh.indices}});
       walls.push(record);supports.push(record);add(record.id,wall.body,[id]);
       return record;
      }
     }
    }
  }
  function joinWalls(id:string,a:Wall,b:Wall,bottom:number,ceiling:number){
   // Reconstruct the shared ends of the source sweeps within the same storey.
   const ends=(w:Wall)=>[atWallLevel(w.start,bottom,ceiling),atWallLevel(w.end,bottom,ceiling)];
   const fromEnds=ends(a),toEnds=ends(b);
   const choices=fromEnds.flatMap(from=>toEnds.map((to):[Vec3[],Vec3[]]=>[from,to]));
   choices.sort((p,q)=>endpointGap(...p)-endpointGap(...q));
   const [from,to]=choices[0];
   if(endpointGap(from,to)>maxJointReach)return;
   const body=own(api.Manifold.hull([...from,...to]));
   if(!fits(body,land)||[a,b].some(w=>own(body.intersect(w.body)).volume()<=.001))return;
   const sources=[a.source,b.source];
   add(id,body,sources);joints.push({id,sources,volume:body.volume()});
   const dx=a.inward[0]+b.inward[0],dy=a.inward[1]+b.inward[1],norm=Math.hypot(dx,dy);
   supports.push({body,inward:norm>.01?[dx/norm,dy/norm]:a.inward});
  }
  let secondBudget=target===undefined?Infinity:Math.floor(target*.1*land.area()/domain.area());
  for(const [loopIndex,{total,at}] of loops.entries()){
   if(total<4)continue;
   const layoutCount=Math.ceil(total/autoBayFeet);
   const count=target===undefined?layoutCount:
    Math.min(layoutCount,Math.max(1,Math.round(target*.75*land.area()/domain.area()*total/routeLength)));
   const pitch=total/count;
   const headingAt=(station:number)=>{
    const before=at(Math.max(0,station-2)),after=at(Math.min(total,station+2));
    return Math.atan2(after[1]-before[1],after[0]-before[0]);
   };
   const placed:{wall:Wall;station:number;second:boolean}[]=[];
   const local=Array.from({length:count},(_,i)=>{
    const station=(i+.38+.24*random())*pitch,anchor=at(station);
    if(!nearEdge(anchor,exterior))return;
    const wall=placeWall(region.id+'/perimeter-'+loopIndex+'-'+i,anchor,headingAt(station),0,top);
    if(wall)placed.push({wall,station,second:false});
    return wall;
   });
   for(let i=0;i<count&&count>1;i++){
    const a=local[i],b=local[(i+1)%count];
    if(a&&b&&i%11!==9)joinWalls(region.id+'/clean source-edge joint-'+loopIndex+'-'+i,a,b,0,top);
   }
   if(!secondEdges.length||!secondBudget)continue;
   // Keep the base and normal façade breaks. Fit extra source guides only to
   // long open stretches exposed at the second storey, including height steps.
   const facade=own(api.Manifold.union(supports.map(s=>s.body)));
   const z=secondTop-2,spacing=total/layoutCount;
   const samples=Array.from({length:layoutCount},(_,i)=>{
    const station=(i+.5)*spacing,anchor=at(station),heading=headingAt(station);
    const nx=-Math.sin(heading),ny=Math.cos(heading);
    const [x,y]=anchor;
    const open=nearEdge(anchor,secondEdges)&&!facade.rayCast([x-nx*.5,y-ny*.5,z],[x+nx*9,y+ny*9,z]).length;
    return {anchor,station,heading,open};
   });
   const runs=openRuns(samples.map(s=>s.open)).filter(run=>run.length*spacing>=minOpenRunFeet);
   for(const run of runs.sort((a,b)=>b.length-a.length))for(const i of run){
    if(!secondBudget)break;
    const {anchor,station,heading}=samples[i];
    const wall=placeWall(region.id+'/perimeter-'+loopIndex+'-second-'+i,anchor,heading,secondBottom,secondTop);
    if(wall){placed.push({wall,station,second:true});secondBudget--;}
   }
   placed.sort((a,b)=>a.station-b.station);
   for(let i=0;i<placed.length&&placed.length>1;i++){
    const a=placed[i],b=placed[(i+1)%placed.length];
    if(a.second||b.second)joinWalls(region.id+'/clean source-edge joint-'+loopIndex+'-second-'+i,a.wall,b.wall,secondBottom,secondTop);
   }
  }
  const elevations:number[]=[];
  for(let z=occupiedLevelHeight;z<top-2;z+=occupiedLevelHeight)elevations.push(z);
  elevations.push(top);
  const plates=elevations.flatMap(z=>{
   const plan=deckPlan(api,land,levelBoundary(z),supports,z,own);
   return plan.area()>.01?[{z,plan}]:[];
  });
  // Seat interior guides where their voids and walks fit the supported decks.
  const occupied=plates.length?own(api.CrossSection.intersection(plates.map(p=>p.plan))):undefined;
  // Native innerProfile resolves the real L quadrant and U/V mouth contours.
  // Interior letters retain Study 41's horizontal poses and 75/90/105-degree yaw.
  const pool=candidates(land,label),chosen:Point[]=[];
  const requested=target===undefined?Math.max(2,Math.ceil(land.area()/1800)):
   Math.max(2,Math.round(target*.25*land.area()/domain.area()));
  const obstacles=own(api.CrossSection.union(staged.filter(s=>s.id.startsWith(region.id+'/')).map(s=>own(s.body.project()))));
  const templates=new Map<string,{section:CrossSection;expanded:CrossSection;full:CrossSection;center:Point}>();
  for(let i=0;i<requested;i++){
   if(!occupied||occupied.isEmpty())break;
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
    const outside=expanded.subtract(occupied),glyphOutside=full.subtract(land),collision=expanded.intersect(obstacles);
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
  floors.push({id:region.id+'/ground concourse',bottom:0,top:.75,region:region.id});
  for(const [i,{z,plan}] of plates.entries()){
   const id=region.id+'/occupied deck-'+(i+1);
   add(id,own(own(plan.extrude(deckThickness)).translate([0,0,z-deckThickness])),sources);
   floors.push({id,bottom:z-deckThickness,top:z,region:region.id});
  }
 }
 if(!atriums.length||!walls.length)throw Error('Void Field requires perimeter source walls and an open atrium.');
 // One ground plate at the common datum keeps height-region seams joined.
 add('ground concourse',own(domain.extrude(.75)),letters.map(letter=>letter.id));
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
 return {letters,report:{version:'void-field-site/6',studyId:reference.studyId,daylightPerformanceVerified:false,
  floors,atriums:daylight,walls:walls.map(w=>({id:w.id,source:w.source,normal:w.normal,tiltDegrees:w.tilt})),joints}};
}
