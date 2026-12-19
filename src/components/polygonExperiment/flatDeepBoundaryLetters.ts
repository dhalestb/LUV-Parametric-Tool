import {flatPlateDimensions} from '../workspace-rules/flat-deep-plan-plate.plan';
import * as THREE from 'three';
import type {CrossSection,ManifoldToplevel} from 'manifold-3d';
import {getLetterVolumeGeometry} from '../letterGeometry3d';
import type {HeightBand} from './compositionHeights';
import {flatHeightLimit,type AdaptiveOptions} from './flatDeepAdaptive';
import type {Point,Ring} from './territories';
import {splitPointContacts} from './workspaceBoundaryCut';

const {columnSpacing,columnSize,floorMezzGuideSize,wallGuideSize,slabThickness:slab}=flatPlateDimensions(undefined);
export const boundaryVersion='flat-deep-boundary/1.0.0';
export const halfSpanVersion='flat-deep-boundary/1.1.0';
export type GuideRole='ground'|'mezzanine'|'pier'|'wall';
// A guide can be seated inside its traced corner. Store only its displacement
// in plan so replay still follows the posed L, including edits to its position.
export type Guide={id:string;role:GuideRole;size:number;position:[number,number,number];rotation:[number,number,number,number];seat?:Point};
type Panel={kind:'mezz-band'|'roof-band'|'end';corners:string[]};
export type GuideGroup={ground:string[][];mezzanine:string[][];piers:string[];panels:Panel[];heading:number};
export type BoundaryArrangement={version:typeof boundaryVersion|typeof halfSpanVersion;guides:Guide[];groups:GuideGroup[]};
const radians=Math.PI/180;
const axisZ=new THREE.Vector3(0,0,1),axisX=new THREE.Vector3(1,0,0);
const turn=(angle:number)=>new THREE.Quaternion().setFromAxisAngle(axisZ,angle);
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const fromLocal=([x,y]:Point,r:number):Point=>[x*Math.cos(r)-y*Math.sin(r),x*Math.sin(r)+y*Math.cos(r)];
export function letterTip(g:Guide):[number,number,number]{
  const tip=new THREE.Vector3(-.42*g.size,-.45*g.size,0).applyQuaternion(new THREE.Quaternion(...g.rotation))
    .add(new THREE.Vector3(...g.position));
  if(g.seat){tip.x-=g.seat[0];tip.y-=g.seat[1];}
  return tip.toArray();
}

// The solid lies to the left of each directed edge, including around holes.
function inward(ring:Ring,i:number,angle:number):Point{
  const a=ring[(i+ring.length-1)%ring.length],p=ring[i],b=ring[(i+1)%ring.length];
  const before=distance(a,p),after=distance(p,b);
  const x=(a[1]-p[1])/before+(p[1]-b[1])/after;
  const y=(p[0]-a[0])/before+(b[0]-p[0])/after;
  const length=Math.hypot(x,y)||1;
  return fromLocal([x/length,y/length],angle);
}

// Major axis of area, accounting for the signs of inner loops.
function principalHeading(rings:Ring[]){
  let area=0,x=0,y=0,xx=0,yy=0,xy=0;
  for(const ring of rings)ring.forEach(([a,b],i)=>{
    const [c,d]=ring[(i+1)%ring.length],k=a*d-c*b;
    area+=k/2;x+=(a+c)*k/6;y+=(b+d)*k/6;
    xx+=(a*a+a*c+c*c)*k/12;yy+=(b*b+b*d+d*d)*k/12;xy+=(2*a*b+a*d+c*b+2*c*d)*k/24;
  });
  return .5*Math.atan2(2*(xy-x*y/area),xx-yy-(x*x-y*y)/area);
}

type Hit={at:(x:number)=>number;slope:number};
function spans(rings:Ring[],x:number){
  const hits:Hit[]=[];
  for(const ring of rings)ring.forEach(([u,v],i)=>{
    const [s,t]=ring[(i+1)%ring.length];
    if((u>x)===(s>x))return;
    const slope=(t-v)/(s-u);hits.push({at:q=>v+(q-u)*slope,slope});
  });
  hits.sort((a,b)=>a.at(x)-b.at(x));
  const pairs:[Hit,Hit][]=[];
  for(let i=1;i<hits.length;i+=2)pairs.push([hits[i-1],hits[i]]);
  return pairs;
}

