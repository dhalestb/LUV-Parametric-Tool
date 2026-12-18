import {letterEdgePlate} from './letterEdgePlate';
import type {CrossSection,Manifold,ManifoldToplevel} from 'manifold-3d';
import {type Letter,type SourceStudy} from './continuousFormation';
import {getLetterShape,getLetterVolumeGeometry} from '../../../vendor/architectural-board/src/components/letterGeometry3d';
import type {HeightBand} from './compositionHeights';
import type {Point} from './territories';

type Own=<T extends {delete():void}>(shape:T)=>T;
type Mesh=Letter['mesh'];
const studyId='51c37bd5-0170-47a5-8184-5961d97e7e3a';
export const plateStudyHash='3c63b4c558cc797a59805f03eaa7843ce6b139a6acf9a3fd16643c37184e0f36';
let cached:Promise<SourceStudy>|undefined;

async function loadStudy135():Promise<SourceStudy>{
  const urls=['/experiment-designs/2f90f039-ae47-40b3-bf20-272b1772cc42/rule-a.json',
    '/experiment-architecture/12a20c9e2aec7159b55966ffedac4f4cc70a4f3d2e35169efaf6a67741144fe1.json'];
  const [orientation,architecture]=await Promise.all(urls.map(async url=>{
    const response=await fetch(url);
    if(!response.ok)throw Error('Study 135 could not be loaded.');
    return response.json();
  }));
  if(architecture.provenance.study135?.studyId!==studyId||architecture.provenance.study135.nativeArchitectureHash!==plateStudyHash||
    architecture.parentGeometryHash!==orientation.geometryHash||architecture.components.length!==19||orientation.components.length!==15)
    throw Error('Study 135 is missing its matched letter and architectural records.');
  return {letters:orientation.components,components:architecture.components};
}

export function study135(){
  return cached??=loadStudy135().catch(error=>{cached=undefined;throw error;});
}

type Vec3=[number,number,number];
type Glyph=Letter['letter'];
type Station={at:Point;tangent:Point;out:Point;letter:Letter;outer:Vec3[];inner:Point[];level:number};
type Course={name:string;stations:Station[];wall:Manifold;plan:CrossSection;joints:Map<Station,Manifold>;floor:number;piece:CrossSection};
const add=(p:Point,v:Point,d:number):Point=>[p[0]+v[0]*d,p[1]+v[1]*d];
const dist=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mid=(a:Point,b:Point):Point=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
const direction=(a:Point,b:Point):Point=>[(b[0]-a[0])/dist(a,b),(b[1]-a[1])/dist(a,b)];
const dot=(a:Point,b:Point)=>a[0]*b[0]+a[1]*b[1];

function stationsAlong(ring:Point[],pitch:number){
  const stations:Point[]=[];
  for(const [i,a] of ring.entries()){
    const b=ring[(i+1)%ring.length],length=dist(a,b);
    if(length<.35)continue;
    const count=Math.max(1,Math.ceil(length/pitch)),axis=direction(a,b);
    for(let j=0;j<count;j++)stations.push(add(a,axis,length*j/count));
  }
  return stations;
}

