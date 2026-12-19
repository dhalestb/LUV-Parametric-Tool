import type {HeightBand} from './compositionHeights';
import type {OfficeSlot,Pt} from '../workspace-rules/contracts';
import {cascadeArchitectureRules as architecture,cascadeLetterRules as letters} from '../workspace-rules/cascaded-terraced-plates.rules';
import {advance,bearing,length,midpoint,perpendicular,vec} from '../workspace-rules/cascaded-layout';
import {anchorRunV} from '../workspace-rules/cascaded-v-guides';
import {cornerGuide,rotate} from '../workspace-rules/folded-undulating-guide-rules';
import {packNativeFields} from './flatDeepPacking';
import {CASCADED_FIELD} from '../workspace-rules/cascaded-runs';
import {dims,edges,inside,rect,spans,type TierSite} from './tieredBoundary';

const spacing=architecture.tiers.runs.defaultSpacing;
const fitter=letters.staggeredStarts.fitter;
type Fit=NonNullable<ReturnType<typeof letters.staggeredStarts.fitPlatforms>>;

function rails(fit:Fit,z:number,seed:number,counts:number[]){
 const {width,reaches,angle}=fit;
 const size=letters.guideSizes.sizing.runV(dims.mainGuideSize,width,reaches,counts);
 const headings=fit.vs.map(v=>(letters.runAlignment.bearing(v)+360)%360);
 const key=JSON.stringify([fit.vs.map(v=>v.foot),headings,width,reaches,size]);
 const vs=fit.vs.map(v=>letters.forkAngle.place(v,size,z,key,seed));
 const runs=vs.map((v,i)=>letters.runAlignment.fromV(v,width,reaches[i]));
 const shoulder=architecture.separation.forkOffset(fit.gap,width,angle*Math.PI/360);
 const base=letters.baseCorners.fromRails(runs[0],runs[1],headings[0],angle,width,shoulder);
 return {base,vs,runs};
}

// Each connected territory gets one pair of perimeter targets. Extend the
// longest line of packed centers until it meets the survey at either end.
// The street and water bands set polarity only, never the buildable area.
function accessAxis(site:TierSite,centers:Pt[],bands:HeightBand[]){
 const {domain,own}=site;
 const {min,max}=domain.bounds();
 const middle=midpoint(min,max);
 function reference(role:string){
  const band=bands.find(b=>b.role===role);
  if(!band)return;
  const overlap=own(band.section.intersect(domain));
  if(overlap.area()<1e-6)return;
  const bounds=overlap.bounds();
  return midpoint(bounds.min,bounds.max);
 }
 const street=reference('street'),water=reference('water');
 let a=centers[0],b=a;
 for(const p of centers)for(const q of centers)if(length(p,q)>length(a,b)){a=p;b=q;}
 const from=street??middle,to=water??middle;
 const horizontal=max[0]-min[0]>=max[1]-min[1];
 let axis:Pt=length(a,b)>0?vec(bearing(a,b)):length(from,to)>1e-6?vec(bearing(from,to)):horizontal?[1,0]:[0,1];
 const sense=(to[0]-from[0])*axis[0]+(to[1]-from[1])*axis[1];
 const major=Math.abs(axis[1])>Math.abs(axis[0])?1:0;
 if(sense < -1e-6 || (Math.abs(sense)<=1e-6 && axis[major]<0)){
  [a,b]=[b,a];
  axis=[-axis[0],-axis[1]];
 }
 return targets(site,a,b,axis);
}

function targets(site:TierSite,a:Pt,b:Pt,axis:Pt,local=false){
 const {min,max}=site.domain.bounds();
 const span=length(min,max);
 const perimeter=site.domain.toPolygons();
 const end=(p:Pt,sign:number)=>spans(p,advance(p,axis,sign*2*span),perimeter)[0][1];
 const entry=end(a,-1),exit=end(b,1);
 return {entry,exit,heading:bearing(entry,exit),local};
}
type Access=ReturnType<typeof accessAxis>;
class RunFitError extends Error {}

// Score travel from the bottom terrace through the landing to the top.
// Rotating both Vs together preserves their fork, spacing and handedness.
function turnsByAccess(fit:Fit,access:Access){
 const [up,down]=fit.vs.map(v=>letters.runAlignment.bearing(v));
 const score=(turn:number)=>Math.min(vec(up+turn-access.heading)[0],-vec(down+turn-access.heading)[0]);
 return Array.from({length:24},(_,i)=>15*i).sort((a,b)=>score(b)-score(a));
}

