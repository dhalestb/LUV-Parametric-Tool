import {isWorkspaceTypology} from '../workspaceDualRulesets';
import type {CrossSection,ManifoldToplevel} from 'manifold-3d';
import {clusteredCut} from './clusteredCut';
import {balanceWorkspaceTip,splitPointContacts,workspaceCuts} from './workspaceBoundaryCut';
import {cutArea} from './cutArea';
import {TYPOLOGIES,isLobbyTypology,type Assignment,type Registry,type SiteInput,type Typology,type Zone} from './model';
import {adapterForVariant} from './adapters';
import tolerancePolicy from './geometryTolerances.json';
export const allocationAreaTolerance=(area:number)=>Math.max(tolerancePolicy.allocationAbsoluteFeet2,area*tolerancePolicy.allocationRelative);
export type Point=[number,number];
export type Ring=Point[];
export type Strategy='area'|'geometry';
export function workspaceRegionLabel(strategy:Strategy,t:Territory){
 const method=strategy==='area'?'Area-based':'Geometry-informed';
 return method+' · '+t.typology+' territory · '+t.requestedPercent+'% · '+t.area.toFixed(1)+' ft²';
}
export type Controls={boundaryHall?:boolean;clustering?:number;areaCutAngle?:number;enabled:Record<Typology,boolean>;locked:Record<Typology,boolean>;minimumDiameter:Record<Typology,number>;seed:number;reserved:{id:string;polygon:Ring}[]};
export type Territory={id:string;typology:Typology;contours:Ring[];area:number;requestedPercent:number;achievedPercent:number;label:Point;components:number;screen:'passes-planning-screen'|'infeasible';findings:string[];rules:ReturnType<typeof adapterForVariant>;parameters:{A:Record<string,unknown>;B:Record<string,unknown>}};
export type Result={workspaceFit?:WorkspaceFit;workspaceIssue?:string;strategy:Strategy;seed:number;signature:string;source:{id:string;revision:string;fingerprint:string};permitted:Ring[];protected:Ring[];grossArea:number;protectedArea:number;allocatableArea:number;territories:Territory[];metrics:{outside:number;overlap:number;omitted:number;maxAreaError:number;tolerance:number;allocationTolerance?:number;valid:boolean;milliseconds:number};cutDirections:Point[]};
export type WorkspaceFit={input:string;density:Partial<Record<Typology,{counts:number[];placed:number}>>};
export type TerritoryState={controls:Controls;results:Partial<Record<Strategy,Result>>};
export const defaults=():Controls=>({enabled:Object.fromEntries(TYPOLOGIES.map(t=>[t,true])) as Controls['enabled'],locked:Object.fromEntries(TYPOLOGIES.map(t=>[t,false])) as Controls['locked'],minimumDiameter:Object.fromEntries(TYPOLOGIES.map(t=>[t,20])) as Controls['minimumDiameter'],seed:2041,reserved:[]});
export const compositionControls=(controls:Controls=defaults()):Controls=>({...controls,enabled:{...defaults().enabled,...controls.enabled},locked:{...defaults().locked,...controls.locked},minimumDiameter:{...defaults().minimumDiameter,...controls.minimumDiameter},clustering:controls.clustering??65});
export function redistribute(shares:Assignment['shares'],c:Controls):Assignment['shares'] {
 const next={...shares};let locked=0;const free:Typology[]=[];
 for(const t of TYPOLOGIES){if(!c.enabled[t]){if(c.locked[t]&&shares[t]!==0)throw Error('Unlock a nonzero allocation before disabling it.');next[t]=0;}else if(c.locked[t])locked+=shares[t];else free.push(t);}
 if(locked>100||(!free.length&&Math.abs(locked-100)>1e-8))throw Error('Locked percentages leave no valid redistribution.');
 const each=free.length?(100-locked)/free.length:0;free.forEach((t,i)=>{next[t]=i===free.length-1?100-locked-each*i:each;});return next;
}
export function validateAllocation(a:Assignment,c:Controls){let sum=0;for(const t of TYPOLOGIES){const n=a.shares[t]??(isWorkspaceTypology(t)?0:NaN);if(!Number.isFinite(n)||n<0||n>100)throw Error('Percentages must be finite and between 0 and 100.');if(!c.enabled[t]&&n!==0)throw Error('Disabled typologies must have zero allocation. Use explicit redistribution.');if(c.enabled[t])sum+=n;if(!Number.isFinite(c.minimumDiameter[t])||c.minimumDiameter[t]<=0)throw Error('Planning diameter must be positive.');}if(Math.abs(sum-100)>1e-8)throw Error(`Enabled allocations total ${sum}%; exactly 100% is required.`);if(!Number.isSafeInteger(c.seed))throw Error('Seed must be an integer.');}
export function hallControls(controls:Controls|undefined,boundary:boolean){
 // A second normalization must not reorder the controls in a cached signature.
 if(boundary&&controls?.boundaryHall)return controls;
 const {boundaryHall:previous,...rest}=controls??defaults();
 return boundary?{...rest,boundaryHall:true}:previous?rest:(controls??rest);
}
export const signature=(site:SiteInput,zone:Zone,a:Assignment,c:Controls)=>JSON.stringify({version:c.clustering===undefined?2:3,source:site.fingerprint,zone:zone.id,polygon:zone.polygon,holes:zone.holes,exclusions:site.exclusions,corridors:site.corridors,reservedAreas:site.reservedAreas,shares:a.shares,variants:a.variants,controls:c},(key,value)=>(isLobbyTypology(key)||isWorkspaceTypology(key))&&!a.shares[key]?undefined:value);
// Different sweeps can satisfy exactly the same requested shares. Bind each
// Workspace result to the contours it actually used, including exclusions.
export function territoryIdentity(input:string,plan:Result){
 if(plan.strategy!=='area'||!plan.territories.every(t=>isWorkspaceTypology(t.typology)))return input;
 return JSON.stringify([input,plan.permitted,plan.protected,plan.territories.map(t=>[t.typology,t.contours])]);
}
// Hall opening checks affect area sweeps only. Older geometry receipts
// serialized this flag either before or after clustering. Ignore just that
// flag, keeping the original signed site, exclusions, seed and shares.
function sameWorkspaceGeometry(input:string,r:Result){
 if(r.strategy!=='geometry'||!r.territories.every(t=>isWorkspaceTypology(t.typology)))return false;
 try{
  const prior=JSON.parse(r.signature),current=JSON.parse(input);
  delete prior.controls.boundaryHall;
  delete current.controls.boundaryHall;
  return JSON.stringify(prior)===JSON.stringify(current);
 }catch{return false;}
}
export function currentTerritoryResult(site:SiteInput,zone:Zone,a:Assignment,c:Controls,r:Result){
 const input=signature(site,zone,a,c);
 // Older studies stored only the input signature. Keep their measured plan.
 return (r.signature===input||r.signature===territoryIdentity(input,r)||sameWorkspaceGeometry(input,r))&&r.source.id===zone.id&&
  r.source.fingerprint===site.fingerprint&&r.source.revision===site.revision&&r.metrics.valid&&
  r.metrics.maxAreaError<=allocationAreaTolerance(r.allocatableArea);
}
let initializing:Promise<ManifoldToplevel>|undefined;
export function geometryKernel(){if(!initializing){const entry='/geometry-runtime/manifold-3.5.3/manifold.js';initializing=import(/* webpackIgnore: true */ entry).then(async module=>{const api:ManifoldToplevel=await module.default();api.setup();return api;}).catch(error=>{initializing=undefined;throw error;});}return initializing;}
export function signedArea(r:Ring){return r.reduce((sum,p,i)=>{const q=r[(i+1)%r.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;}
const positive=(r:Ring)=>signedArea(r)<0?[...r].reverse():r;
/** Deterministic interior label, maximizing sampled distance to all outer/hole edges. */
function interiorLabel(rings:Ring[]):Point {
 const points=rings.flat(),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);let minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys),best:Point=points[0],bestDistance=-1;const center:Point=[(minX+maxX)/2,(minY+maxY)/2],centrality=(p:Point)=>(p[0]-center[0])**2+(p[1]-center[1])**2;
 function distance(p:Point){let inside=false,distance=Infinity;for(const r of rings)for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[j],b=r[i];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));distance=Math.min(distance,(p[0]-a[0]-t*dx)**2+(p[1]-a[1]-t*dy)**2);}return inside?distance:-1;}
 for(let pass=0;pass<3;pass++){const sx=(maxX-minX)/16,sy=(maxY-minY)/16;for(let i=0;i<16;i++)for(let j=0;j<16;j++){const p:Point=[minX+(i+.5)*sx,minY+(j+.5)*sy],d=distance(p);if(d>bestDistance+1e-12||(Math.abs(d-bestDistance)<1e-12&&centrality(p)<centrality(best))){best=p;bestDistance=d;}}minX=best[0]-sx;maxX=best[0]+sx;minY=best[1]-sy;maxY=best[1]+sy;}
 return best;
}
// A continuous Open Hall needs one opening of at least 20% after a 10 ft gallery.
function fitsHallOpening(api:ManifoldToplevel,plan:Result){
 const hall=plan.territories.find(t=>t.typology==='open-hall-workspace');
 if(!hall)return true;
 const section=new api.CrossSection(hall.contours,'NonZero');
 const inset=section.offset(-10/Math.cos(Math.PI/36),'Round',2,36),cores=inset.decompose();
 try{
  if(hall.contours.length!==1||!cores.some(core=>core.area()>=.2*hall.area))return false;
  // A near-reversing corner creates a needle too thin to seat the corner guides.
  const ring=hall.contours[0];
  return ring.every((p,i)=>{
   const q=ring[(i+1)%ring.length],r=ring[(i+ring.length-1)%ring.length];
   const ax=q[0]-p[0],ay=q[1]-p[1],bx=r[0]-p[0],by=r[1]-p[1];
   return ax*by-ay*bx<=0||ax*bx+ay*by<.94*Math.hypot(ax,ay)*Math.hypot(bx,by);
  });
 }
 finally{cores.forEach(core=>core.delete());inset.delete();section.delete();}
}