// Keep a complete support row, including the open mezzanine edge. If a return
// obstructs a pocket, move the station along the span before posing any Ls.
function pierRows(rings:Ring[],left:number,right:number,pitch:number,halfSpan:boolean){
  const count=Math.max(1,Math.ceil((right-left)/pitch)),step=(right-left)/count;
  const radius=.64*columnSize;
  const edges=rings.flatMap(r=>r.map(([x,y],i)=>{
    const [u,v]=r[(i+1)%r.length],dx=u-x,dy=v-y;
    return {x,y,dx,dy,squared:dx*dx+dy*dy};
  }));
  // Centers are inside their scanline interval. A disk enclosing the full
  // rotated L and filled pocket must clear every exterior and courtyard edge.
  function row(x:number){
    const points:{point:Point;rotation:number}[]=[];
    for(const [lo,hi] of spans(rings,x)){
      const start=lo.at(x),width=hi.at(x)-start;
      if(width<2*radius)return;
      const n=halfSpan?2*Math.ceil(width/(2*pitch)):Math.ceil(width/pitch);
      for(let i=halfSpan?1:.5;i<n;i++){
        const f=i/n,y=start+f*width;
        for(const e of edges){
          const u=x-e.x,v=y-e.y,t=e.squared?Math.max(0,Math.min(1,(u*e.dx+v*e.dy)/e.squared)):0;
          if((u-t*e.dx)**2+(v-t*e.dy)**2<radius**2)return;
        }
        points.push({point:[x,y],rotation:Math.atan((1-f)*lo.slope+f*hi.slope)});
      }
    }
    return points.length?points:undefined;
  }
  const centered=Array.from({length:count},(_,i)=>row(left+(i+.5)*step));
  if(centered.every(r=>r!==undefined))return centered.flat();
  // Advance to the farthest complete row within one pitch. Keep both end
  // distances bounded as well, even at acute tips and near interior holes.
  const fitted:NonNullable<ReturnType<typeof row>>=[];
  let last=left;
  while(!fitted.length||right-last>pitch+1e-7){
    const limit=Math.min(right-radius,last+pitch);
    const minimum=last+(fitted.length?2*radius:radius);
    let next:ReturnType<typeof row>;
    for(let x=limit;x>=minimum;x-=.125){
      next=row(x);
      if(next)break;
    }
    if(!next)throw Error('Flat-Deep cannot seat a complete support row within '+pitch+' ft of the previous station.');
    fitted.push(...next);last=next[0].point[0];
  }
  return fitted;
}

// Measure actual L centers after seating. Count edge distances and every
// connected interval, so neither a missing pier nor an empty row can pass.
export function measuredPierPitch(arrangement:BoundaryArrangement){
  const guides=new Map(arrangement.guides.map(g=>[g.id,g]));
  let maximum=0;
  for(const group of arrangement.groups){
    const local=([x,y]:number[])=>fromLocal([x,y],-group.heading*radians);
    const rings=group.ground.map(loop=>loop.map(id=>local(letterTip(guides.get(id)!))));
    const xs=rings.flat().map(p=>p[0]);
    const centers=group.piers.map(id=>local(guides.get(id)!.position)).sort((a,b)=>a[0]-b[0]);
    if(!centers.length)return Infinity;
    let last=Math.min(...xs);
    for(let i=0;i<centers.length;){
      const x=centers[i][0],ys:number[]=[];
      maximum=Math.max(maximum,x-last);last=x;
      while(i<centers.length&&centers[i][0]-x<1e-6)ys.push(centers[i++][1]);
      ys.sort((a,b)=>a-b);
      for(const [lo,hi] of spans(rings,x)){
        const lower=lo.at(x),upper=hi.at(x),row=ys.filter(y=>y>lower&&y<upper);
        if(!row.length)return Infinity;
        let prev=lower;
        for(const y of row){maximum=Math.max(maximum,y-prev);prev=y;}
        maximum=Math.max(maximum,upper-prev);
      }
    }
    maximum=Math.max(maximum,Math.max(...xs)-last);
  }
  return maximum;
}