function placeFit(fit:Fit,turn:number,center:Pt,origin:Pt=[0,0]){
 const vs=fit.vs.map(v=>{
  const offset=rotate([v.foot[0]-origin[0],v.foot[1]-origin[1]],turn);
  return anchorRunV(v.run,advance(center,offset,1),letters.runAlignment.bearing(v)+turn);
 });
 return {...fit,vs,rotation:fit.rotation+turn};
}

// Search the actual domain with complete paired V footprints, including
// the open fork. The enclosing box supplies upper bounds only.
function fitRuns(site:TierSite,bands?:HeightBand[]){
 const {domain,rings,api,seed,height}=site;
 const {min,max}=domain.bounds(),width=max[0]-min[0],depth=max[1]-min[1];
 const field={width,depth,height,undulatingCutSeed:seed};
 const layout=fitter.layout(field,spacing);
 const limit=architecture.roofClearance.clearance.maximumTiers(height,spacing,site.thickness);
 const allocation=(fit:Fit,min:number)=>architecture.tiers.allocation.counts(fit.reaches,min,limit);
 const centers:Pt[]=[midpoint(min,max)];
 const grid=Math.sqrt(domain.area())/13;
 for(let y=min[1]+grid/2;y<max[1];y+=grid)for(let x=min[0]+grid/2;x<max[0];x+=grid){
  if(inside([x,y],rings))centers.push([x,y]);
 }
 const {minimum}=letters.platforms.dimensions;
 const anchor=centers.find(p=>inside(p,rings));
 const access=bands&&anchor?accessAxis(site,[anchor],bands):undefined;
 const maxTierLength=tierBudget(access?length(access.entry,access.exit):Math.min(width,depth),1);
 // Avoid sending either end through a narrow neck. Test the full width
 // out to the first boundary, including both terminal extensions.
 function connected(candidate:Fit,minLength:number){
  const {runs}=rails(candidate,0,seed,[1,1]);
  const counts=allocation(candidate,minLength);
  const held:typeof domain[]=[];
  const own=(p:typeof domain)=>{held.push(p);return p;};
  try{
   let main=domain;
   for(const [i,run] of runs.entries()){
    const reach=run.reach-run.reach/counts[i]+maxTierLength;
    const [a,d]=run.section(0),[b,c]=run.section(reach);
    const strip=own(new api.CrossSection([[a,b,c,d]],'EvenOdd'));
    const pieces=own(strip.intersect(domain)).decompose().map(own);
    const start=midpoint(...run.section(run.reach/2));
    const attached=pieces.find(p=>inside(start,p.toPolygons()));
    if(!attached)return false;
    main=own(main.subtract(attached));
   }
   return main.decompose().map(own).filter(s=>s.area()>1e-5).length===1;
  }finally{held.reverse().forEach(p=>p.delete());}
 }
 function search(minimumWidth:number,minLength:number,fixedWidth?:number,aim:Access|null|undefined=access){
  const minimumTierLength=letters.platforms.minimumTierLength(minLength,dims.wallThickness);
  const size={minimumWidth,minimumTierLength,fixedWidth};
  const fits:Fit[]=[];
  for(const angle of letters.forkAngle.angles){
   const pair=letters.forkAngle.trialPair(angle);
   const center=centers[0];
   const template=letters.staggeredStarts.fitPlatforms(field,center,pair,dims.wallThickness,layout,size,fitter.gapRatios,false)
    ??letters.staggeredStarts.fitPlatforms(field,center,pair,dims.wallThickness,layout,size,fitter.gapRatios,true);
   if(!template)continue;
   const {base,runs}=rails(template,0,seed,[1,1]);
   const outline=[base[0],...runs[0].section(runs[0].reach),base[3],base[4],...runs[1].section(runs[1].reach),base[7]];
   const origin=midpoint(midpoint(base[0],base[7]),midpoint(base[3],base[4]));
   const minimumScale=Math.max(minimumWidth/template.width,minimumTierLength/Math.min(...template.reaches),
    dims.wallThickness/length(base[4],base[5]),minimum/(Math.min(length(base[0],base[1]),length(base[6],base[7]))*Math.cos(angle*Math.PI/360)));
   let best:Fit|undefined;
   const local=(p:Pt,turn:number)=>rotate([p[0]-origin[0],p[1]-origin[1]],turn);
   const legal=(loop:Pt[])=>{
    const shape=new api.CrossSection([loop],'EvenOdd'),escape=shape.subtract(domain);
    try{return escape.area()<1e-7;}finally{escape.delete();shape.delete();}
   };
   // Preserve exact boundary contacts on rectangular sites, including
   // compact fields where there is no room to slide the fork.
   // Bound the native fit before making the L guides. Preserve the V pair,
   // connector proportions and width constraints if the template must shrink.
   const scaleLimit=Math.min(1,Math.floor(limit/2)*maxTierLength/Math.max(...template.reaches));
   // For single formations test the best-facing quadrant at every feasible
   // center, instead of attempting to spin an already wedged fork in place.
   const turns=aim?turnsByAccess(template,aim).slice(0,6):Array.from({length:24},(_,i)=>15*i);
   if(scaleLimit===1){
    for(const turn of aim?turns:[0]){
     const loop=turn?outline.map(p=>advance(center,rotate([p[0]-center[0],p[1]-center[1]],turn),1)):outline;
     if(!legal(loop))continue;
     const candidate=turn?placeFit(template,turn,center,center):template;
     if(connected(candidate,minimumTierLength)){best=candidate;break;}
    }
    if(best){fits.push(best);continue;}
   }
   let bestScale=0;
   for(const turn of turns){
    const offsets=outline.map(p=>local(p,turn));
    for(const center of centers){
     const fitsAt=(scale:number)=>{
      const loop=offsets.map(q=>advance(center,q,scale));
      return loop.every(p=>inside(p,rings))&&legal(loop);
     };
     let lo=Math.max(minimumScale,bestScale+.00001),hi=scaleLimit;
     if(lo>hi+1e-8||!fitsAt(lo))continue;
     for(let i=0;i<10;i++){
      const mid=(lo+hi)/2;
      if(fitsAt(mid))lo=mid;else hi=mid;
     }
     const candidate={...template,rotation:template.rotation+turn,width:template.width*lo,gap:template.gap*lo,
      floorArea:template.floorArea*lo*lo,reaches:template.reaches.map(r=>r*lo),
      vs:template.vs.map(v=>anchorRunV(v.run,advance(center,local(v.foot,turn),lo),letters.runAlignment.bearing(v)+turn))};
     if(connected(candidate,minimumTierLength)){best=candidate;bestScale=lo;}
    }
   }
   if(best)fits.push(best);
  }
  return {fits,minimumTierLength};
 }
 const preferred=letters.platforms.dimensions.fitSizes(field,search);
 // These targets are inferred, not fixed doors. When the only possible
 // fork faces another way, seat its targets on that local span instead of
 // invalidating the site or forcing a different territory allocation.
 const local=bands&&(!access||!preferred.fits.length);
 const {fits,minimumTierLength}=local&&access?letters.platforms.dimensions.fitSizes(field,(w,l,f)=>search(w,l,f,null)):preferred;
 if(!fits.length)throw new RunFitError('The assigned polygon cannot seat both Cascaded V runs and their connector.');
 const fit=fitter.select(fits,layout.angleChoice).footprint;
 const counts=allocation(fit,minimumTierLength);
 if(!bands)return {fit,counts,field,domain,maxTierLength,access:undefined};
 // Trace from the seated end tiers, never from a grid sample in a remote
 // lobe of a concave site. The two targets can be laterally offset.
 const [high,low]=rails(fit,0,seed,counts).runs.map((run,i)=>
  midpoint(...run.section(run.reach*(1-.5/counts[i]))));
 const axis=vec(!local&&access?access.heading:bearing(low,high));
 return {fit,counts,field,domain,maxTierLength,access:targets(site,low,high,axis,local)};
}

