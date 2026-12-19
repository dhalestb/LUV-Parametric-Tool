import {Vector3} from 'three';
import type {CrossSection,Manifold,ManifoldToplevel} from 'manifold-3d';
import type {IntersectionPlacement as Pose} from '../architecturalConnections';
import type {OfficeSlot,Pt} from '../workspace-rules/contracts';
import {letterBounds,wallGuideRule} from '../workspace-rules/folded-undulating-guide-rules';
import {roofClearanceRule,slabRule} from '../workspace-rules/folded-undulating-work-surface.rules';
import {undulatingDimensions} from '../workspace-rules/folded-undulating-dimensions';
import {tierGuidePlacements} from '../workspace-rules/folded-undulating-starter';
import {advance,bearing,length,perpendicular} from '../workspace-rules/cascaded-layout';
import {wallTip} from '../workspace-rules/cascaded-wall-guides';
import {boundarySeat,traceBoundaryLs} from './openHallBoundary';

type Own=<T extends {delete():void}>(value:T)=>T;
type Part={id:string;profile:CrossSection;top:number;solid:Manifold;role:'ground'|'working'|'roof'|'wall'|'column';guideIndices?:number[]};
const box=letterBounds(),extent=box.getSize(new Vector3());
export const dims=undulatingDimensions();
export const edges=(loop:Pt[])=>loop.map((a,i):[Pt,Pt]=>[a,loop[(i+1)%loop.length]]);
export const rect=(x:number,y:number,u:number,v:number):Pt[]=>[[x,y],[u,y],[u,v],[x,v]];

// The interval of a line segment on each side of a polygon crossing belongs
// to a single receiver. Keep exclusions and concave turns in the survey.
export function spans(a:Pt,b:Pt,rings:Pt[][]){
 const dx=b[0]-a[0],dy=b[1]-a[1],ts=[0,1];
 for(const loop of rings)for(const [p,q] of edges(loop)){
  const u=q[0]-p[0],v=q[1]-p[1],det=dx*v-dy*u;
  if(Math.abs(det)<1e-10)continue;
  const t=((p[0]-a[0])*v-(p[1]-a[1])*u)/det;
  const s=((p[0]-a[0])*dy-(p[1]-a[1])*dx)/det;
  if(t>0&&t<1&&s>=-1e-8&&s<=1+1e-8)ts.push(t);
 }
 const at=(t:number):Pt=>[a[0]+dx*t,a[1]+dy*t];
 ts.sort((x,y)=>x-y);
 return ts.slice(1).flatMap((t,i)=>t-ts[i]>1e-8?[[at(ts[i]),at(t)] as [Pt,Pt]]:[]);
}
export function inside([x,y]:Pt,rings:Pt[][]){
 let hit=false;
 for(const loop of rings)for(let i=0,j=loop.length-1;i<loop.length;j=i++){
  const [a,b]=loop[i],[c,d]=loop[j];
  if((b>y)!==(d>y)&&x<a+(y-b)*(c-a)/(d-b))hit=!hit;
 }
 return hit;
}

export class SteppedAssemblyError extends Error {}