// Between consecutive vertex stations each boundary intercept is linear.
// The open mezzanine edge follows half the local span, up to the reviewed 16 ft reach.
function mezzanineLoops(api:ManifoldToplevel,rings:Ring[],halfSpan:boolean){
  const stations=[...new Set(rings.flat().map(p=>p[0]))].sort((a,b)=>a-b),traps:Ring[]=[];
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],b=stations[i];
    if(b-a<1e-7)continue;
    for(const [lo,hi] of spans(rings,(a+b)/2)){
      const width=(x:number)=>hi.at(x)-lo.at(x),cuts=[a,b];
      if(!halfSpan&&(width(a)-32)*(width(b)-32)<0)cuts.splice(1,0,a+(b-a)*(32-width(a))/(width(b)-width(a)));
      const edge=(x:number)=>lo.at(x)+(halfSpan?width(x)/2:Math.min(16,width(x)/2));
      for(let j=1;j<cuts.length;j++){
        const u=cuts[j-1],v=cuts[j];traps.push([[u,lo.at(u)],[v,lo.at(v)],[v,edge(v)],[u,edge(u)]]);
      }
    }
  }
  // Keep the span stations at sharp turns. Even a small lateral shortcut
  // there can change the transverse mezzanine depth appreciably.
  const sections=new api.CrossSection(traps,'NonZero'),clean=sections.simplify(1e-6);
  // Simplification can bridge a concave boundary. Keep the scanline-derived tips there.
  const ground=new api.CrossSection(rings,'NonZero'),outside=clean.subtract(ground);
  try{return (outside.area()<1e-6?clean:sections).toPolygons();}finally{outside.delete();ground.delete();sections.delete();clean.delete();}
}

function pose(id:string,role:GuideRole,anchor:THREE.Vector3,q:THREE.Quaternion,size:number):Guide{
  const center=anchor.clone();
  if(role!=='pier')center.sub(new THREE.Vector3(-.42*size,-.45*size,0).applyQuaternion(q));
  return {id,role,size,position:center.toArray(),rotation:q.toArray()};
}

// A rotated bounding box conservatively encloses the actual L glyph.
function guideEnvelope(api:ManifoldToplevel,g:Guide,box:THREE.Box3){
  const points:Point[]=[];
  for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
    const p=new THREE.Vector3(x,y,z).multiplyScalar(g.size).applyQuaternion(new THREE.Quaternion(...g.rotation));
    points.push([p.x+g.position[0],p.y+g.position[1]]);
  }
  points.sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
  function chain(sorted:Point[]){
    const vertices:Point[]=[];
    for(const p of sorted){
      while(vertices.length>=2){
        const [a,b]=vertices.slice(-2);
        if((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])>1e-12)break;
        vertices.pop();
      }
      vertices.push(p);
    }
    return vertices.slice(0,-1);
  }
  return new api.CrossSection([[...chain(points),...chain([...points].reverse())]]);
}

// The manual site control measures complete rows on the same local spans as
// the automatic arrangement. No extra row information goes into the study.
export type PierSpan={rings:Ring[];left:number;right:number};
export function boundaryRowChoices(spans:PierSpan[],halfSpan:boolean,initial:BoundaryArrangement,dense:BoundaryArrangement,minPitch:number){
  const first=initial.guides.length,last=dense.guides.length;
  const fixed=first-initial.groups.reduce((sum,g)=>sum+g.piers.length,0);
  const options=new Map<number,number>([[first,columnSpacing],[last,minPitch]]);
  function measure(pitch:number){
    try{return fixed+spans.reduce((sum,{rings,left,right})=>sum+pierRows(rings,left,right,pitch,halfSpan).length,0);}
    catch{return undefined;}
  }
  // Index complete rows at the seating increment. The inventory must be
  // independent of the requested count, even when tighter rows fit fewer Ls.
  for(let pitch=columnSpacing-.125;pitch>minPitch;pitch-=.125){
    const n=measure(pitch);
    if(n!==undefined&&n>first&&n<last&&!options.has(n))options.set(n,pitch);
  }
  // Preserve previously exact manual placements. Replay the old pitch
  // search on row counts only, with no extra glyphs or solids.
  for(let wanted=first+1;wanted<last;wanted++){
    let pitch=columnSpacing,n=first;
    for(let i=0;i<5&&n<wanted;i++){
      const next=Math.max(6,pitch*Math.sqrt(n/wanted));
      if(Math.abs(next-pitch)<.05)break;
      const count=measure(next);
      if(count===undefined||Math.abs(count-wanted)>=wanted-n)break;
      pitch=next;n=count;
    }
    if(n===wanted)options.set(n,pitch);
  }
  return options;
}