// Only the V pairs use local fields. Keep one base and roof across the real
// polygon, with a wall thickness on each side of the space between fields.
function initialPlans(site:TierSite,bands:HeightBand[]){
 const {api,domain,own}=site;
 const margin=dims.wallThickness;
 const minimum=letters.platforms.dimensions.minimum;
 for(let side=CASCADED_FIELD.width;side>=3*minimum;side-=2*margin){
  const pitch=side+2*margin;
  if(domain.area()<2*pitch*pitch)continue;
  const fields=packNativeFields(api,domain,pitch,pitch);
  if(fields.length<2)continue;
  // A surveyed edge can have any bearing. Inscribe the same square at the
  // nearest legal heading in every field so the forks share a landing height.
  const headings=fields.map(f=>Math.round(f.angle/15)*15);
  const size=Math.min(...fields.map(({angle},i)=>{
   const [c,s]=vec(angle-headings[i]);
   return side/(Math.abs(c)+Math.abs(s));
  }));
  const square=own(api.CrossSection.square(size,true));
  const plan=fitRuns({...site,domain:square,rings:square.toPolygons()});
  const centers=fields.map(f=>f.center);
  const access=accessAxis(site,centers,bands);
  const turns=turnsByAccess(plan.fit,access);
  const seat=(center:Pt,turn:number)=>{
   const cell=own(own(square.rotate(turn)).translate(center));
   return {...plan,access,maxTierLength:tierBudget(length(access.entry,access.exit),centers.length),domain:cell,fit:placeFit(plan.fit,turn,center)};
  };
  // Prefer a shared 15-degree heading. A cell may shift by up to one wall
  // thickness if the padded envelopes still fit and remain disjoint.
  const padded=own(api.CrossSection.square(size+2*margin,true));
  const shifts:Pt[]=[[0,0],...Array.from({length:8},(_,i)=>advance([0,0],vec(i*45),margin))];
  const localTurns=headings.map(h=>turns.find(t=>(t-h)%90===0)!);
  const worst=Math.max(...localTurns.map(t=>turns.indexOf(t)));
  for(const turn of turns.slice(0,worst+1)){
   if(localTurns.every(t=>t===turn))break;
   const envelope=own(padded.rotate(turn));
   const seats:Pt[]=[];
   const held:typeof domain[]=[];
   try{
    for(const [i,center] of centers.entries()){
     for(const shift of shifts){
      const at=advance(center,shift,1);
      const box=envelope.translate(at);
      const escape=box.subtract(domain);
      const fits=escape.area()<1e-6 && held.every(other=>{
       const overlap=other.intersect(box);
       try{return overlap.area()<1e-6;}finally{overlap.delete();}
      });
      escape.delete();
      if(fits){held.push(box);seats.push(at);break;}
      box.delete();
     }
     if(seats.length===i)break;
    }
    if(seats.length===centers.length)return seats.map(center=>seat(center,turn));
   }finally{held.forEach(p=>p.delete());}
  }
  // Quarter turns preserve each original square even in a tight packing.
  return centers.map((center,i)=>seat(center,localTurns[i]));
 }
 return [fitRuns(site,bands)];
}

