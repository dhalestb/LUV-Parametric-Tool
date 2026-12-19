import {tierRows} from './tierRows';
import {buildOfficeWorkspace} from '../../../vendor/proto-form/src/components/officeWorkspaceGeometry';
import type {CrossSection,ManifoldToplevel,Manifold} from 'manifold-3d';
import {arrangeOfficeLetters,officePlanReady} from '../../../vendor/proto-form/src/components/officeWorkspaceRules';
import {packNativeFields,selectFields,type FieldPlacement} from './flatDeepPacking';
import type {TierId} from './model';
import type {OfficeMode} from './workspaceStudy';

// Each field is resolved by the original Workspace rules before any site transform.
// A failed dimension is not a license to trim plates, guides or courtyard edges.
function arrange(id:TierId,width:number,depth:number,height:number){
 const result=arrangeOfficeLetters([],id,12,[0,0,0],{width,depth,height});
 const plan=result.officePlan;
 if(!result.supported||!plan||plan.typology!==id||!result.placements.length||!officePlanReady(plan))
  throw Error(plan?.checks.filter(c=>c.status!=='pass').map(c=>c.detail).join(' ')||'No complete native guide set.');
 return {placements:result.placements,officePlan:plan};
}
type Assembly={
 arrangement:ReturnType<typeof arrange>; height:number;
 built:{form:Manifold;walls?:Manifold|null;combined:Manifold}; footprint:number;
};
export type TierField=FieldPlacement & {width:number;depth:number} & Assembly;
type Own=<T extends {delete():void}>(s:T)=>T;

