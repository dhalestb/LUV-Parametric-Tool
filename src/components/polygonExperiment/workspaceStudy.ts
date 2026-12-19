import {tierFields,type TierField} from './tierFields';
import {auditWorkspace} from './workspaceSolidsAudit';
import * as THREE from 'three';
import type {CrossSection,ManifoldToplevel,Manifold} from 'manifold-3d';
import {getLetterVolumeGeometry} from '../letterGeometry3d';
import {siteMesh,projectMesh,type Letter,type FormationPart,type PlanLayer} from './continuousFormation';
import {continuousPlatform,type Point as Pt} from './territories';
import type {HeightBand} from './compositionHeights';
import {packNativeFields,selectFields,type FieldPlacement} from './flatDeepPacking';
import {fitOpenHallBoundary} from './openHallBoundary';
import {tierSite} from './tieredBoundary';
import {cascadedBoundary,cascadedFormations} from './cascadedBoundary';
import {undulatingBoundary} from './undulatingBoundary';
import {buildOfficeWorkspace} from '../officeWorkspaceGeometry';
import {WORKSPACE_DEFAULT_FIELDS,WORKSPACE_FIELD_PRESETS,isWorkspaceTypology,workspaceRulesetIds} from '../workspaceDualRulesets';
import {voidEdgePlate,buildVoidEdgeGuides} from '../workspace-rules/void-edge-plate';
import {voidEdgeRules,voidEdgeStoryLayout} from '../workspace-rules/void-edge-workspace.rules';
import {CASCADED,usesTierGuides} from '../workspace-rules/cascaded-runs';
import type {OfficeField} from '../workspace-rules/contracts';
import type {IntersectionPlacement as Pose} from '../architecturalConnections';
import {fitVoidEdgeHeading,planWorkspaceField,type Arrangement} from './protoWorkspace';
import type {OfficeId} from './model';
import {workspaceSourceCommit} from './officeRegistry';