// Two runs share each formation's part of the entry-to-exit distance.
// Reserve room for two minimum treads on shorter routes. The ceiling
// clearance rule still sets the number of tiers on each arm.
function tierBudget(distance:number,pairs:number){
 return Math.max(2*letters.platforms.dimensions.minimum,distance/(2*pairs));
}

// Measure the actual strip swept by each V, including the last tier's
// clipped return. Never credit the unused corners of a rectangular field.
function footprint(site:TierSite,plan:ReturnType<typeof fitRuns>){
 const {fit,domain,counts,maxTierLength}=plan;
 const {runs,base}=rails(fit,0,site.seed,counts);
 const shape=site.section(base);
 let area=0;
 const strips=runs.map((run,i)=>{
  const [a,d]=run.section(0);
  const [b,c]=run.section(run.reach-run.reach/counts[i]+maxTierLength);
  const clipped=site.own(site.section([a,b,c,d]).intersect(domain));
  area+=clipped.area();
  return clipped;
 });
 return {area,shape:site.own(site.api.CrossSection.union([shape,...strips]))};
}

// Search along the travel axis. Only the V connector and terraces need
// to fit, so empty rectangle corners may overhang a curved survey.
function routeSeats(allowed:TierSite['domain'],shape:TierSite['domain'],count:number){
 const {min,max}=allowed.bounds(),box=shape.bounds();
 const left=min[0]-box.min[0],right=max[0]-box.max[0];
 const bottom=min[1]-box.min[1],top=max[1]-box.max[1];
 if(right<left||bottom>top)return [];
 const points=shape.toPolygons().flat();
 const boundary=allowed.toPolygons().flatMap(edges).filter(([a,b])=>a[0]!==b[0]).map(([[x,y],[u,v]])=>({
  start:Math.min(x,u),end:Math.max(x,u),x,y,slope:(v-y)/(u-x)
 }));
 const step=dims.wallThickness,dx=box.max[0]-box.min[0]+2*step,dy=box.max[1]-box.min[1]+2*step;
 const nx=Math.max(1,Math.ceil((right-left)/step));
 const seats:Pt[]=[];
 for(let i=0;i<=nx;i++){
  const x=left+(right-left)*i/nx;
  // Intersect all ranges of Y translations that keep every vertex inside.
  // A final polygon subtraction catches edges spanning a hole or a notch.
  let ranges:Pt[]=[[bottom,top]];
  for(const [u,v] of points){
   const hits:number[]=[];
   for(const edge of boundary)if(edge.start<=x+u&&edge.end>x+u){
    hits.push(edge.y+(x+u-edge.x)*edge.slope-v);
   }
   hits.sort((a,b)=>a-b);
   const next:Pt[]=[];
   for(let j=0;j+1<hits.length;j+=2)for(const [lo,hi] of ranges){
    const start=Math.max(lo,hits[j]),end=Math.min(hi,hits[j+1]);
    if(end>=start)next.push([start,end]);
   }
   ranges=next;
   if(!ranges.length)break;
  }
  for(const [lo,hi] of ranges){
   const ny=Math.max(1,Math.ceil((hi-lo)/step));
   for(let j=0;j<=ny;j++){
    const y=lo+(hi-lo)*j/ny;
    if(seats.some(([a,b])=>x-a<dx&&Math.abs(y-b)<dy))continue;
    const moved=shape.translate([x,y]),escape=moved.subtract(allowed);
    const fits=escape.area()<1e-7;
    escape.delete();moved.delete();
    if(!fits)continue;
    seats.push([x,y]);
    if(seats.length===count)return seats;
   }
  }
 }
 return seats;
}