function canBalanceTip(neighbor:Typology,last:Typology){
 return isWorkspaceTypology(neighbor)&&
   (last==='flat-deep-plan-plate'||last==='cascaded-terraced-plates'||last==='folded-undulating-work-surface');
}

// Recheck older point-connected allocations on generation only. Existing
// studies and cached plans with ordinary boundaries need no migration.
export function needsWorkspaceRefit(plan:Result,c:Controls){
 const neighbor=plan.territories.at(-2),last=plan.territories.at(-1);
 return plan.strategy==='area'&&c.clustering!==undefined&&c.clustering<100&&
   !!neighbor&&!!last&&canBalanceTip(neighbor.typology,last.typology)&&
   last.contours.length===1&&splitPointContacts(last.contours[0]).length===2;
}

export function generateTerritories(api:ManifoldToplevel,site:SiteInput,zone:Zone,a:Assignment,c:Controls,strategy:Strategy,registry:Registry,saved?:Result):Result {
 const plan=prepareTerritories(api,site,zone,a,c,strategy,registry,saved);
 // Use the same parcel in the preview, independent generation and composition.
 // Only area allocations made entirely of Workspaces can be recut here.
 if(strategy!=='area'||c.clustering===undefined||!plan.territories.every(t=>isWorkspaceTypology(t.typology)))return plan;
 const edge=plan.territories.find(t=>t.typology==='void-edge-workspace');
 if(!edge)return plan;
 const region=new api.CrossSection(edge.contours,'NonZero');
 try{
  if(continuousPlatform(region))return plan;
 }finally{region.delete();}
 const replacement=workspaceRefits(api,site,zone,a,c,registry)[0];
 if(!replacement)throw Error('Void-Edge needs a connected territory. No continuous layout fits these area shares.');
 return replacement;
}