export type {OfficeId} from './model';
export type OfficeMode='native'|'adaptive'|'boundary'|'packed'|'uniform';
export const isOffice=(id:string):id is OfficeId=>isWorkspaceTypology(id)&&id!=='flat-deep-plan-plate';
const RAD=Math.PI/180;
function poseMesh(p:Pose,center:Pt,heading:number,lift:number,origin:Pt,datum:number):Letter['mesh']{
 const g=getLetterVolumeGeometry(p.letter,12),v=new THREE.Vector3(),attr=g.getAttribute('position');
 const m=new THREE.Matrix4().compose(new THREE.Vector3(p.x,p.y,p.z),new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx*RAD,p.ry*RAD,p.rz*RAD,p.rotationOrder??'XYZ')),new THREE.Vector3(p.scale*p.scaleX,p.scale*p.scaleY,p.scale*p.scaleZ));
 const positions:number[]=[],indices:number[]=[],c=Math.cos(heading*RAD),s=Math.sin(heading*RAD);
 for(let i=0;i<attr.count;i++){v.fromBufferAttribute(attr,i).applyMatrix4(m);positions.push(origin[0]+center[0]+c*v.x-s*v.y,datum+lift+v.z,origin[1]+center[1]+s*v.x+c*v.y);}
 const ix=(i:number)=>g.index?g.index.getX(i):i;
 for(let i=0;i<(g.index?.count??attr.count);i+=3)indices.push(ix(i),ix(i+2),ix(i+1));
 return {positions,indices};
}
// Distances to the FIRST crossing of every contour keep concavities and courts active.
function rayLength(contours:Pt[][],dx:number,dy:number){
 let nearest=Infinity;
 for(const ring of contours)ring.forEach(([x,y],i)=>{
  const [u,v]=ring[(i+1)%ring.length],ex=u-x,ey=v-y,den=dx*ey-dy*ex;
  if(Math.abs(den)<1e-9)return;
  const t=(x*ey-y*ex)/den,f=(x*dy-y*dx)/den;
  if(t>0&&f>=0&&f<=1)nearest=Math.min(nearest,t);
 });
 if(!Number.isFinite(nearest))throw Error('A Void Edge guide ray has no boundary crossing.');
 return nearest;
}
function fieldCandidates(id:OfficeId,mode:OfficeMode,piece:CrossSection):Pt[]{
 const defaults=WORKSPACE_DEFAULT_FIELDS[id];
 if(mode==='native')return [[defaults.width,defaults.depth]];
 const sizes=usesTierGuides(id)?[...WORKSPACE_FIELD_PRESETS].reverse():[100,80,60,50,40];
 const candidates:Pt[]=sizes.map(size=>[size,size]);
 if(id===CASCADED||id==='void-edge-workspace'){
  // Try the site's long axis first. A 90° turn of a packed rectangle need
  // not produce the same local guide pattern as swapping its field axes.
  const {min,max}=piece.bounds(),alongX=max[0]-min[0]>=max[1]-min[1];
  for(const longer of WORKSPACE_FIELD_PRESETS)for(const shorter of WORKSPACE_FIELD_PRESETS){
   if(shorter>=longer||!sizes.includes(shorter))continue;
   candidates.push(alongX?[longer,shorter]:[shorter,longer],alongX?[shorter,longer]:[longer,shorter]);
  }
  candidates.sort(([a,b],[c,d])=>c*d-a*b);
 }
 return candidates;
}
function nearestField(fields:FieldPlacement[],piece:CrossSection){
 const {min,max}=piece.bounds();
 const distance=(p:FieldPlacement)=>Math.hypot(p.center[0]-(min[0]+max[0])/2,p.center[1]-(min[1]+max[1])/2);
 return [fields.reduce((a,b)=>distance(a)<=distance(b)?a:b)];
}
function voidBoundary(local:CrossSection,height:number,factor:number,balanced:boolean){
 const {min,max}=local.bounds(),length=Math.max(...min.map(Math.abs),...max.map(Math.abs))*3+60;
 const field:OfficeField={width:length,depth:length,height},rings=local.toPolygons();
 const edges=rings.flatMap(r=>r.map((a,i)=>{const b=r[(i+1)%r.length];return {d:Math.hypot(b[0]-a[0],b[1]-a[1]),angle:Math.atan2(b[1]-a[1],b[0]-a[0])/RAD};}));
 const {rotationIncrement,offsetRatio,centerAboveDatum}=voidEdgeRules.guides;
 const {spacing,roofGuideClearance}=voidEdgeRules.stack;
 const base=Math.round(edges.sort((a,b)=>b.d-a.d)[0].angle/rotationIncrement)*rotationIncrement;
 const increment=voidEdgeRules.stack.intermediateRotations[height];
 const source:Pose[]=[];
 for(const datum of [...voidEdgeStoryLayout(height).map(s=>s.datum),'roof' as const]){
  const angle=base+(datum==='roof'?0:datum/spacing*increment),r=angle*RAD;
  const seeds=buildVoidEdgeGuides(field,voidEdgeRules.guides.mainEnd.defaultSize,voidEdgeRules.guides.mainSide.defaultSize);
  const axes=[[0,-1],[0,1],[-1,0],[1,0]].map(([u,v])=>[u*Math.cos(r)-v*Math.sin(r),u*Math.sin(r)+v*Math.cos(r)]);
  const reaches=axes.map(([dx,dy])=>rayLength(rings,dx,dy));
  const shortest=Math.min(...reaches);
  seeds.forEach((p,i)=>{
   const [u,v]=[[0,-1],[0,1],[-1,0],[1,0]][i];
   const dx=u*Math.cos(r)-v*Math.sin(r),dy=u*Math.sin(r)+v*Math.cos(r);
   const reach=(balanced?shortest+.12*(reaches[i]-shortest):reaches[i])*factor;
   const size=balanced?Math.max(8,reach*(i<2?1.15:.80)):Math.max(8,Math.min(reach*.75,i<2?65:48));
   const offset=balanced?size*offsetRatio:Math.max(0,reach-size*.45);
   source.push({...p,scale:size,scaleZ:p.scaleZ*p.scale/size,x:dx*offset,y:dy*offset,
    z:-height/2+(datum==='roof'?height-roofGuideClearance:datum)+centerAboveDatum,rz:p.rz+angle,voidEdgeRotation:angle,voidEdgePlateDatum:datum});
  });
 }
 return voidEdgePlate(source,{...field,voidEdgeRotation:base});
}
// Compare whole, seated alternatives. Never truncate a set of plate or wall Ls.
function fitTierDensity(make:()=>ReturnType<typeof tierSite>,finish:(site:ReturnType<typeof tierSite>)=>Manifold,cascaded:boolean,bands:HeightBand[],counts:Set<number>,target?:number,tryMultiple=false){
 const initial=make();
 const plans=cascaded?cascadedFormations(initial,bands,tryMultiple):undefined;
 function arrange(site:ReturnType<typeof tierSite>,count?:number,goal?:'minRemoval'|'maxRemoval'){
  if(plans)return {site,holes:cascadedBoundary(site,plans.slice(0,count)),solid:undefined};
  undulatingBoundary(site,goal);
  // Test the actual joined plates and walls before advertising a count.
  // An alternate density cannot rescue a failed Auto grid at another heading.
  const solid=finish(site);
  return {site,solid,holes:site.parts.filter(p=>p.role==='working').length};
 }
 let best=arrange(initial);
 counts.add(initial.guides.length);
 let error=target===undefined?0:Math.abs(initial.guides.length-target);
 const trials=plans?plans.length-1:2;
 for(let i=0;i<trials;i++){
  try{
   const trial=arrange(make(),i+1,i?'maxRemoval':'minRemoval');
   counts.add(trial.site.guides.length);
   if(target===undefined)continue;
   const delta=Math.abs(trial.site.guides.length-target);
   if(delta<error){best=trial;error=delta;}
  }catch{ /* A smaller set must still meet the same placement checks. */ }
 }
 return best;
}