type Plan=ReturnType<typeof fitRuns>;
type Seat={plan:Plan;area:number;box:{min:Pt;max:Pt}};

export function cascadedFormations(site:TierSite,bands:HeightBand[],tryMultiple=false){
 const {api,domain,seed,height,own}=site;
 let reference:Plan[],access:Access;
 try{
  reference=initialPlans(site,bands);
  access=reference[0].access!;
 }catch(error){
  if(!tryMultiple||!(error instanceof RunFitError))throw error;
  // A long, narrow territory can seat repeated formations even when the
  // single spanning fork cannot fit. Keep the same street/water references.
  const samples=own(domain.offset(-letters.platforms.dimensions.minimum/2)).toPolygons().flat();
  if(samples.length<2)throw error;
  reference=[];
  access=accessAxis(site,samples,bands);
 }
 const distance=length(access.entry,access.exit);
 const minimum=letters.platforms.dimensions.minimum;
 const margin=dims.wallThickness;
 const allowed=own(own(domain.offset(-margin,'Miter')).rotate(-access.heading));
 const {min,max}=allowed.bounds();
 const span=max[0]-min[0];
 const maxPairs=Math.floor(span/(3*minimum));
 if(maxPairs<2&&reference.length)return reference;
 const clearance=architecture.roofClearance.clearance.maximumTiers(height,spacing,site.thickness);
 const minLength=letters.platforms.minimumTierLength(minimum,margin);
 let best:Plan[]=reference;
 let bestArea=reference.reduce((sum,p)=>sum+footprint(site,p).area,0);

 // Sample the route at different repeat counts. Fit each rectangular
 // template once, with enough room for the longest possible terminal.
 const widths=new Set<number>();
 for(let n=2;n<=maxPairs;n++){
  const pitch=span/n-2*margin;
  for(const ratio of [1,.85,.7]){
   const width=Math.round(pitch*ratio);
   if(width>=3*minimum&&width<=2*CASCADED_FIELD.width)widths.add(width);
  }
 }
 const candidates:Seat[]=[];
 const maxTierLength=tierBudget(distance,2);
 for(const width of widths){
  for(const aspect of [.6,.72,.84]){
   const depth=Math.floor(Math.min(Math.round(width*aspect),max[1]-min[1]));
   if(depth<2*minimum||width<=depth)continue;
   const field={width,depth,height,undulatingCutSeed:seed};
   const layout=fitter.layout(field,spacing);
   const size={minimumWidth:minimum,minimumTierLength:minLength};
   const cell=own(api.CrossSection.square([width,depth],true));
   for(const angle of letters.forkAngle.angles){
    const pair=letters.forkAngle.trialPair(angle);
    const trial=(exact:boolean)=>letters.staggeredStarts.fitPlatforms(field,[0,0],pair,margin,layout,size,fitter.gapRatios,exact);
    const fit=trial(false)??trial(true);
    if(!fit)continue;
    const counts=architecture.tiers.allocation.counts(fit.reaches,minLength,clearance);
    const template={field,counts,fit,domain:cell,access,maxTierLength};
    const {area,shape}=footprint(site,template);
    // Both arms must advance from the low end towards the high end.
    for(const turn of turnsByAccess(fit,access)){
     if(!fit.vs.every((v,i)=>vec(letters.runAlignment.bearing(v)+turn-access.heading)[0]*(i?-1:1)>1e-6))break;
     const projected=own(shape.rotate(turn-access.heading));
     const seats=routeSeats(allowed,projected,maxPairs);
     if(!seats.length)continue;
     const rotated=own(cell.rotate(turn));
     const box=projected.bounds();
     for(const p of seats){
      const center=rotate(p,access.heading);
      const plan={...template,domain:own(rotated.translate(center)),fit:placeFit(fit,turn,center)};
      candidates.push({area,plan,box:{min:advance(p,box.min,1),max:advance(p,box.max,1)}});
     }
    }
   }
  }
 }
 // Try each feasible starting fork, then fill the unused intervals in
 // descending area order. A tighter travel budget only trims free ends.
 candidates.sort((a,b)=>b.area-a.area);
 const measured=new Map<Seat,Map<number,number>>();
 function score(s:Seat,n:number){
  if(!measured.has(s))measured.set(s,new Map());
  const cache=measured.get(s)!;
  if(!cache.has(n))cache.set(n,footprint(site,{...s.plan,maxTierLength:tierBudget(distance,n)}).area);
  return cache.get(n)!;
 }
 for(const first of candidates){
  const chosen=[first];
  let [up,down]=first.plan.counts;
  for(const s of candidates){
   const [u,d]=s.plan.counts;
   if(Math.max(up,u)+Math.max(down,d)>clearance)continue;
   if(chosen.some(t=>[0,1].every(i=>s.box.min[i]<t.box.max[i]+2*margin-1e-6&&t.box.min[i]<s.box.max[i]+2*margin-1e-6)))continue;
   chosen.push(s);
   up=Math.max(up,u);down=Math.max(down,d);
   const n=chosen.length,limit=tierBudget(distance,n);
   if(chosen.some(({plan})=>plan.fit.reaches.some((r,i)=>r/plan.counts[i]>limit+1e-6)))break;
   if(chosen.reduce((total,c)=>total+c.area,0)>bestArea+.001){
    const area=chosen.reduce((total,c)=>total+score(c,n),0);
    if(area>bestArea+.001){
     best=chosen.map(c=>({...c.plan,maxTierLength:limit}));
     bestArea=area;
    }
   }
   if(n===maxPairs)break;
  }
 }
 // Use the registered compact preset only after the full-size route
 // search failed. Its entire 20 ft field must fit inside the setback,
 // including the unused corners. fitRuns still owns every dimension.
 if(!best.length&&tryMultiple&&maxPairs>=2){
  const cell=own(api.CrossSection.square(20,true));
  const plan=fitRuns({...site,domain:cell,rings:cell.toPolygons()});
  for(const turn of turnsByAccess(plan.fit,access)){
   if(!plan.fit.vs.every((v,i)=>vec(letters.runAlignment.bearing(v)+turn-access.heading)[0]*(i?-1:1)>1e-6))break;
   const seats=routeSeats(allowed,own(cell.rotate(turn-access.heading)),maxPairs);
   if(seats.length<2)continue;
   const maxTierLength=tierBudget(distance,seats.length);
   const rotated=own(cell.rotate(turn));
   best=seats.map(p=>{
    const center=rotate(p,access.heading);
    return {...plan,access,maxTierLength,domain:own(rotated.translate(center)),fit:placeFit(plan.fit,turn,center)};
   });
   break;
  }
 }
 if(!best.length)throw new RunFitError('The assigned polygon cannot seat single or repeated Cascaded V runs with their connectors.');
 return best;
}