// Probe slightly inside the contour to reject islands and point contacts
// without trimming any material from the actual platform.
export function continuousPlatform(region:CrossSection){
 const connected=(section:CrossSection)=>{
  const parts=section.decompose();
  try{return parts.filter(p=>p.area()>.001).length===1;}
  finally{parts.forEach(p=>p.delete());}
 };
 if(!connected(region))return false;
 const interior=region.offset(-.0001,'Miter');
 try{return connected(interior);}finally{interior.delete();}
}

function prepareTerritories(api:ManifoldToplevel,site:SiteInput,zone:Zone,a:Assignment,c:Controls,strategy:Strategy,registry:Registry,saved?:Result):Result {
 if(strategy==='area'&&saved?.strategy===strategy&&saved.territories.every(t=>isWorkspaceTypology(t.typology))&&
    currentTerritoryResult(site,zone,a,c,saved)&&!needsWorkspaceRefit(saved,c))return saved;
 const xs=zone.polygon.map(p=>p[0]),zs=zone.polygon.map(p=>p[1]);
 const longerInDepth=c.clustering!==undefined&&Math.max(...zs)-Math.min(...zs)>Math.max(...xs)-Math.min(...xs);
 const angle=c.areaCutAngle??(longerInDepth?90:0);
 const solve=(direction:number)=>territoriesAtAngle(api,site,zone,a,c,strategy,registry,direction);
 const initial=solve(angle);
 let bestScreened=initial;
 const hall=c.boundaryHall&&a.shares['open-hall-workspace']>0;
 const fits=(plan:Result)=>plan.metrics.valid&&plan.territories.every(t=>t.screen!=='infeasible')&&(!hall||fitsHallOpening(api,plan));
 if(strategy!=='area'||c.clustering===undefined||fits(initial))return initial;
 // Try another sweep direction before declaring a constrained layout infeasible.
 // The stored controls still describe the requested clustering and area shares.
 for(const delta of [90,45,-45,30,-30,60,-60,15,-15,75,-75]){
   const candidate=solve((angle+delta+180)%180);
   if(fits(candidate))return candidate;
   if(bestScreened.territories.some(t=>t.screen==='infeasible')&&candidate.metrics.valid&&candidate.territories.every(t=>t.screen!=='infeasible'))bestScreened=candidate;
 }
 if(hall){
  let bestCompact:Result|undefined,bestScore=Infinity;
  for(const delta of new Set([0,90,180,270,45,135,225,315,...Array.from({length:72},(_,i)=>i*5)])){
   const compact=territoriesAtAngle(api,site,zone,a,c,strategy,registry,angle+delta,true);
   if(!fits(compact))continue;
   // Prefer unfragmented territories, then the shortest combined edge length.
   const score=compact.territories.reduce((sum,t)=>sum+(t.components-1)*compact.allocatableArea+t.contours.reduce((n,ring)=>n+ring.reduce((s,p,i)=>{
    const q=ring[(i+1)%ring.length];return s+Math.hypot(p[0]-q[0],p[1]-q[1]);
   },0),0),0);
   if(score<bestScore){bestCompact=compact;bestScore=score;}
  }
  if(bestCompact)return bestCompact;
 }
 return bestScreened;
}
// Only used after a Workspace-only composition fails. Rank a bounded set of
// alternative cuts by compactness, with the same seed, shares and exclusions.
export function workspaceRefits(api:ManifoldToplevel,site:SiteInput,zone:Zone,a:Assignment,c:Controls,registry:Registry,requireHallOpening=true){
 const options:{plan:Result;score:number}[]=[];
 for(let turn=0;turn<24;turn++){
  const plan=territoriesAtAngle(api,site,zone,a,c,'area',registry,(c.areaCutAngle??0)+turn*15,false,true);
  if(!plan.metrics.valid||(requireHallOpening&&!fitsHallOpening(api,plan))||plan.territories.some(t=>t.screen==='infeasible'||t.components!==1||
   t.contours.some(r=>splitPointContacts(r).length!==1)))continue;
  let score=0;
  for(const t of plan.territories){
   const perimeter=t.contours.reduce((sum,loop)=>sum+loop.reduce((length,p,i)=>{
    const q=loop[(i+1)%loop.length];
    return length+Math.hypot(p[0]-q[0],p[1]-q[1]);
   },0),0);
   score+=perimeter*perimeter/t.area;
  }
  options.push({plan,score});
 }
 return options.sort((a,b)=>a.score-b.score).map(o=>o.plan);
}