export function arrangeBoundaryLetters(api:ManifoldToplevel,region:CrossSection,bands:HeightBand[],cap:number,options:AdaptiveOptions,halfSpan=false,pitch=columnSpacing,spans?:PierSpan[]):BoundaryArrangement {
  if(!(cap>19)||![options.coverage,options.minimum,options.setback,options.separation].every(Number.isFinite)||
      options.coverage<=0||options.coverage>100||Math.min(options.setback,options.separation)<0)throw Error('Invalid boundary placement budget, height or clearance.');
  const guides:Guide[]=[],groups:GuideGroup[]=[];
  const allocated:{delete():void}[]=[];const own=<T extends {delete():void}>(s:T)=>{allocated.push(s);return s;};
  try{
    const clearance=Math.max(options.setback,options.separation/2);
    let allowed=clearance?own(region.offset(-clearance,'Miter',2)):region;
    for(const b of bands)if(b.cap<=19)allowed=own(allowed.subtract(b.section));
    const offset=(d:number)=>allowed.offset(-d,'Miter',2);
    let shape=allowed;
    const budget=region.area()*options.coverage/100;
    if(shape.area()>budget+1e-7){
      const {min,max}=allowed.bounds();let lo=0,hi=Math.hypot(max[0]-min[0],max[1]-min[1]);
      for(let i=0;i<30;i++){const mid=(lo+hi)/2,probe=offset(mid);if(probe.area()>budget)lo=mid;else hi=mid;probe.delete();}
      shape=own(offset(hi));
    }
    const glyph=getLetterVolumeGeometry('L',12);glyph.computeBoundingBox();const box=glyph.boundingBox!;
    function add(role:GuideRole,anchor:THREE.Vector3,q:THREE.Quaternion,desired:number,direction?:Point){
      for(const size of (halfSpan?[desired,desired*.65,desired*.4,desired*.25,desired*.125]:[desired,desired*.65,desired*.4])){
        const g=pose('boundary-L-'+(guides.length+1),role,anchor,q,size);
        const [x,y]=g.position;
        // As in Open Hall, seat the beveled guide independently of the footprint.
        const fits=()=>{
          const hull=guideEnvelope(api,g,box),outside=hull.subtract(allowed);
          try{return outside.area()<1e-7;}finally{outside.delete();hull.delete();}
        };
        if(fits()){guides.push(g);return g.id;}
        if(!direction)continue;
        // A narrow return may need the centre on the bisector or a slide
        // along a flank. Only the seating vector changes, never the L's yaw.
        const trySeat=(dx:number,dy:number)=>{
          g.seat=[dx,dy];g.position[0]=x+dx;g.position[1]=y+dy;
          return fits();
        };
        const steps=[.05,.15,.5,1,2,4,6];
        for(const d of steps){
          if(trySeat(d*direction[0],d*direction[1])){guides.push(g);return g.id;}
        }
        for(const d of steps){
          if(trySeat(anchor.x-x+d*direction[0],anchor.y-y+d*direction[1])){guides.push(g);return g.id;}
          for(let yaw=15;yaw<=180;yaw+=15)for(const sign of [1,-1]){
            const [dx,dy]=fromLocal(direction,sign*yaw*radians);
            if(trySeat(d*dx,d*dy)){guides.push(g);return g.id;}
          }
        }
      }
      throw Error('A boundary '+role+' L cannot fit at the required site clearance.');
    }
    // Separate point contacts before simplifying the resulting backtracks.
    // Each piece then goes through the usual minimum-span and guide checks.
    const contours=shape.toPolygons(),loops=contours.flatMap(splitPointContacts);
    if(loops.length>contours.length)shape=own(new api.CrossSection(loops,'NonZero'));
    for(const safe of own(shape.simplify(1e-6)).decompose().map(own)){
      if(safe.isEmpty()||own(safe.offset(-Math.max(1,options.minimum/2-1e-6))).isEmpty())continue;
      const angle=principalHeading(safe.toPolygons()),local=own(safe.rotate(-angle/radians));
      const rings=local.toPolygons(),mez=mezzanineLoops(api,rings,halfSpan);
      let height=Math.min(flatHeightLimit,cap);
      for(const band of bands)if(own(safe.intersect(band.section)).area()>1e-6)height=Math.min(height,band.cap);
      if(height<=19)throw Error('A continuous boundary plate needs more than 19 ft of headroom envelope.');
      function anchor(p:Point,z:number){const [x,y]=fromLocal(p,angle);return new THREE.Vector3(x,y,z);}
      function corners(loops:Ring[],role:'ground'|'mezzanine',z:number){
        return loops.map(ring=>ring.map((p,i)=>{
          const next=ring[(i+1)%ring.length],prev=ring[(i+ring.length-1)%ring.length];
          const q=turn(angle+Math.atan2(next[1]-p[1],next[0]-p[0]));
          const size=Math.min(floorMezzGuideSize,Math.max(1,Math.min(distance(prev,p),distance(p,next))*.35));
          return add(role,anchor(p,z),q,size,inward(ring,i,angle));
        }));
      }
      const group:GuideGroup={ground:corners(rings,'ground',slab),mezzanine:corners(mez,'mezzanine',height/2),panels:[],piers:[],heading:angle/radians};
      const {min,max}=local.bounds();
      spans?.push({rings,left:min[0],right:max[0]});
      for(const {point,rotation} of pierRows(rings,min[0],max[0],pitch,halfSpan)){
        group.piers.push(add('pier',anchor(point,slab+columnSize*.15),turn(angle+rotation),columnSize));
      }
      if(!group.piers.length)throw Error('The polygon cannot seat a complete L-pocket pier.');
      const panel=(p:Point,end:Point,bottom:number,top:number,kind:Panel['kind'],startSeat:Point,endSeat:Point)=>{
        if(distance(p,end)<.001)return;
        const heading=angle+Math.atan2(end[1]-p[1],end[0]-p[0]);
        const plane=turn(heading).multiply(new THREE.Quaternion().setFromAxisAngle(axisX,Math.PI/2));
        const corners=[p,end,end,p].map((v,i)=>add('wall',anchor(v,i<2?bottom:top),plane.clone().multiply(turn(i*Math.PI/2)),Math.min(wallGuideSize,distance(p,end)*.45),i===0||i===3?startSeat:endSeat));
        group.panels.push({kind,corners});
      };
      // Split end walls wherever the guide-defined mezzanine edge meets the exterior.
      const mezzSection=own(new api.CrossSection(mez,'NonZero'));
      for(const ring of rings)ring.forEach((p,i)=>{
        const e=ring[(i+1)%ring.length],dx=e[0]-p[0],dy=e[1]-p[1],len=distance(p,e);
        if(len<.001)return;
        const startSeat=inward(ring,i,angle),endSeat=inward(ring,(i+1)%ring.length,angle);
        if(Math.abs(dx)>=Math.abs(dy)){
          panel(p,e,height/2-2-slab,height/2-slab,'mezz-band',startSeat,endSeat);
          panel(p,e,height-2.05-slab,height-.05-slab,'roof-band',startSeat,endSeat);return;
        }
        const cuts=[0,1];
        for(const v of mez.flat()){
          const fraction=((v[0]-p[0])*dx+(v[1]-p[1])*dy)/(len*len);
          if(fraction>1e-5&&fraction<1-1e-5&&Math.abs((v[0]-p[0])*dy-(v[1]-p[1])*dx)/len<.03)cuts.push(fraction);
        }
        cuts.sort((a,b)=>a-b);
        const at=(f:number):Point=>[p[0]+f*dx,p[1]+f*dy];
        for(let j=1;j<cuts.length;j++){
          const a=at(cuts[j-1]),b=at(cuts[j]);if(distance(a,b)<.02)continue;
          const m=at((cuts[j-1]+cuts[j])/2),sample=own(api.CrossSection.circle(.004,8));
          const inside=own(sample.translate([m[0]-.04*dy/len,m[1]+.04*dx/len]));
          const full=own(inside.intersect(mezzSection)).area()>1e-6;
          const normal=fromLocal([-dy/len,dx/len],angle);
          panel(a,b,full ? slab : height/2-2-slab,height-.05-slab,'end',cuts[j-1]===0?startSeat:normal,cuts[j]===1?endSeat:normal);
        }
      });
      groups.push(group);
    }
    if(!groups.length)throw Error('No boundary component meets the site clearance, minimum span and footprint budget.');
    return {version:halfSpan?halfSpanVersion:boundaryVersion,guides,groups};
  }finally{allocated.reverse().forEach(s=>s.delete());}
}