// A split territory apportions a target cumulatively by area. Offer a total
// only when that same split selects complete formations adding up to it.
function splitTierCounts(parts:{area:number;choices:number[]}[],totalArea:number){
 let totals=new Set([0]);
 for(const {choices} of parts){
  const next=new Set<number>();
  for(const sum of totals)for(const n of choices)next.add(sum+n);
  totals=next;
 }
 return [...totals].filter(target=>{
  let area=0,assigned=0,actual=0;
  for(const part of parts){
   area+=part.area;
   const cumulative=Math.round(target*area/totalArea);
   const wanted=Math.max(1,cumulative-assigned);
   assigned=cumulative;
   actual+=part.choices.reduce((a,b)=>Math.abs(b-wanted)<Math.abs(a-wanted)?b:a);
  }
  return actual===target;
 }).sort((a,b)=>a-b);
}

function boundaryStack(api:ManifoldToplevel,piece:CrossSection,cap:number,compact:boolean,manual:boolean){
 const owned:CrossSection[]=[],own=(s:CrossSection)=>{owned.push(s);return s;};
 let last='';
 try{
  let core=piece;
  for(let d=4;;d+=4){const inner=own(piece.offset(-d));if(inner.isEmpty())break;core=inner;}
  const center:Pt=[...core.toPolygons()[0][0]];
  const local=own(piece.translate([-center[0],-center[1]])),bounds=local.bounds();
  const heights=[60,40,20].filter(h=>h<=cap);
  for(const height of manual?heights:heights.slice(0,1)){
   for(const balanced of compact?[true,false]:[false,true])for(const factor of [.88,.78,.68,.58,.48,.4,.32]){
    try{
     const arrangement=voidBoundary(local,height,factor,balanced);
     const profiles=arrangement.officePlan.plates.filter(p=>p.role==='ground'||p.role==='mezzanine'||p.role==='roof');
     if(profiles.some(p=>own(own(new api.CrossSection([p.polygon])).subtract(local)).area()>.00001))continue;
     const spill=arrangement.placements.some(p=>own(own(projectMesh(api,poseMesh(p,[0,0],0,height/2,[0,0],0),[0,0])).subtract(local)).area()>.00001);
     if(!spill)return {center,angle:0,height,width:bounds.max[0]-bounds.min[0],depth:bounds.max[1]-bounds.min[1],arrangement};
    }catch(e){last=String(e);}
   }
  }
  throw Error('No complete U-derived stack fits the boundary. '+last);
 }finally{owned.reverse().forEach(s=>s.delete());}
}