function formRuns(site:TierSite,plan:ReturnType<typeof fitRuns>,top:number){
 const {api,own,section,check,thickness}=site;
 const {fit,field,domain,counts,maxTierLength}=plan;
 const seed=field.undulatingCutSeed,mid=top-thickness/2;
 const {vs,runs,base}=rails(fit,mid,seed,counts);
 letters.staggeredStarts.checkLanding(base,runs[1].direction,dims.wallThickness);
 site.slots(vs);
 const slots:OfficeSlot[]=[];
 function corners(points:Pt[],role:'ground'|'cut'){
  return points.map((p,i)=>{
   const next=points[(i+1)%points.length],prev=points[(i+points.length-1)%points.length];
   const heading=bearing(p,next),interior=(bearing(p,prev)-heading+360)%360;
   const size=letters.guideSizes.sizing.corner(dims.mainGuideSize,Math.min(length(p,prev),length(p,next)));
   return slots.push(cornerGuide(p,mid,heading+interior/2-45,size,role).slot)-1;
  });
 }
 const baseGuides=corners(base,'ground');
 const ground=architecture.connector.fromTips('ground',base,top,thickness);
 const baseFace=architecture.walls.readPlate(slots,ground,baseGuides);
 const cuts:number[][]=[],tiers:number[]=[];
 letters.sharedEdges.sections(runs,counts).forEach((stations,i)=>{
  for(let j=0;j<counts[i];j++){
   const [a,d]=stations[j],[b,c]=stations[j+1];
   cuts.push(corners([a,b,c,d],'cut'));
   tiers.push(architecture.tiers.step(i,j));
  }
 });
 const copies=letters.tierGuides.copy(cuts,slots,ground,0,tiers,spacing,dims.offsetGuideSize);
 const plates=architecture.terraces.fromGuides(copies,slots,ground);
 const seams=architecture.walls.sharedSteps(baseFace,plates.map((p,i)=>architecture.walls.readPlate(slots,p,copies[i])));
 site.slots(slots);
 // Score the native connector and steps before the site-specific returns.
 // The completed polygon is measured separately against the actual territory.
 const score=architecture.floorArea.measure(field,ground,plates,plates,[],fit.excessShare,fit.rotation);
 check('V rails and connector',fit.gap>0&&score.checks.every(c=>c.status==='pass'),
  fit.angle+'° fork, '+fit.width.toFixed(2)+' ft wide, '+counts[0]+' rising and '+counts[1]+' descending tiers. Field '+field.width.toFixed(1)+' x '+field.depth.toFixed(1)+' ft.');
 // Continue only the terminal rails. A concave field can re-enter that strip
 // elsewhere, so retain only the portion attached to the last tier.
 const bounds=domain.bounds(),envelope=rect(bounds.min[0],bounds.min[1],bounds.max[0],bounds.max[1]);
 const terminals=architecture.terraces.terminalTiers(counts[0],plates.length);
 const profiles=plates.map((p,i)=>{
  const original=section(p.polygon);
  if(!terminals.some(t=>t.index===i))return original;
  const extended=architecture.terraces.extendTerminal(p,envelope);
  const k=i<counts[0]?0:1,run=runs[k];
  const endStation=run.reach-run.reach/counts[k]+maxTierLength;
  const [a,d]=run.section(0),[b,c]=run.section(endStation);
  const bounded=own(section(extended.polygon).intersect(section([a,b,c,d])));
  const options=own(bounded.intersect(domain)).decompose().map(own);
  const end=options.find(s=>own(s.intersect(original)).area()>original.area()-.00001);
  if(!end)throw Error('A Cascaded terminal lost its receiving edge.');
  const traced=end.toPolygons().map(loop=>site.trace(loop,p.zTop-thickness/2,'offset',dims.offsetGuideSize));
  return own(new api.CrossSection(traced,'NonZero'));
 });
 if(plan.access){
  const {entry,exit,heading}=plan.access;
  const [x,y]=vec(heading);
  const station=(index:number)=>{
   const values=profiles[index].toPolygons().flat().map(([a,b])=>x*(a-entry[0])+y*(b-entry[1]));
   return (Math.min(...values)+Math.max(...values))/2;
  };
  const low=station(plates.length-1),high=station(counts[0]-1);
  const point=(p:Pt)=>p.map(v=>v.toFixed(1)).join(', ');
  check('Cascaded travel',high>low,
   (plan.access.local?'Local entry (':'Entry (')+point(entry)+') to exit ('+point(exit)+') in local ft. Low to high advances '+(high-low).toFixed(2)+' ft.');
 }
 const lengths=profiles.map((profile,i)=>{
  const [dx,dy]=runs[i<counts[0]?0:1].direction;
  const stations=profile.toPolygons().flat().map(([x,y])=>x*dx+y*dy);
  return Math.max(...stations)-Math.min(...stations);
 });
 check('Tier length',lengths.every(n=>n<=maxTierLength+1e-5),
  'Longest finished tier '+Math.max(...lengths).toFixed(2)+' ft along its V arm (limit '+maxTierLength.toFixed(2)+' ft).');
 const openings=[profiles.slice(0,counts[0]),profiles.slice(counts[0])].map(group=>own(api.CrossSection.union(group)));
 return {ground,plates,profiles,openings,seams};
}