function guide(station:Point,tangent:Point,id:string,type:Glyph,size:number,floor:number,origin:Point,datum:number,level:number):Station{
  const out:Point=[tangent[1],-tangent[0]];
  const shape=getLetterShape(type);
  const upright=type!=='U',lean=(type==='U'?5:type==='L'?3:0)*Math.PI/180;
  const inner=shape.curves[type==='U'?5:2];
  const profile=type==='U'?
    Array.from({length:9},(_,i)=>{
      const t=1/3+i/24;
      return shape.curves[t<.5?1:2].getPoint(t<.5?t*2:(t-.5)*2);
    }):Array.from({length:9},(_,i)=>shape.curves[type==='L'?5:6].getPoint(i/8));
  const radial=(x:number,y:number)=>upright?-x:-y;
  const vertical=(x:number,y:number)=>upright?y:-x;
  const crest=Math.max(...profile.map(p=>radial(p.x,p.y)));
  const reference=type==='V'?-.18:vertical(inner.getPoint(0).x,inner.getPoint(0).y);
  function transform(x:number,y:number,z:number):Vec3{
    const rise=(vertical(x,y)-reference)*size;
    const along=z*size*Math.cos(lean)+rise*Math.sin(lean);
    const p=add(add(station,out,(radial(x,y)-crest)*size),tangent,along);
    return [p[0],p[1],floor+rise*Math.cos(lean)-z*size*Math.sin(lean)];
  }
  const geometry=getLetterVolumeGeometry(type,12),attr=geometry.getAttribute('position');
  const positions:number[]=[],indices:number[]=[];
  for(let i=0;i<attr.count;i++){
    const [x,z,y]=transform(attr.getX(i),attr.getY(i)-(upright?0:.015),attr.getZ(i));
    positions.push(origin[0]+x,datum+y,origin[1]+z);
  }
  // Store triangle winding in the Y-up site frame.
  for(let i=0;i<(geometry.index?.count??attr.count);i+=3)
    for(const j of [i,i+2,i+1])indices.push(geometry.index?.getX(j)??j);
  const outer=profile.map(p=>transform(p.x,p.y,0)).sort((a,b)=>a[2]-b[2]);
  return {at:station,tangent,out,letter:{id,letter:type,nominalSizeFeet:size*.92,mesh:{positions,indices}},outer,
    inner:type==='V'?[]:[0,1].map(t=>{const p=inner.getPoint(t),[x,z]=transform(p.x,p.y,0);return [x,z];}),level};
}