// All coordinates are local site XY and height above the field floor. Draw
// the territory from seated L tips before laying out a single grid or V.
export function tierSite(api:ManifoldToplevel,piece:CrossSection,height:number,seed:number,own:Own){
 const guides:Pose[]=[],parts:Part[]=[],checks:{id:string;passed:boolean;measurement:string}[]=[];
 const check=(id:string,valid:boolean,measurement:string)=>{
  if(!valid){
   const message=id+' · '+measurement;
   if(id==='Stepped assembly')throw new SteppedAssemblyError(message);
   throw Error(message);
  }
  checks.push({id,passed:true,measurement});
 };
 const section=(loop:Pt[])=>own(new api.CrossSection([loop],'EvenOdd'));
 // A survey may double back to the same vertex. Two areas touching at
 // just one point cannot support a joined slab. Keep the full perimeter
 // everywhere else and report any detached, unbuildable sliver explicitly.
 const neck=1e-5;
 const islands=own(piece.offset(-neck,'Miter',1000)).decompose().map(own).filter(p=>p.area()>1e-7);
 if(islands.length>1){
  const original=piece.area();
  for(const island of islands){
   if(!own(island.offset(-dims.wallThickness/2)).isEmpty())continue;
   piece=own(piece.subtract(own(island.offset(2*neck,'Miter',1000))));
  }
  check('Point contacts',!piece.isEmpty(),(original-piece.area()).toFixed(2)+' ft² excluded at zero-width connections.');
 }
 const {min,max}=box;
 const fits=([g]:Pose[])=>{
  const a=g.rz*Math.PI/180,c=Math.cos(a)*g.scale,s=Math.sin(a)*g.scale;
  const hull=new api.CrossSection([rect(min.x,min.y,max.x,max.y).map(([x,y]):Pt=>[g.x+c*x-s*y,g.y+s*x+c*y])]);
  const escape=hull.subtract(piece);
  try{return escape.area()<1e-8;}finally{escape.delete();hull.delete();}
 };
 const nearestSeat=boundarySeat(piece);
 const [[,floor,thickness],[,ceiling,roofDepth]]=slabRule.levels(0,height,dims.floorThickness);
 function trace(loop:Pt[],z:number,role:'ground'|'roof'|'offset'|'cut',size=dims.mainGuideSize){
  const depth=role==='roof'?roofDepth:thickness;
  return traceBoundaryLs(loop,size,([x,y],rz,scale)=>{
   const g:Pose={letter:'L',x,y,z,rx:0,ry:0,rz,scale,undulatingPlateRole:role,
    scaleX:1,scaleY:1,scaleZ:Math.min(1,depth/(scale*extent.z))};
   guides.push(g);return g;
  },fits,nearestSeat);
 }
 const rings=own(piece.simplify(1e-6)).toPolygons().map(loop=>trace(loop,floor/2,'ground'));
 const domain=own(own(new api.CrossSection(rings,'NonZero')).intersect(piece));
 const perimeter=guides.slice();
 const roofMid=ceiling-roofDepth/2;
 const roof=own(new api.CrossSection(rings.map(loop=>trace(loop,roofMid,'roof')),'NonZero'));
 const slots=(list:OfficeSlot[])=>tierGuidePlacements(list,thickness).map(g=>guides.push(g)-1);
 function lift(base:number){
  for(const p of perimeter)p.z=base-thickness/2;
 }
 function add(id:string,role:Part['role'],profile:CrossSection,top:number,depth:number,guideIndices?:number[]){
  if(profile.isEmpty()||depth<=0||top-depth<-.00001||top>height+.00001)throw Error('Invalid site element '+id);
  const solid=own(own(profile.extrude(depth)).translate([0,0,top-depth]));
  if(solid.status()!=='NoError'||solid.volume()<=0)throw Error('Cannot form '+id);
  parts.push({id,profile,top,solid,role,guideIndices});
 }
 // Inward is left of the oriented plate edge. Fit four upright Ls within
 // the wall's usable depth, restoring any end insets from the measured tips.
 function panel(id:string,a:Pt,b:Pt,host:CrossSection,bottom:number,top:number,width=dims.wallThickness){
  const span=length(a,b);
  // The field fitter leaves ~0.0001 ft at some corner contacts. These
  // rounding seams cannot seat a second distinct pair of wall guides.
  if(span<.001||top-bottom<1e-5)return;
  const along:Pt=[(b[0]-a[0])/span,(b[1]-a[1])/span],normal=perpendicular(along);
  const at=(u:number,d:number)=>advance(advance(a,along,u),normal,d);
  const mask=section([a,b,at(span,width),at(0,width)]);
  const face=own(mask.intersect(host));
  if(face.area()<1e-8)return;
  // Find a clear interval even at a taper or a diagonal site boundary.
  let start=0,end=span,depth=width;
  for(;;depth/=2){
   const band=section([at(0,depth/4),at(span,depth/4),at(span,depth*.75),at(0,depth*.75)]);
   const blocked=own(band.subtract(face));
   const project=([x,y]:Pt)=>(x-a[0])*along[0]+(y-a[1])*along[1];
   const intervals=blocked.decompose().map(own).filter(p=>!p.isEmpty()).map(p=>{
    const u=p.toPolygons().flat().map(project);
    return [Math.min(...u),Math.max(...u)];
   }).sort(([x],[y])=>x-y);
   let cursor=0;start=end=0;
   for(const [lo,hi] of [...intervals,[span,span]]){
    if(lo-cursor>end-start){start=cursor;end=lo;}
    cursor=Math.max(cursor,hi);
   }
   if(end-start>1e-5)break;
   if(depth<1e-5)throw Error('Unable to seat a wall L on '+id);
  }
  if(end-start<.001)return;
  const heading=bearing(a,b),size=wallGuideRule.size(dims.wallGuideSize,end-start,top-bottom,extent);
  const wall:OfficeSlot[]=[0,1,2,3].map(i=>{
   const e=wallGuideRule.rotationAtHeading(heading,i);
   const [x,y]=at(i===0||i===3?start:end,depth/2);
   const o=new Vector3(x,y,i<2?bottom:top).sub(new Vector3(min.x*size,min.y*size,0).applyEuler(e));
   return {prefer:'L',undulatingPlateRole:'wall',x:o.x,y:o.y,z:o.z,rx:e.x*180/Math.PI,ry:e.y*180/Math.PI,
    rz:e.z*180/Math.PI,scale:size,scaleZ:wallGuideRule.depthScale(depth/2,size,extent)};
  });
  const guideIndices=slots(wall);
  const tips=wall.map(wallTip);
  const from=advance(advance([tips[0][0],tips[0][1]],along,-start),normal,-depth/2);
  const to=advance(advance([tips[1][0],tips[1][1]],along,span-end),normal,-depth/2);
  const profile=own(section([from,to,advance(to,normal,width),advance(from,normal,width)]).intersect(host));
  add(id,'wall',profile,tips[2][2],tips[2][2]-tips[0][2],guideIndices);
 }
 function finish(){
  const floors=parts.filter(p=>p.role==='ground'||p.role==='working');
  const union=own(api.CrossSection.union(floors.map(p=>p.profile)));
  const clear=ceiling-roofDepth-Math.max(...floors.map(p=>p.top));
  check('Tier clearance',roofClearanceRule.accepts(clear,1e-6),clear.toFixed(2)+' ft under the roof.');
  check('Territory floor coverage',own(piece.subtract(union)).area()<.001&&own(union.subtract(piece)).area()<.001,
   union.area().toFixed(2)+' of '+piece.area().toFixed(2)+' ft² from base and tier plates.');
  const solid=own(api.Manifold.union(parts.map(p=>p.solid)));
  // A negative shell encloses a void. Only positive shells are independent solids.
  const bodies=solid.decompose().map(own).filter(p=>p.volume()>1e-5);
  check('Stepped assembly',solid.status()==='NoError'&&bodies.length===1&&parts.some(p=>p.role==='wall'),
   floors.length+' floor plates and '+parts.filter(p=>p.role==='wall').length+' walls.');
  return solid;
 }
 return {api,own,seed,height,section,check,trace,lift,add,panel,slots,guides,parts,checks,finish,
  domain,rings,floor,ceiling,thickness,roofDepth,roofMid,roof};
}
export type TierSite=ReturnType<typeof tierSite>;