export function cascadedBoundary(site:TierSite,plans:Plan[]){
 const {api,own,domain,rings,check,thickness}=site;
 // All forks share the same landing elevation and roof.
 const below=Math.max(...plans.map(p=>p.counts[1]));
 const top=architecture.tiers.baseElevation(site.floor,below,spacing),mid=top-thickness/2;
 site.lift(top);
 const groups=plans.map(plan=>formRuns(site,plan,top));
 const plates=groups.flatMap(g=>g.plates),profiles=groups.flatMap(g=>g.profiles);
 // One shared datum: the deepest descent touches the field floor and the
 // highest rise anywhere on the plate must clear the common roof.
 check('Roof clearance',architecture.roofClearance.acceptsStack(plates,0,site.ceiling-site.roofDepth),
  'The lowest slab meets the field floor and all tiers clear the shared roof.');
 const openings=groups.flatMap(g=>g.openings);
 const roofCuts=openings.map(opening=>own(new api.CrossSection(opening.toPolygons().map(loop=>site.trace(loop,site.roofMid,'roof')),'NonZero')));
 const roof=own(site.roof.subtract(own(api.CrossSection.union(roofCuts))));
 const occupiedFloor=own(api.CrossSection.union(profiles));
 const main=own(domain.subtract(occupiedFloor));
 check('Cascaded stepped coverage',occupiedFloor.area()>0,
  occupiedFloor.area().toFixed(2)+' ft² ('+(100*occupiedFloor.area()/domain.area()).toFixed(2)+'%) on rising and descending tiers.');
 check('Cascaded formations',Math.abs(occupiedFloor.area()-profiles.reduce((sum,p)=>sum+p.area(),0))<.001
  &&main.decompose().map(own).filter(p=>p.area()>.001).length===1,
  groups.length+' V pairs on one continuous base with non-overlapping tiers.');
 site.add('ground','ground',main,top,thickness);
 site.add('roof','roof',roof,site.ceiling,site.roofDepth);
 plates.forEach((p,i)=>site.add('cascade-tier-'+(i+1),'working',profiles[i],p.zTop,p.thickness));
 let step=0;
 for(const group of groups){
  check('Two clear roof openings',group.openings.every(c=>c.area()>0&&own(c.intersect(roof)).area()<.001),
   group.openings.map(c=>c.area().toFixed(1)).join(' and ')+' ft² of V-guided terraces.');
  const receiver=new Map([group.ground,...group.plates].map((p,i)=>[p.id,i?group.profiles[i-1]:main]));
  for(const {edge:[a,b],lower,higher} of group.seams)
   site.panel('cascade-wall-'+(++step),b,a,receiver.get(higher.id)!,lower.midplane,higher.midplane);
 }
 const seams=groups.flatMap(g=>g.seams);
 let walls=0;
 const edgeId=()=> 'cascade-edge-wall-'+(++walls);
 const mainRings=main.toPolygons();
 const occupied=profiles.map(p=>p.toPolygons());
 const left=(a:Pt,b:Pt,d:number)=>advance(midpoint(a,b),perpendicular(vec(bearing(a,b))),d);
 // Split the surveyed perimeter at every terrace contact. Only a solid
 // roof above a base edge can receive a full-height exterior wall.
 for(const loop of rings)for(const [a,b] of edges(loop))for(const [u,v] of spans(a,b,occupied.flat())){
  if(inside(left(u,v,.00001),mainRings))site.panel(edgeId(),u,v,main,0,site.roofMid);
 }
 // All non-step tier edges use the native reference heights. On the far
 // side of a descending terrace the exposed pocket also needs a return.
 for(const [i,p] of plates.entries())for(const loop of occupied[i])for(const [a,b] of edges(loop)){
  if(length(a,b)<1e-5)continue;
  const outside=left(a,b,-.00001),onBase=inside(outside,mainRings);
  if(seams.some(({edge:[u,v]})=>Math.abs(length(u,midpoint(a,b))+length(v,midpoint(a,b))-length(u,v))<1e-6))continue;
  const rising=p.zTop>top;
  site.panel(edgeId(),a,b,profiles[i],rising&&onBase?top:0,p.zTop-thickness/2);
  if(!rising&&onBase)site.panel(edgeId(),b,a,main,p.zTop,mid);
 }
 const builtSteps=site.parts.filter(p=>p.id.startsWith('cascade-wall-')).length;
 check('Plate L wall seats',builtSteps===plates.length&&site.parts.some(p=>p.id.startsWith('cascade-edge-wall-')),
  builtSteps+' shared steps, exterior panels and terrace returns.');
 return openings.length;
}