export function tierFields(api:ManifoldToplevel,id:TierId,mode:OfficeMode,domain:CrossSection,target:number|undefined,spread:boolean,
 own:Own,heightAt:(section:CrossSection)=>number){
 const cascade=id==='cascaded-terraced-plates',native=cascade?40:60;
 const {min,max}=domain.bounds();
 const dx=max[0]-min[0],dy=max[1]-min[1];
 const sizes=new Set([native]);
 if(mode!=='native'){
  for(const n of [100,80,60,50,40,35,30,25,20])sizes.add(n);
  for(const span of [dx,dy]){
   const n=Math.floor((span+1e-6)/Math.max(1,Math.ceil(span/80)));
   if(n>=20)sizes.add(n);
  }
 }
 const options=[...sizes].map(n=>[n,n]);
 if(cascade&&mode!=='native'){
  for(const [w,d] of [[Math.floor(dx),Math.floor(dy)],[80,40],[60,40],[40,30],[40,20]])
   if(w!==d&&Math.min(w,d)>=20&&Math.max(w,d)<=120)options.push([w,d],[d,w]);
 }
 const cache=new Map<string,Assembly|null>();
 let lastFailure='';
 // Build once per distinct native field. Score the union of plates, walls
 // and structure, which can be smaller than the field (especially at a fork).
 function resolve(width:number,depth:number,height=20) {
  const key=[width,depth,height].join('/');
  if(cache.has(key))return cache.get(key);
  try{
   const arrangement=arrange(id,width,depth,height);
   const {combined,form,walls}=buildOfficeWorkspace(api,arrangement.officePlan,own);
   if(!combined||!form||combined.status()!=='NoError'||combined.volume()<=0)throw Error('Invalid native assembly.');
   const box=combined.boundingBox();
   if(box.min[2]<-height/2-.001||box.max[2]>height/2+.001)throw Error('Native assembly exceeds its field height.');
   const footprint=own(combined.project()).area();
   if(!(footprint>0 && footprint<=width*depth+.001))throw Error('Invalid native projection.');
   const result={arrangement,built:{combined,form,walls},height,footprint};
   cache.set(key,result);
   return result;
  }catch(e){lastFailure=String(e);cache.set(key,null);return null;}
 }
 const rectangle=(field:FieldPlacement & {width:number;depth:number})=>
  own(own(own(api.CrossSection.square([field.width,field.depth],true)).rotate(field.angle)).translate(field.center));
 // Compare maximum immediate area with a larger-field layout that can
 // accept smaller infill. Prefer fewer assemblies at equal area.
 const layouts=mode==='boundary'&&target===undefined?[false,true]:[false];
 let winner:TierField[]=[],coverage=0;
 for(const largeFirst of layouts){
  const selected:TierField[]=[];
  let remaining=domain;
  const budget=target;
  try{
   while(remaining.area()>=400-1e-6){
    let best:TierField[]=[],area=0,error=Infinity;
    for(const [width,depth] of options){
     if(largeFirst&&best.length&&width*depth<best[0].width*best[0].depth)continue;
     if(width*depth>remaining.area()+1e-5)continue;

     const fields=packNativeFields(api,remaining,width,depth);
     if(!fields.length)continue;
     if(!largeFirst&&budget===undefined&&fields.length*width*depth<=area+1e-6)continue;
     const assembly=resolve(width,depth);
     if(!assembly)continue;
     const per=assembly.arrangement.placements.length;
     const count=budget===undefined?fields.length:Math.min(fields.length,Math.max(1,Math.round(budget/per)));
     const difference=budget===undefined?0:Math.abs(count*per-budget);
     if(!largeFirst&&(difference>error||(difference===error&&count*assembly.footprint<=area)))continue;
     error=difference;area=count*assembly.footprint;
     best=selectFields(fields,count,spread).map(field=>({...field,width,depth,...assembly}));
     if(!largeFirst&&!error&&area>=remaining.area()-1e-5)break;
    }
    if(!best.length)break;
    selected.push(...best);
    if(mode!=='boundary')break;
    // A manual letter target selects the closest complete uniform set.
    if(budget!==undefined)break;
    const allocated:CrossSection[]=[];
    try{
     for(const f of best){
      const rect=api.CrossSection.square([f.width,f.depth],true),turned=rect.rotate(f.angle);
      try{allocated.push(turned.translate(f.center));}finally{turned.delete();rect.delete();}
     }
     const block=api.CrossSection.union(allocated);
     try{
      const next=remaining.subtract(block);
      if(Math.abs(remaining.area()-next.area()-best.reduce((sum,f)=>sum+f.width*f.depth,0))>.001){next.delete();throw Error('Tier packing overlap or escape.');}
      if(remaining!==domain)remaining.delete();
      remaining=next;
     }finally{block.delete();}
    }finally{allocated.forEach(s=>s.delete());}
   }
   const filled=selected.reduce((sum,f)=>sum+f.footprint,0);
   if(filled>coverage+1e-5||(Math.abs(filled-coverage)<1e-5&&selected.length<winner.length)){
    winner=selected;coverage=filled;
   }
   if(winner.length===1&&coverage>=domain.area()-1e-5)break;
  }finally{if(remaining!==domain)remaining.delete();}
 }
 if(mode==='boundary' && target===undefined && coverage<domain.area()-.1){
  // Resolve only competitive row layouts. Narrow ends can still accept a
  // complete compact Cascaded field when a longer fork is infeasible.
  for(const trial of tierRows(domain,cascade).slice(0,6)){
   if(coverage>=domain.area()-.1)break;
   const fields:TierField[]=[];
   for(const cell of trial.cells){
    const assembly=resolve(cell.width,cell.depth);
    if(assembly){fields.push({...cell,...assembly});continue;}
    if(!cascade)continue;
    const compact=resolve(20,20);
    if(!compact)continue;
    const a=cell.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const nx=Math.floor(cell.width/20),ny=Math.floor(cell.depth/20);
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
     const x=20*(i-(nx-1)/2),y=20*(j-(ny-1)/2);
     fields.push({...compact,width:20,depth:20,angle:cell.angle,
      center:[cell.center[0]+c*x-s*y,cell.center[1]+s*x+c*y]});
    }
   }
   if(!fields.length)continue;
   const block=own(api.CrossSection.union(fields.map(rectangle)));
   if(own(block.subtract(domain)).area()>.00001 ||
      Math.abs(block.area()-fields.reduce((sum,f)=>sum+f.width*f.depth,0))>.00001)continue;
   // A taper can leave room for another differently aligned whole bay.
   const gaps=own(domain.subtract(block));
   if(gaps.area()>=400 && !own(gaps.offset(-9.99)).isEmpty()){
    const compact=resolve(20,20);
    if(compact)for(const placement of packNativeFields(api,gaps,20,20))
     fields.push({...placement,width:20,depth:20,...compact});
   }
   const filled=fields.reduce((sum,f)=>sum+f.footprint,0);
   if(filled>coverage+.001){winner=fields;coverage=filled;}
  }
 }
 if(!winner.length)throw Error(id+' cannot fit a complete field. Increase its allocation or clustering. '+lastFailure);
 if(mode==='native'||target!==undefined)return winner;
 // A field crossing a band boundary inherits the lowest cap it touches.
 // Regenerate at a taller supported height only when the footprint holds.
 return winner.map(field=>{
  const cap=heightAt(rectangle(field));
  for(const height of [60,40]){
   if(height>cap)continue;
   const taller=resolve(field.width,field.depth,height);
   if(taller && taller.footprint>=field.footprint-.00001)return {...field,...taller};
  }
  return field;
 });
}
