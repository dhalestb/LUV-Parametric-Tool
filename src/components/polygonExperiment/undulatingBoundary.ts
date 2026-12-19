import {seededRandom} from '../geometryGenerator';
import type {OfficeSlot,Pt} from '../workspace-rules/contracts';
import {columnGridRule,columnGuideRule,columnRule,letterBounds,markCutGuides,tierCopyRule,tierPlateRule} from '../workspace-rules/folded-undulating-guide-rules';
import {baseCarvingRule,roofClearanceRule,slabRule,stepWallRule,tierPlacementRule} from '../workspace-rules/folded-undulating-work-surface.rules';
import {dims,inside,rect,spans,type TierSite} from './tieredBoundary';

export class UndulatingGridFitError extends Error {}

export function undulatingBoundary(site:TierSite,goal:'minRemoval'|'target'|'maxRemoval'='target'){
 const {domain,api,own,section,seed,height,thickness,rings,check}=site;
 const {min,max}=domain.bounds(),width=max[0]-min[0],depth=max[1]-min[1];
 const box=letterBounds(),size=columnGuideRule.defaultSize,pitch=columnGridRule.defaultSpacing;
 const hx=(box.max.x-box.min.x)/2,hy=(box.max.y-box.min.y)/2,footing=size*Math.max(hx,hy);
 const profile=columnRule.filledProfile(hx,hy);
 const grid=(axis:number)=>{
  const side=max[axis]-min[axis],mid=(max[axis]+min[axis])/2;
  const layout=columnGridRule.layout(side,footing,pitch);
  if(!layout||layout.nCols<2)throw Error('Undulating needs room for a complete column bay.');
  return Array.from({length:layout.nCols},(_,i)=>mid+(i-(layout.nCols-1)/2)*layout.spacingX);
 };
 const roof=slabRule.fromTips('roof',rings[0],site.ceiling,site.roofDepth);
 const pairs=site.guides.filter(p=>p.undulatingPlateRole==='ground').map(p=>{
  const lower:OfficeSlot={...p,prefer:'L',rz:Math.round(p.rz/90)*90};
  return {lower,upper:{...lower,z:site.roofMid}};
 });
 // Shift both the grid and its cut stations together. An interior center
 // always needs a complete post, even on a concave or diagonal return.
 const originalX=grid(0),originalY=grid(1);
 const shifted=(axis:number,initial:number[],delta:number)=>{
  if(!delta)return initial;
  const start=initial[0]+delta;
  // Include every station of this phase within the field, including any
  // new row entering at the opposite edge of the original bounding box.
  const first=start+Math.ceil((min[axis]-start)/pitch)*pitch;
  return Array.from({length:Math.floor((max[axis]-first)/pitch)+1},(_,i)=>first+i*pitch);
 };
 function fit(xs:number[],ys:number[]){
  if(xs.length<2||ys.length<2)return;
  const posts=[];
  for(const x of xs)for(const y of ys){
   if(!inside([x,y],rings))continue;
   const {lower,upper}=columnGuideRule.nearest(x,y,pairs);
   const guide=columnGuideRule.place(x,y,0,lower.rz,size);
   const post=columnRule.extrude(guide,profile,0,upper,posts.length);
   const seat=new api.CrossSection([post.polygon],'EvenOdd'),outside=seat.subtract(domain);
   try{if(outside.area()>1e-7)return;}finally{outside.delete();seat.delete();}
   posts.push({guide,post});
  }
  return posts.length?{xs,ys,posts}:undefined;
 }
 function fitGrid(){
  const centered=fit(originalX,originalY);
  if(centered)return centered;
  const phases=[];
  for(let u=-15;u<15;u++)for(let v=-15;v<15;v++){
   if(u||v)phases.push({dx:u*pitch/30,dy:v*pitch/30,d:u*u+v*v});
  }
  for(const {dx,dy} of phases.sort((a,b)=>a.d-b.d)){
   const trial=fit(shifted(0,originalX,dx),shifted(1,originalY,dy));
   if(trial)return trial;
  }
  throw new UndulatingGridFitError('No complete Undulating column grid fits this perimeter at '+pitch+' ft spacing.');
 }
 const {xs,ys,posts}=fitGrid();
 for(const {guide,post} of posts){
  if(!columnRule.reaches(post,0,roof))throw Error('A column missed the Undulating roof.');
  site.add(post.id,'column',section(post.polygon),post.zTop,post.thickness,site.slots([guide]));
 }
 const nodes=new Set(posts.map(({guide:g})=>g.x+','+g.y));
 const complete=xs.every(x=>ys.every(y=>!inside([x,y],rings)||nodes.has(x+','+y)));
 const equal=(axis:number[])=>axis.every((v,i)=>!i||Math.abs(v-axis[i-1]-pitch)<1e-6);
 check('Column L guides',complete&&equal(xs)&&equal(ys)&&nodes.size===posts.length,
  posts.length+' full columns at all interior nodes on the '+pitch+' ft grid.');
 // The outside bay takes the surplus beyond the last column line. Evaluate
 // area and connectivity on the actual site before assigning any heights.
 const lines=(stations:number[],axis:number)=>[min[axis],...stations.slice(1,-1),max[axis]];
 const x=lines(xs,0),y=lines(ys,1),cols=x.length-1,rows=y.length-1;
 const original=domain.area(),budget=baseCarvingRule.removalBudget(original);
 const aim=budget[goal];
 const random=seededRandom(seed);
 const candidates=Array.from({length:cols*rows},(_,i)=>{
  const u=i%cols,v=Math.floor(i/cols);
  const loop=rect(x[u],y[v],x[u+1],y[v+1]);
  const bay=own(section(loop).intersect(domain));
  return {i,loop,bay,area:bay.area()};
 }).filter(c=>c.area>dims.wallThickness**2&&c.bay.decompose().map(own).length===1);
 if(rows*cols===1){
  // The native single-bay rule makes an edge notch between the footings.
  const side=Math.min(width,depth);
  const g=columnGridRule.layout(side,footing,pitch);
  const cut=baseCarvingRule.plan(g,side/2,footing+columnGridRule.footingClearance,seed);
  const loop=cut.guideBays[0]?.map(([a,b]):Pt=>[(min[0]+max[0])/2+a,(min[1]+max[1])/2+b]);
  if(!loop)throw Error('Undulating needs a complete cut bay.');
  const bay=own(section(loop).intersect(domain));
  candidates.splice(0,candidates.length,{i:0,loop,bay,area:bay.area()});
 }
 let selected:typeof candidates=[],bestError=Infinity;
 for(let trial=0;trial<12;trial++){
  const order=candidates.slice();
  for(let i=order.length-1;i>0;i--){
   const j=Math.floor(random()*(i+1));
   [order[i],order[j]]=[order[j],order[i]];
  }
  let main=domain,removed=0;
  const chosen:typeof candidates=[];
  for(const c of order){
   if(removed+c.area>budget.maxRemoval)continue;
   if(removed>=budget.minRemoval&&Math.abs(removed+c.area-aim)>=Math.abs(removed-aim))continue;
   const next=own(main.subtract(c.bay));
   if(own(next.offset(-1e-5,'Miter')).decompose().map(own).filter(p=>p.area()>1e-6).length!==1)continue;
   main=next;removed+=c.area;chosen.push(c);
   if(removed>=aim)break;
  }
  const error=Math.abs(removed-aim);
  if(baseCarvingRule.acceptsRetained(1-removed/original)&&error<bestError){selected=chosen;bestError=error;}
  if(bestError<original*.01)break;
 }
 if(!selected.length)throw Error('No connected Undulating main plate retains '+baseCarvingRule.retainedPercentRange+'% of this territory.');
 const field={width,depth,height,undulatingCutSeed:seed},spacing=tierPlacementRule.defaultSpacing;
 const levels=tierPlacementRule.assign(selected.length,field,spacing,thickness);
 const top=site.floor+roofClearanceRule.lift(levels.below,spacing);
 site.lift(top);
 const ground=slabRule.fromTips('ground',rings[0],top,thickness);
 const slots:OfficeSlot[]=[];
 const bays=selected.map(c=>c.loop);
 const cuts=markCutGuides({guideBays:bays,outlines:bays,removed:0},[width/2,depth/2],[0,0],0,top-thickness/2,slots,field);
 const copies=tierCopyRule.copy(cuts.guideGroups,slots,ground,0,levels.assignedTiers,spacing,dims.offsetGuideSize);
 const tiers=tierPlateRule.fromGuides(copies,slots,ground);
 const profiles=tiers.map((plate,i)=>{
  const bay=own(section(plate.polygon).intersect(domain));
  if(own(section(plate.polygon).subtract(domain)).area()<1e-7){
   site.slots([...cuts.guideGroups[i],...copies[i]].map(j=>slots[j]));
   return bay;
  }
  // Replace out-of-site corners with measured perimeter returns on both levels.
  const traced=bay.toPolygons().map(loop=>site.trace(site.trace(loop,top-thickness/2,'cut'),plate.zTop-thickness/2,'offset',dims.offsetGuideSize));
  return own(new api.CrossSection(traced,'NonZero'));
 });
 const main=own(domain.subtract(own(api.CrossSection.union(profiles))));
 const retained=main.area()/original;
 check('Base plate retained area',baseCarvingRule.acceptsRetained(retained,1e-7)&&own(main.offset(-1e-5,'Miter')).decompose().map(own).filter(p=>p.area()>1e-6).length===1,
  (100*retained).toFixed(2)+'% on one connected slab.');
 check('Occupied plate tiers',tierPlacementRule.accepts(tiers.map(p=>(p.zTop-top)/spacing),levels,tiers.length,field),
  tiers.length+' cut bays at '+spacing+' ft steps, '+levels.above+' above and '+levels.below+' below.');
 site.add('ground','ground',main,top,thickness);
 site.add('roof','roof',site.roof,roof.zTop,roof.thickness);
 tiers.forEach((p,i)=>site.add(p.id,'working',profiles[i],p.zTop,p.thickness));
 // The grid already owns the full shared span. Register the bay boundaries
 // exactly on column lines and let the native seam rule pick the higher side.
 const stations=[x,y].map((axis,k)=>[...new Set([...axis,...bays.flat().map(p=>p[k])])].sort((a,b)=>a-b));
 const stride=stations[0].length-1,owner=new Int32Array(stride*(stations[1].length-1));
 bays.forEach((loop,i)=>{
  const u=stations[0].indexOf(Math.min(...loop.map(p=>p[0]))),v=stations[1].indexOf(Math.min(...loop.map(p=>p[1])));
  owner[v*stride+u]=i+1;
 });
 const seams=stepWallRule.seams({lines:stations,owner,width:stride},[ground,...tiers],dims.wallThickness);
 const faces=new Map([ground,...tiers].map((p,i)=>[p.id,i?profiles[i-1]:main]));
 let walls=0;
 for(const seam of seams){
  const {axis,start,end,boundary,lower,upper,lowerOnNearSide}=seam;
  const at=(u:number):Pt=>axis===0?[u,boundary]:[boundary,u];
  const forward=axis===0?lowerOnNearSide:!lowerOnNearSide;
  for(const [a,b] of spans(at(forward?start:end),at(forward?end:start),rings)){
   if(!inside([(a[0]+b[0])/2,(a[1]+b[1])/2],rings))continue;
   site.panel('undulating-tier-wall-'+(++walls),a,b,faces.get(upper.id)!,lower.zTop-thickness/2,upper.zTop-thickness/2,seam.far-seam.near);
  }
 }
}