export function insertedSitePlate(api:ManifoldToplevel,land:CrossSection,origin:Point,datum:number,height:number,bands:HeightBand[],
  study:SourceStudy,target:number|undefined,limit:number,_label:Point,slab:number,own:Own,
  build:(id:string,plan:CrossSection,lo:number,hi:number,ids:string[])=>void,emit:(id:string,s:Manifold,ids:string[])=>void){
  const regions=bands.length?bands.map(b=>({section:own(land.intersect(b.section)),cap:b.cap})).filter(r=>r.section.area()>.001):[{section:land,cap:height}];
  const letters:Letter[]=[],courses:Course[]=[];
  const pitch=target===undefined?28:Math.max(16,Math.min(40,4000/target));
  const pierGuide=study.letters.find(l=>l.id==='L-15')!;
  const nativeBase=Math.min(...study.components!.find(p=>p.id==='corner-pier-L-15')!.mesh.positions.filter((_,i)=>i%3===1));
  const templateFloors=study.components!.filter(p=>p.id.startsWith('plate-')).map(p=>Math.max(...p.mesh.positions.filter((_,i)=>i%3===1))-nativeBase);
  const scale=Math.min(1,height/16);
  const span=13*scale;
  for(const [level,elevation] of templateFloors.entries()){
    const floor=elevation*scale;
    // Keep the native level spacing. Drop a full lift where the local cap
    // cannot take the exterior letter profile above its inner-edge datum.
    const active=regions.filter(r=>r.cap>=floor+span*.64+.25);
    if(!active.length)continue;
    const domain=own(api.CrossSection.union(active.map(r=>r.section)));
    for(const [pieceIndex,piece] of domain.decompose().map(own).entries()){
      if(piece.area()<2)continue;
      const route=own(own(piece.offset(-1.75,'Miter',2)).simplify(.85));
      const head= floor+span*.64+.24;
      const legal=own(piece.extrude(head));
      for(const [loopIndex,ring] of route.toPolygons().entries()){
        const points=stationsAlong(ring,pitch);
        if(points.length<3)continue;
        const name='course-'+(level+1)+'/piece-'+(pieceIndex+1)+'/loop-'+(loopIndex+1);
        const loop=points.map((at,i)=>{
          const previous=points[(i+points.length-1)%points.length],next=points[(i+1)%points.length];
          const incoming=direction(previous,at),outgoing=direction(at,next);
          const axis:Point=[incoming[0]+outgoing[0],incoming[1]+outgoing[1]];
          const tangent=Math.hypot(...axis)>.05?direction([0,0],axis):outgoing;
          const type:Glyph=(['L','U','V'] as const)[(i+level)%3];
          const id='inserted-plate/'+name+'/joint-'+(i+1)+'-'+type;
          // Use the entire letter, checking every face against the legal
          // territory. Tight site corners can use a smaller source letter.
          for(const factor of [1,.75,.5,.3]){
            const placed=guide(at,tangent,id,type,span*factor,floor,origin,datum,level);
            const local=placed.letter.mesh.positions.flatMap((x,i,a):Point[]=>i%3===0?[[x-origin[0],a[i+2]-origin[1]]]:[]);
            const hull=api.CrossSection.hull([local]),outside=hull.subtract(piece),fits=outside.area()<1e-6;
            outside.delete();hull.delete();
            if(fits)return placed;
          }
          throw Error('An Inserted Horizontal Plate letter cannot fit the site at '+name+' joint '+(i+1)+'.');
        });
        letters.push(...loop.map(s=>s.letter));
        const panels:Manifold[]=[],adjacent=new Map<Station,Manifold[]>();
        for(const [i,a] of loop.entries()){
          const b=loop[(i+1)%loop.length];
          const axis=direction(a.at,b.at),normal:Point=[axis[1],-axis[0]];
          const tile=(s:Station,k:number,side:number):Vec3[]=>{
            const [x,y,z]=s.outer[k],offset=s===a?-.06:.06;
            return [-1,1].map(sign=>{
              const p=add(add([x,y],normal,sign*slab/2),axis,offset);
              return [p[0],p[1],Math.max(.03,z+side*.12)];
            });
          };
          const strips:Manifold[]=[];
          for(let k=1;k<a.outer.length;k++){
            const raw=own(api.Manifold.hull([...tile(a,k-1,-1),...tile(a,k,1),...tile(b,k-1,-1),...tile(b,k,1)]));
            strips.push(raw);
          }
          const wall=own(own(api.Manifold.union(strips)).intersect(legal));
          if(wall.isEmpty())continue;
          panels.push(wall);for(const station of [a,b])adjacent.set(station,[...(adjacent.get(station)??[]),wall]);emit(name+'/joined wall segment '+(i+1),wall,[a.letter.id,b.letter.id]);
        }
        if(!panels.length)continue;
        const wall=own(api.Manifold.union(panels));
        const joints=new Map([...adjacent].map(([station,panels])=>[station,own(api.Manifold.union(panels))]));
        courses.push({name,stations:loop,wall,plan:own(wall.project()),joints,floor,piece});
      }
    }
  }
  if(!courses.length)throw Error('No Study 135 lift fits the site height and width.');

  // A plate starts at the inner edges of two upright letters. Each end is
  // carried to its finished wall at that joint, at the common plate elevation.
  for(const course of courses){
    const {stations,floor,joints,piece,name}=course;
    const thickness=Math.min(slab,.75);
    const receivers=stations.filter(s=>s.inner.length&&joints.has(s));
    const used:Point[]=[];
    for(const a of receivers){
      if(used.some(p=>dist(p,a.at)<18))continue;
      const candidates=receivers.filter(b=>{
        const span=dist(a.at,b.at);
        if(span<7||span>115||used.some(p=>dist(p,b.at)<13))return false;
        const toward=direction(a.at,b.at);
        return dot(toward,a.out)<-.22&&dot(toward,b.out)>.22;
      }).sort((b,c)=>dist(a.at,b.at)-dist(a.at,c.at));
      for(const b of candidates){
        // The source inner edges set the span and its width; finish both
        // full-width ends against their actual joined wall segments.
        const width=Math.max(3,Math.min(7,(dist(a.inner[0],a.inner[1])+dist(b.inner[0],b.inner[1]))/2));
        const plate=letterEdgePlate(api,{at:a.at,body:joints.get(a)!},{at:b.at,body:joints.get(b)!},
          width,floor-thickness,floor,piece,own);
        if(!plate)continue;
        emit(name+'/inserted horizontal plate '+(1+used.length/2),plate,[a.letter.id,b.letter.id]);
        used.push(a.at,b.at);
        break;
      }
    }
  }

  // Select actual bearing stations first, then maximize the distance to the
  // piers already chosen. A recessed high lift gets its own pier where needed.
  const supportCandidates=courses.flatMap(course=>course.stations.map(s=>({s,course})));
  const pierShape=getLetterShape('L'),pierSize=5.5,pierHeight=.75;
  const outline=pierShape.getPoints().map(p=>[p.x*pierSize,p.y*pierSize] as Point);
  const footprint=own(new api.CrossSection([outline],'EvenOdd'));
  const bearings:{at:Point;id:string;shape:CrossSection}[]=[];
  const supported=new Set<Course>();
  for(let n=0;n<limit;n++){
    type Plan={at:Point;heading:number;shape:CrossSection;legs:{section:CrossSection;cap:number}[];contacts:Course[];gap:number};
    let best:Plan|undefined;
    for(const {s} of supportCandidates){
      const gap=bearings.length?Math.min(...bearings.map(b=>dist(b.at,s.at))):0;
      if(bearings.length&&gap<12)continue;
      if(best&&supported.size===courses.length&&gap<=best.gap)continue;
      const yaw=Math.atan2(s.tangent[1],s.tangent[0])*180/Math.PI;
      for(const turn of [0,90,180,270]){
        const at=add(s.at,s.out,-.9),heading=yaw+turn;
        const shape=own(own(footprint.rotate(heading)).translate(at));
        if(own(shape.subtract(land)).area()>.00001||bearings.some(b=>own(shape.intersect(b.shape)).area()>.001))continue;
        const legs=regions.map(region=>({section:own(shape.intersect(region.section)),cap:region.cap})).filter(r=>r.section.area()>1e-6);
        const contacts=courses.filter(c=>legs.some(r=>r.cap>=c.floor+pierHeight&&own(r.section.intersect(c.plan)).area()>.06));
        if(!contacts.length)continue;
        const score=(cs:Course[])=>cs.filter(c=>!supported.has(c)).length;
        if(!best||score(contacts)>score(best.contacts)||(score(contacts)===score(best.contacts)&&gap>best.gap))
          best={at,heading,shape,legs,contacts,gap};
        if(supported.size===courses.length)break;
      }
    }
    if(!best)break;
    const {at,heading,shape,legs,contacts}=best;
    const last=Math.max(...contacts.map(c=>c.wall.boundingBox().max[2]));
    const stem=own(api.Manifold.union(legs.map(r=>own(r.section.extrude(Math.min(r.cap-pierHeight,last))))));
    const touches=contacts.filter(c=>own(stem.intersect(c.wall)).volume()>.02);
    if(!touches.length)break;
    const id='inserted-plate/bearing-'+(n+1)+'/L-15';
    const glyph=getLetterVolumeGeometry('L',12),attr=glyph.getAttribute('position');
    const top=Math.min(last,...legs.map(r=>r.cap-pierHeight));
    const positions:number[]=[],indices:number[]=[];
    const radians=heading*Math.PI/180,axis:Point=[Math.cos(radians),Math.sin(radians)],side:Point=[-axis[1],axis[0]];
    for(let i=0;i<attr.count;i++){
      const [x,y]=add(add(at,axis,attr.getX(i)*pierSize),side,attr.getY(i)*pierSize);
      positions.push(origin[0]+x,datum+top+.4+attr.getZ(i)*pierSize,origin[1]+y);
    }
    for(let i=0;i<(glyph.index?.count??attr.count);i+=3)
      for(const j of [i,i+2,i+1])indices.push(glyph.index?.getX(j)??j);
    letters.push({...pierGuide,id,nominalSizeFeet:pierSize*.92,mesh:{positions,indices}});
    emit('bearing-'+(n+1)+'/corner L pier',stem,[id,...touches.map(c=>c.stations.reduce((a,b)=>dist(a.at,at)<dist(b.at,at)?a:b).letter.id)]);
    touches.forEach(c=>supported.add(c));bearings.push({at,id,shape});
  }
  if(bearings.length<Math.min(4,limit))throw Error('Inserted Horizontal Plate requires at least four separated corner or curve bearings in each occupied cluster.');
  if(courses.some(c=>!supported.has(c)))throw Error('Inserted Horizontal Plate could not support '+courses.filter(c=>!supported.has(c)).map(c=>c.name).join(', ')+' with '+bearings.length+' fitted L piers.');
  build('entry plate',land,0,slab,bearings.map(b=>b.id));
  return letters;
}