function territoriesAtAngle(api:ManifoldToplevel,site:SiteInput,zone:Zone,a:Assignment,c:Controls,strategy:Strategy,registry:Registry,angle:number,compactHall=false,refit=false):Result {
 const start=performance.now();validateAllocation(a,c);
 if(c.clustering!==undefined&&(!Number.isFinite(c.clustering)||c.clustering<0||c.clustering>100))throw Error('Clustering must be between 0 and 100.');
 if(!site.protectionMetadataComplete)throw Error('Reimport the source Site JSON to recover corridor and protected-area metadata omitted by the foundation.');
 const owned:CrossSection[]=[];const own=(v:CrossSection)=>{owned.push(v);return v;};
 const section=(rings:Ring[])=>own(new api.CrossSection(rings,'NonZero'));
 const ringSection=(r:Ring)=>section([positive(r)]);
 try{
 const outer=ringSection(zone.polygon),protectedPieces:CrossSection[]=[];
 for(const p of [...site.exclusions,...site.reservedAreas,...c.reserved])protectedPieces.push(ringSection(p.polygon));
 for(const h of zone.holes)protectedPieces.push(ringSection(h));
 // All imported view/circulation corridor centerlines are conservatively reserved.
 // Square end caps and round joints cover their stated full width.
 for(const corridor of site.corridors){const w=corridor.widthFeet/2;for(let i=0;i<corridor.points.length-1;i++){const p=corridor.points[i],q=corridor.points[i+1],dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy);if(!len)continue;const ux=dx/len,uy=dy/len,nx=-uy*w,ny=ux*w;protectedPieces.push(ringSection([[p[0]-ux*w+nx,p[1]-uy*w+ny],[p[0]-ux*w-nx,p[1]-uy*w-ny],[q[0]+ux*w-nx,q[1]+uy*w-ny],[q[0]+ux*w+nx,q[1]+uy*w+ny]]));}}
 const protectedUnion=own(api.CrossSection.union(protectedPieces)),permitted=own(outer.subtract(protectedUnion)),clippedProtection=own(outer.intersect(protectedUnion));
 const area=permitted.area(),tolerance=Math.max(.001,area*1e-7),allocationTolerance=allocationAreaTolerance(area);
 if(area<=tolerance)throw Error('No allocatable area remains after protected regions.');
 const ids=TYPOLOGIES.filter(t=>c.enabled[t]&&a.shares[t]>0);
 // Seed rotates deterministic typology order; canonical order at seed 2041.
 const shift=((c.seed-2041)%ids.length+ids.length)%ids.length,order=[...ids.slice(shift),...ids.slice(0,shift)];
 if(compactHall)order.unshift(...order.splice(order.indexOf('open-hall-workspace'),1));
 const cuts=refit?workspaceCuts(api,permitted,order.map(id=>area*a.shares[id]/100),angle,c.clustering!,allocationTolerance,own):undefined;
 let remaining=permitted;const sections:CrossSection[]=[],territories:Territory[]=[],cutDirections:Point[]=[];

 for(let index=0;index<order.length;index++){
 const id=order[index],requested=area*a.shares[id]/100;
 const radians=angle*Math.PI/180;
 let n:Point=[Math.cos(radians),Math.sin(radians)];
 if(strategy==='geometry'){let length=-1;for(const r of remaining.toPolygons()){if(signedArea(r as Ring)<=0)continue;for(let i=0;i<r.length;i++){const p=r[i],q=r[(i+1)%r.length],dx=q[0]-p[0],dy=q[1]-p[1],d=Math.hypot(dx,dy);if(d>length+1e-8){length=d;n=[-dy/d,dx/d];}}}}
 cutDirections.push(cuts?.[index].normal??n);
 const clustered=strategy==='area'&&c.clustering!==undefined&&c.clustering<100&&!(compactHall&&id==='open-hall-workspace');
 let piece=cuts?.[index].piece??(index===order.length-1?remaining:own(clustered?clusteredCut(api,remaining,zone.polygon,n,requested,allocationTolerance,c.clustering!):cutArea(api,remaining,zone.polygon,n,requested,allocationTolerance)));
 const last=order[index+1];
 if(!cuts&&clustered&&index===order.length-2&&canBalanceTip(id,last)){
   piece=balanceWorkspaceTip(api,remaining,piece,c.minimumDiameter[last],allocationTolerance,own);
 }
 sections.push(piece);const contours=piece.toPolygons() as Ring[],measured=piece.area(),parts=piece.decompose();
 let label:Point=[0,0],bestArea=-1,screen:Territory['screen']='passes-planning-screen';const findings:string[]=[];
 for(const part of parts){const erosion=part.offset(-c.minimumDiameter[id]/2,'Round',2,32);if(erosion.isEmpty()){screen='infeasible';findings.push(`A component cannot contain the ${c.minimumDiameter[id]} ft planning-clearance disk.`);}if(part.area()>bestArea){bestArea=part.area();label=interiorLabel(part.toPolygons() as Ring[]);}erosion.delete();part.delete();}
 if(parts.length>1)findings.push(`${parts.length} disconnected components: future letter connectivity requires review.`);
 findings.push('Planning clearance is a user-selected geometric screen, not an authenticated typology minimum. Full A/B architectural fit remains unverified.');
 const rule=registry.items.find(t=>t.id===id)!;
 territories.push({id:`${zone.id}:${strategy}:${id}`,typology:id,contours,area:measured,requestedPercent:a.shares[id],achievedPercent:measured/area*100,label,components:parts.length,screen,findings,rules:adapterForVariant(registry,id,a.variants[id]),parameters:{A:rule.A.parameters,B:rule.B.parameters}});
 if(!cuts&&index<order.length-1)remaining=own(remaining.subtract(piece));
 }
 const union=own(api.CrossSection.union(sections)),outside=own(union.subtract(permitted)).area(),omitted=own(permitted.subtract(union)).area();let overlap=0;for(let i=0;i<sections.length;i++)for(let j=i+1;j<sections.length;j++)overlap+=own(sections[i].intersect(sections[j])).area();
 const maxAreaError=Math.max(...territories.map(t=>Math.abs(t.area-area*t.requestedPercent/100)));
 const result:Result={strategy,seed:c.seed,signature:signature(site,zone,a,c),source:{id:zone.id,revision:site.revision,fingerprint:site.fingerprint},permitted:permitted.toPolygons() as Ring[],protected:clippedProtection.toPolygons() as Ring[],grossArea:outer.area(),protectedArea:clippedProtection.area(),allocatableArea:area,territories,cutDirections,metrics:{outside,overlap,omitted,maxAreaError,tolerance,allocationTolerance,valid:outside<=tolerance&&overlap<=tolerance&&omitted<=tolerance&&maxAreaError<=allocationTolerance&&territories.every(t=>t.area>0),milliseconds:performance.now()-start}};
 result.signature=territoryIdentity(result.signature,result);
 return result;
 }finally{for(const shape of owned.reverse())shape.delete();}
}