export function formOffice(api:ManifoldToplevel,id:OfficeId,mode:OfficeMode,region:CrossSection,origin:Pt,datum:number,bands:HeightBand[],zoneCap:number,setback:number,target?:number,spread=id==='void-edge-workspace',siteEdges:Pt[][]=[],siteSeed?:number,fit?:{fullHall?:boolean;gridFrame?:number;tryMultiple?:boolean}){
 const owned:{delete():void}[]=[];const own=<T extends {delete():void}>(s:T)=>{owned.push(s);return s;};
 try{
  let allowed=own(region.offset(-Math.max(0,setback),'Miter'));
  for(const band of bands)if(band.cap<20)allowed=own(allowed.subtract(band.section));
  if(zoneCap<20||allowed.isEmpty())throw Error('No eligible ground has the required 20 ft height.');
  const heightAt=(s:CrossSection)=>Math.min(zoneCap,...bands.filter(b=>own(s.intersect(b.section)).area()>1e-6).map(b=>b.cap));
  const letters:Letter[]=[],parts:FormationPart[]=[],layers:PlanLayer[]=[],forms:Manifold[]=[],studies=[];
  const checks:{id:string;passed:boolean;measurement:string}[]=[];
  type Job={tier?:TierField;piece:CrossSection;target?:number;field?:FieldPlacement&{width:number;depth:number;height:number;arrangement:Arrangement}};
  const jobs:Job[]=[];
  type EllipseLevel={ground:CrossSection;second:CrossSection;opening:CrossSection;sources:string[]};
  const levels:EllipseLevel[]=[];
  const defaults=WORKSPACE_DEFAULT_FIELDS[id];
  // Existing unseeded Polygon callers request complete fields. The seeded
  // site workflow also offers those strategies explicitly in the placement menu.
  const seed=siteSeed??0;
  const fieldMode=mode==='packed'?'boundary':mode==='uniform'?'adaptive':
   usesTierGuides(id)&&siteSeed===undefined&&mode!=='native'?mode:undefined;
  const tierBoundary=usesTierGuides(id)&&mode==='boundary'&&!fieldMode;
  const distribute=spread;
  const counts=new Set<number>();
  const parcels:{area:number;choices:number[]}[]=[];
  let lastFailure='';
  const pieces=id==='open-hall-workspace'&&mode==='boundary'?[allowed]:allowed.decompose().map(own);
  let assigned=0,areaSoFar=0;
  for(const piece of pieces){
   areaSoFar+=piece.area();
   const cumulative=target===undefined?0:Math.round(target*areaSoFar/allowed.area());
   const pieceTarget=target===undefined?undefined:Math.max(1,cumulative-assigned);
   assigned=cumulative;
   if(fieldMode){
    if(!usesTierGuides(id))throw Error('Complete tier fields require Cascaded or Undulating.');
    for(const tier of tierFields(api,id,fieldMode,piece,pieceTarget,spread,own,heightAt))
     jobs.push({piece,tier});
    continue;
   }
   if(mode==='boundary'&&id==='void-edge-workspace'){
    const seeds=packNativeFields(api,piece,defaults.width,defaults.depth);
    // Each cell has its own height cap. Count the fitted U/L guides for a
    // complete group, never a multiple of the lowest height on the parcel.
    function group(size:number,manual:boolean){
     const fields=selectFields(seeds,size,distribute);
     const cells:CrossSection[]=[];
     if(fields.length<2)cells.push(piece);
     else{
      const bounds=piece.bounds(),reach=2*Math.hypot(bounds.max[0]-bounds.min[0],bounds.max[1]-bounds.min[1]);
      for(const f of fields){
       let cell=piece;
       for(const other of fields){
        if(other===f)continue;
        const dx=other.center[0]-f.center[0],dy=other.center[1]-f.center[1],len=Math.hypot(dx,dy);
        const ux=dx/len,uy=dy/len,mx=f.center[0]+dx/2,my=f.center[1]+dy/2;
        const mask=own(new api.CrossSection([[[-reach,0],[reach,0],[reach,reach],[-reach,reach]].map(([t,d]):Pt=>[mx-uy*t-ux*d,my+ux*t-uy*d])],'EvenOdd'));
        cell=own(cell.intersect(mask));
       }
       const local=cell.decompose().map(own).sort((a,b)=>b.area()-a.area())[0];
       cells.push(local);
      }
     }
     return cells.map(cell=>({piece:cell,field:boundaryStack(api,cell,heightAt(cell),manual&&!distribute,manual)}));
    }
    const maximum=Math.max(1,seeds.length);
    const automatic=pieceTarget===undefined?group(distribute?maximum:1,false):undefined;
    let best:Job[]|undefined,delta=Infinity;
    for(let size=1;size<=maximum;size++){
     try{
      const trial=automatic&&distribute&&size===maximum?automatic:group(size,true);
      if(trial.some(job=>job.field.arrangement.officePlan.checks.some(c=>c.status==='fail')))continue;
      const n=trial.reduce((sum,job)=>sum+job.field.arrangement.placements.length,0);
      counts.add(n);
      const error=Math.abs(n-(pieceTarget??0));
      if(error<delta){delta=error;best=trial;}
     }catch(error){lastFailure=String(error);}
    }
    const selected=automatic??best;
    if(!selected)throw Error('No complete Void-Edge group fits this territory. '+lastFailure);
    jobs.push(...selected);
    continue;
   }
   if(mode==='boundary'){
    jobs.push({piece,target:pieceTarget});
    continue;
   }
   let best:Job[]=[],bestError=Infinity,bestArea=-1,preferredHeight=0;
   const choices=new Set<number>();
   const fixed=mode==='native';
   const heights=[...WORKSPACE_FIELD_PRESETS].reverse().filter(h=>h<=zoneCap&&(!fixed||h<=defaults.height));
   // Compare whole fields only. A lower height is eligible when the site caps a stack.
   for(const [width,depth] of fieldCandidates(id,mode,piece)){
    let autoSelected=false;
    const packed=packNativeFields(api,piece,width,depth);
    if(!packed.length)continue;
    const caps=packed.map(p=>heightAt(own(own(own(api.CrossSection.square([width,depth],true)).rotate(p.angle)).translate(p.center))));
    for(const height of heights){
     const eligible=packed.filter((_,i)=>caps[i]>=height);
     if(!eligible.length)continue;
     const field={width,depth,height};
     let arrangement:Arrangement;
     try{arrangement=planWorkspaceField(id,field,seed);}
     catch(error){
      if(fixed)throw error;
      lastFailure=error instanceof Error?error.message:String(error);
      continue;
     }
     const per=arrangement.placements.length;
     // Record only choices the manual search can reach. In adaptive
     // Void-Edge mode the maximum-area automatic group can be shorter.
     if(id==='void-edge-workspace'&&height>preferredHeight){
      choices.clear();
      preferredHeight=height;
     }
     if(id!=='void-edge-workspace'||height===preferredHeight){
      for(let n=1;n<=eligible.length;n++)choices.add(n*per);
     }
     // Keep the original automatic search. A taller candidate that loses
     // on area must still let a lower, wider group compete at this size.
     if(pieceTarget===undefined&&(autoSelected||(!distribute&&best.length)))continue;
     // For Void-Edge, first seat the preferred height allowed by the site.
     // The density target chooses whole stacks at that height.
     if(id==='void-edge-workspace'&&pieceTarget!==undefined&&best.length&&height<best[0].field!.height)break;
     const count=pieceTarget===undefined?(distribute?eligible.length:1)
       :Math.min(eligible.length,Math.max(1,Math.round(pieceTarget/per)));
     const error=pieceTarget===undefined?0:Math.abs(count*per-pieceTarget),area=count*width*depth;
     const taller=id==='void-edge-workspace'&&pieceTarget!==undefined&&best.length&&height>best[0].field!.height;
     if(!taller&&(error>bestError||(error===bestError&&area<=bestArea)))continue;
     bestError=error;bestArea=area;
     const chosen=pieceTarget===undefined&&!distribute?nearestField(eligible,piece):selectFields(eligible,count,distribute);
     best=chosen.map(p=>({piece,field:{...p,...field,arrangement}}));
     autoSelected=pieceTarget===undefined;
     if(id==='void-edge-workspace')break;
    }
   }
   if(!best.length)throw Error('No complete Workspace field fits the assigned territory and height limits.'+(lastFailure?' '+lastFailure:''));
   if(pieces.length>1)parcels.push({area:piece.area(),choices:[...choices]});
   else for(const n of choices)counts.add(n);
   jobs.push(...best);
  }
  for(const {piece,tier,field:placement,target:pieceTarget} of jobs){
   let center:Pt=[0,0],heading=0,h=20,width=40,depth=40,arranged:Arrangement|undefined;
   const heightFrom=(cap:number)=>cap>=60?60:cap>=40?40:20;
   if(tierBoundary){
    h=heightFrom(heightAt(piece));
    const choices=pieces.length>1?new Set<number>():counts;
    // Fit the existing grid in local axes, then return every part and guide
    // to the original site before measuring containment.
    const frame=id==='folded-undulating-work-surface'?fit?.gridFrame??0:0;
    const domain=frame?own(piece.rotate(frame)):piece;
    const finish=(site:ReturnType<typeof tierSite>)=>{
     // Coincident cut returns can triangulate across a concave site edge even
     // though the L-derived profile is contained. Re-seat only that extrusion
     // after closing sub-microfoot spikes, preserving its profile and levels.
     for(const part of site.parts){
      if(part.role==='wall'||part.role==='column')continue;
      const projected=own(projectMesh(api,siteMesh(part.solid,origin,datum),origin));
      if(own(projected.subtract(domain)).area()<.01)continue;
      const eps=1e-7,profile=part.profile;
      const inset=own(profile.offset(-eps,'Miter',1000));
      const cleaned=own(own(inset.offset(eps,'Miter',1000)).simplify(eps/2));
      if(own(cleaned.subtract(profile)).area()+own(profile.subtract(cleaned)).area()>.0001)
       throw Error('Cannot resolve the site edge of '+part.id+' without changing the plate.');
      const bottom=part.solid.boundingBox().min[2];
      const rebuilt=own(own(cleaned.extrude(part.top-bottom)).translate([0,0,bottom]));
      const actual=own(projectMesh(api,siteMesh(rebuilt,origin,datum),origin));
      if(rebuilt.status()!=='NoError'||own(actual.subtract(profile)).area()+own(profile.subtract(actual)).area()>=.01)
       throw Error('Plate mesh does not follow its site profile: '+part.id);
      part.solid=rebuilt;
     }
     return site.finish();
    };
    const {site,holes,solid:assembled}=fitTierDensity(()=>tierSite(api,domain,h,seed,own),finish,id===CASCADED,bands,choices,pieceTarget,fit?.tryMultiple);
    if(pieces.length>1)parcels.push({area:piece.area(),choices:[...choices]});
    const toWorld=(solid:Manifold)=>frame?own(solid.rotate([0,0,-frame])):solid;
    const solid=toWorld(assembled??finish(site)),prefix:string=id+'-'+studies.length+'-';
    const sources:string[]=site.guides.map((p,i)=>{
     const key=prefix+'guide-'+i;
     letters.push({id:key,letter:p.letter,nominalSizeFeet:p.scale,mesh:poseMesh(p,[0,0],-frame,0,origin,datum)});
     return key;
    });
    const plateSources=sources.filter((_,i)=>!['wall','column'].includes(site.guides[i].undulatingPlateRole??''));
    for(const part of site.parts){
     const name=prefix+part.id;
     parts.push({id:name,sources:part.guideIndices?.map(i=>sources[i])??plateSources,mesh:siteMesh(toWorld(part.solid),origin,datum)});
     const profile=frame?own(part.profile.rotate(-frame)):part.profile;
     layers.push({name,typology:id,top:datum+part.top,
      contours:profile.toPolygons().map(loop=>loop.map(([x,y]):Pt=>[x+origin[0],y+origin[1]]))});
    }
    checks.push(...site.checks);
    const {min,max}=domain.bounds(),x=(min[0]+max[0])/2,y=(min[1]+max[1])/2;
    const cos=Math.cos(frame*RAD),sin=Math.sin(frame*RAD);
    studies.push({center:[x*cos+y*sin,y*cos-x*sin] as Pt,heading:-frame,width:max[0]-min[0],depth:max[1]-min[1],height:h,
     letters:sources.length,plates:site.parts.length,holes});
    forms.push(solid);
    continue;
   }
   if(tier){
    ({center,angle:heading,width,depth,height:h,arrangement:arranged}=tier);
   }else if(placement){
    center=placement.center;heading=placement.angle;width=placement.width;depth=placement.depth;h=placement.height;arranged=placement.arrangement;
    if(mode!=='boundary'&&id==='void-edge-workspace'){
     const fits=(poses:Pose[])=>poses.every(p=>{
      if(p.voidEdgeRole!=='wall')return true;
      const projection=own(projectMesh(api,poseMesh(p,center,heading,h/2,[0,0],0),[0,0]));
      return own(projection.subtract(piece)).area()<1e-6;
     });
     arranged=fitVoidEdgeHeading({width,depth,height:h},seed,fits,arranged);
     if(arranged!==placement.arrangement){
      checks.push({id:'Void-Edge site rotation',passed:true,measurement:'Used the next fitting heading to contain the full vertical U guides.'});
     }
    }
   }else if(mode==='boundary'&&id==='open-hall-workspace'){
    // The hall uses the entire inset perimeter in its local frame.
    let core=piece;
    for(let d=4;;d+=4){const inner=own(piece.offset(-d));if(inner.isEmpty())break;core=inner;}
    const pole=core.toPolygons()[0][0];center=[...pole];const local=own(piece.translate([-pole[0],-pole[1]]));
    h=heightFrom(heightAt(piece));
    arranged=fitOpenHallBoundary(api,local,h,pieceTarget,spread,poses=>poses.every(p=>{
     const footprint=projectMesh(api,poseMesh(p,[0,0],0,h/2,[0,0],0),[0,0]);
     try{
      const escape=footprint.subtract(local);
      try{return escape.area()<1e-6;}finally{escape.delete();}
     }finally{footprint.delete();}
    }),siteEdges.map(r=>r.map(([x,y]):Pt=>[x-pole[0],y-pole[1]])),counts,fit?.fullHall);
    const bounds=local.bounds();width=bounds.max[0]-bounds.min[0];depth=bounds.max[1]-bounds.min[1];
   }else throw Error('Missing Workspace field placement.');
   const plan=arranged.officePlan,failed=plan.checks.filter(c=>c.status==='fail');
   if(failed.length)throw Error(failed.map(f=>f.label+' '+f.detail).join('. '));
   const built=tier?.built??buildOfficeWorkspace(api,plan,own);if(!built.combined||!built.form)throw Error('The source rules could not assemble the Workspace.');
   const world=(s:Manifold)=>own(own(s.rotate([0,0,heading])).translate([center[0],center[1],h/2]));
   const solid=world(built.combined);
   if(solid.status()!=='NoError'||solid.volume()<=0)throw Error('Invalid Workspace union.');
   const ids=arranged.placements.map((p,i)=>{
    const l={id:id+'-'+studies.length+'-guide-'+i,letter:p.letter,nominalSizeFeet:p.scale,mesh:poseMesh(p,center,heading,h/2,origin,datum)};
    if(tier&&l.mesh.positions.some((v,k)=>!Number.isFinite(v)||(k%3===1&&(v<datum-.001||v>datum+h+.001))))
     throw Error('Tier guide outside vertical envelope: '+l.id);
    letters.push(l);return l.id;
   });
   const prefix=id+'-'+studies.length+'-';
   const witnesses=tier?[
    'Native tier assembly · '+tier.footprint.toFixed(2)+' ft² projected, '+solid.volume().toFixed(2)+' ft³ solid.',
    plan.plates.filter(p=>p.role==='working').length+' displaced plates, '+
    plan.plates.filter(p=>p.role==='wall').length+' walls, '+plan.voids.length+' openings, '+
    plan.plates.filter(p=>p.role==='column').length+' grid columns.'
   ]:auditWorkspace(api,plan,built.combined,own);
   for(const [name,s] of [['form',built.form],['walls',built.walls]] as const)if(s)parts.push({id:prefix+name,mesh:siteMesh(world(s),origin,datum),sources:ids});
   const c=Math.cos(heading*RAD),sn=Math.sin(heading*RAD);
   const transform=([x,y]:Pt):Pt=>[origin[0]+center[0]+c*x-sn*y,origin[1]+center[1]+sn*x+c*y];
   for(const p of plan.plates){
    const openings=plan.voids.filter(v=>v.cut&&(v.plateIds?v.plateIds.includes(p.id):v.roles?.includes(p.role)));
    const outlines=[p.polygon,...(p.undulatingAdditionalLoops??[])];
    layers.push({name:prefix+p.id,typology:id,top:datum+h/2+p.zTop,contours:[
     ...outlines.map(loop=>loop.map(transform)),...openings.map(v=>v.polygon.map(transform).reverse()),
    ]});
   }
   if(id==='void-edge-workspace'){
    const profile=(ring:Pt[])=>own(own(own(new api.CrossSection([ring],'EvenOdd')).rotate(heading)).translate(center));
    const first=plan.plates.find(p=>p.role==='ground'),second=plan.plates.find(p=>p.id==='u-derived-level-10');
    const hole=plan.voids.find(v=>v.cut&&v.plateIds?.includes(second?.id??''));
    if(!first||!second||!hole)throw Error('Void Edge is missing its first ellipse, second plate or core opening.');
    levels.push({ground:profile(first.polygon),second:profile(second.polygon),opening:profile(hole.polygon),sources:ids});
   }
   const capture=(s:string,m:string)=>checks.push({id:s,passed:true,measurement:m});
   witnesses.forEach((m,i)=>capture('Finished geometry '+(i+1),m));
   plan.checks.filter(k=>k.status==='pass').forEach(k=>capture(k.label,k.detail));
   if(id==='open-hall-workspace'&&mode==='boundary')capture('Hall opening and skylights','One 20–40% opening, one roof-guide cut per complete column bay, grid piers and open entry.');
   const partHeights=solid.boundingBox();
   if(partHeights.min[2]<-.001||partHeights.max[2]>h+.001)throw Error('Workspace breaches its vertical envelope.');
   forms.push(solid);studies.push({center,heading,width,depth,height:h,letters:ids.length,plates:plan.plates.length,holes:plan.voids.length});
  }
  if(!forms.length)throw Error('No buildable Workspace components.');
  if(levels.length){
   if(!continuousPlatform(allowed))throw Error('Void-Edge requires one continuous platform across the eligible territory.');
   const spacing=voidEdgeRules.stack.spacing,thickness=voidEdgeRules.thickness.slab;
   for(const [index,piece] of allowed.decompose().map(own).entries()){
    const group=levels.filter(level=>own(level.ground.intersect(piece)).area()>.01);
    if(!group.length)continue;
    const together=(key:'second'|'opening')=>own(api.CrossSection.union(group.map(level=>level[key])));
    const second=together('second'),cores=together('opening');
    // The upper ellipses turn relative to the ground. Fit the platform to the
    // plates at this elevation so only the actual core openings remain clear.
    const plate=own(piece.subtract(cores));
    if(!continuousPlatform(plate))
     throw Error('The second Void Edge platform cannot connect across the permitted ground.');
    // A narrow bearing overlaps the existing slab. Keep its elliptical core open.
    const infill=own(plate.subtract(own(second.offset(-.04,'Round',2,72))));
    const solid=own(own(infill.extrude(thickness)).translate([0,0,spacing]));
    if(solid.isEmpty()||solid.status()!=='NoError')throw Error('The second Void Edge platform could not be formed.');
    const name='void-edge-workspace-level-two-'+(index+1);
    forms.push(solid);
    parts.push({id:name,mesh:siteMesh(solid,origin,datum),sources:group.flatMap(g=>g.sources)});
    layers.push({name,typology:id,top:datum+spacing+thickness,contours:infill.toPolygons().map(r=>r.map(([x,y]):Pt=>[x+origin[0],y+origin[1]]))});
    checks.push({id:'Continuous second platform '+(index+1),passed:true,measurement:plate.area().toFixed(1)+' ft² connected at the 10 ft datum around '+group.length+' second-level ellipses; '+cores.area().toFixed(1)+' ft² of core openings.'});
   }
  }
  // Measure the same upward faces as the exported and joined site meshes.
  // Projecting coincident shells directly can drop entire terrace footprints.
  const combined=own(api.Manifold.union(forms));
  let foot=own(projectMesh(api,siteMesh(combined,origin,datum),origin));
  const source=own(api.CrossSection.union(letters.map(l=>own(projectMesh(api,l.mesh,origin)))));
  const letterOutside=own(source.subtract(allowed)).area();
  let outside=own(foot.subtract(allowed)).area(),missing=own(region.subtract(foot)).area();
  // getMesh rounds vertices to Float32. For borderline gaps and overhangs, require
  // agreement within one Float32 step and recheck the unrounded solid at
  // the original containment tolerance. Never trim a mesh to the territory.
  if((outside>=.001&&outside<.01)||(missing>=.001&&missing<.01)){
   const precise=own(combined.project()),bounds=foot.bounds();
   const step=Math.max(1,...bounds.min.map(Math.abs),...bounds.max.map(Math.abs))*2**-23;
   if(own(foot.subtract(precise)).area()+own(precise.subtract(foot)).area()<.01&&
      own(foot.subtract(own(precise.offset(step)))).area()<1e-7&&
      own(precise.subtract(own(foot.offset(step)))).area()<1e-7){
    foot=precise;
    outside=own(foot.subtract(allowed)).area();
    missing=own(region.subtract(foot)).area();
   }
  }
  if(Math.max(outside,letterOutside)>.001)throw Error(id+' containment failed: architecture '+outside.toFixed(3)+' / letters '+letterOutside.toFixed(3)+' ft².');
  for(const band of bands)for(const l of letters){
   if(l.mesh.positions.some((v,i)=>i%3===1&&v-datum>band.cap+.001)&&own(own(projectMesh(api,l.mesh,origin)).intersect(band.section)).area()>.0001)throw Error('Workspace guide exceeds a local height cap.');
  }
  checks.push({id:'Site containment',passed:true,measurement:'Measured architecture and source letters inside the permitted site.'});
  if(tierBoundary&&target!==undefined)checks.push({id:'Manual letter target',passed:true,
   measurement:target+' requested, '+letters.length+' placed. '+(target===letters.length?'Target met.':'Closest tested complete arrangement. Required plate, wall and support guides stay together.')});
  const footprintArea=foot.area();
  if(fieldMode){
   const expected=jobs.reduce((area,job)=>area+(job.tier?.footprint??0),0);
   if(Math.abs(footprintArea-expected)>Math.max(.001,expected*1e-7))throw Error('Tier fields overlap or the projection is incomplete.');
   for(const band of bands){
    if(combined.boundingBox().max[2]<=band.cap+.0001)continue;
    const above=own(combined.trimByPlane([0,0,1],band.cap+.0001));
    if(!above.isEmpty()&&own(own(above.project()).intersect(band.section)).area()>.001)
     throw Error('Tier assembly exceeds the local height limit.');
   }
   if(combined.status()!=='NoError'||!Number.isFinite(footprintArea)||footprintArea<=0)throw Error('Invalid tier union.');
   const area=region.area();
   checks.push({id:'Assigned territory coverage',passed:true,measurement:
    studies.length+' complete fields · '+footprintArea.toFixed(2)+' of '+area.toFixed(2)+' ft² projected ('+
    (100*footprintArea/area).toFixed(2)+'%) · '+Math.max(0,area-footprintArea).toFixed(2)+' ft² open.'});
  }
  const letterCounts=parcels.length?splitTierCounts(parcels,allowed.area()):
    counts.size&&pieces.length===1?[...counts].sort((a,b)=>a-b):undefined;
  return {solid:combined.asOriginal(),parts,letters,layers,letterCounts,sourceArea:source.area(),footprintArea,missing,outside,height:combined.boundingBox().max[2],letterTarget:target??letters.length,office:{id,mode,distributed:distribute,sourceCommit:workspaceSourceCommit,version:workspaceRulesetIds(id).version,seed,studies,checks,letterOutside}};
 }finally{owned.reverse().forEach(s=>s.delete());}
}
