// Rebuild a single independently checksummed study in a new directory.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const {frame,index,height,readStudy,parent,recovery,digest}=require('./articulation-refinement-solids.cjs');
const {evaluate}=require('./articulation-refinement-evaluation.cjs');
const {design}=require('./articulation-refinement-design.cjs');
const {assess,boundary}=require('./articulation-height-review.cjs');
const trim=n=>Math.round(n*1000)/1000;
function save(out,name,data){
 const bytes=z.gzipSync(JSON.stringify(data),{level:7}),file=name+'.json.gz';
 fs.writeFileSync(path.join(out,file),bytes,{flag:'wx'});return {file,sha256:digest(bytes)};
}
function ledger(f,parts,built,levels){
 return levels.map(y=>{
   const atTop=p=>Math.abs(p.body.boundingBox().max[1]+f.s.center[1]-y)<.10;
   const floors=parts.filter(p=>atTop(p)&&['floor','circulation','services'].includes(p.role));
   const shape=list=>f.join(list.map(p=>f.project(p.body)));
   const profile=shape(floors),program=shape(floors.filter(p=>p.role==='floor'));
   const occupied=f.project(f.clip(built,f.prism(profile,y+.05,7.45))),free=f.cut(profile,occupied);
   return {level:trim(y),gross:trim(profile.area()),clear:trim(free.area()),net:trim(f.clip(program,free).area()),rings:f.contours(profile)};
 });
}
async function run(field,out){
 fs.mkdirSync(out,{recursive:true});const k=await require('manifold-3d/manifold.js').default();k.setup();
 let s=index.studies.find(s=>s.field===field),d;if(s)d=readStudy(s);else if(field==='N018')({s,d}=recovery(k));else throw Error(field);
 const bag=[],f=frame(k,s,bag),original=f.solid(d.original),retained=f.solid(d.retained??d.original);
 const previous=d.parts.map((p,i)=>({id:p.id,role:p.role,storey:p.storey,base:i,body:f.solid(p)}));
 const baseline=previous.length?f.union([retained,...previous.map(p=>p.body)]):original;
 const report=(m,id)=>{console.log(field,id);return evaluate(m,s.id+'-'+id);};
 const baselineBoundary=previous.length?f.mesh(baseline):d.original;
 const source=report(d.original,'original'),developed=previous.length?report(baselineBoundary,'2A'):source;
 const {reviewTopology}=require('./articulation-refinement-review.cjs'),reviews={};
 if(previous.length)reviews.baseline=reviewTopology([d.retained,...d.parts],baselineBoundary);
 const cluster=height.clusters.find(c=>c.id===s.parent),domains=cluster.bands.map(b=>boundary(b.contours));
 const piers=s.kind==='studio'?parent(s).components.filter(m=>d.sourceIds.includes(m.id)&&/pier/.test(m.id)):[];
 const pierSolids=piers.map(p=>f.solid(p.mesh)),pool={},forms=[];
 const ablations=[];
 if(s.kind==='studio'||s.kind==='shop'){
  const groups=s.kind==='studio'?[['Upper floor',p=>p.role==='floor'],['Screens and envelope',p=>p.role==='envelope'||p.role==='partitions']]:[['Service partitions',p=>p.role==='partitions'],['Exterior envelope',p=>p.role==='envelope']];
  for(const [name,omit] of groups){const removed=previous.filter(omit);if(!removed.length)continue;
   const state=report(f.mesh(f.union([retained,...previous.filter(p=>!omit(p)).map(p=>p.body)])),'without '+name);
   ablations.push({removed:removed.map(p=>p.id),name,measures:state.measures,published:state.published});}
 }
 function encode(body,ref,prev){
   if(prev&&Math.abs(prev.volume()-body.volume())<.000001)return ref;
   const m=f.mesh(body),key=digest(JSON.stringify(m));pool[key]=m;return key;
 }
 const obs={original:source.measures,baseline:developed.measures};
 for(const objective of ['occupation','openness','feedback',...(s.kind==='studio'?['sightlines']:[])]){
  const start=bag.length;
  const g=design(f,d,previous,retained,obs,objective==='feedback'?'openness':objective,['feedback','sightlines'].includes(objective)?forms.at(-1).state.measures:null,pierSolids);
  const built=f.union([g.keep,...g.parts.map(p=>p.body)]);if(built.status()!=='NoError')throw Error('Invalid developed solid');
  const evaluateProbe=(p,y,h,support=true)=>{
    const area=p.area(),blocked=f.clip(built,f.prism(p,y+.022,h-.044)).volume();
    const unsupported=support?f.cut(f.prism(p,y-.032,.022),built).volume():0;
    return {area:trim(area),height:trim(h),blocked:trim(blocked),unsupported:trim(unsupported),pass:area>.05&&blocked<.025&&unsupported<.025};
  };
  const checks=g.checks.map(p=>({id:p.id,route:!!p.route,...evaluateProbe(p.profile,p.y,p.h)}));
  for(const p of s.probes??[]){if(['shop','forum'].includes(s.kind))checks.push({id:p.id,...evaluateProbe(f.rings(p.points),s.level,p.height)});}
  const treads=g.walks.map(w=>evaluateProbe(w.profile,w.top,7.5));
  const air=g.voids.map(p=>({id:p.id,y:p.y,rings:f.contours(p.profile),...evaluateProbe(p.profile,p.y,p.h)}));
  const add=g.parts.filter(p=>p.base==null),limits=add.map(p=>{const m=f.mesh(p.body);return domains.reduce((n,b,i)=>n+assess(m,b,cluster.bands[i].cap,cluster.datum).highFaces,0);});
  const measuredBoundary=f.mesh(built),state=report(measuredBoundary,objective),levels=[g.ground,g.upperY];
  const floor=ledger(f,g.parts,built,levels),before=ledger(f,previous,baseline,levels);
  floor.forEach((row,i)=>{row.added=trim(f.cut(f.rings(row.rings),f.rings(before[i].rings)).area());row.previousGross=before[i].gross;row.previousNet=before[i].net;});
  const refs=g.parts.map(p=>({id:p.id,role:p.role,storey:p.storey,mesh:encode(p.body,'b'+p.base,previous[p.base]?.body)}));
  const kept=encode(g.keep,'retained',retained);
  const lookup=key=>key==='retained'?(d.retained??d.original):/^b\d+$/.test(key)?d.parts[+key.slice(1)]:pool[key];
  reviews[objective]=reviewTopology([lookup(kept),...refs.map(p=>lookup(p.mesh))],measuredBoundary);
  const stats={limits:limits.reduce((a,b)=>a+b,0),checks,treads,air};
  forms.push({id:objective,notes:g.notes,floors:floor,parts:refs,retained:kept,state,validation:stats});
  console.log(JSON.stringify({field,objective,counts:refs.length,limits:stats.limits,failed:checks.filter(p=>!p.pass),stairs:treads.filter(p=>!p.pass).slice(0,2),air:air.map(p=>[p.area,p.blocked]),areas:floor.map(p=>[p.net,p.added]),measures:state.measures}));
  bag.splice(start).reverse().forEach(p=>p.delete());
 }
 const valid=a=>a.validation.limits===0&&[...a.validation.checks,...a.validation.treads,...a.validation.air].every(v=>v.pass);
 const feasible=forms.filter(valid),key=s.kind==='shop'?'dominant':s.kind==='suite'?'walk':'doubleArea';
 feasible.sort((a,b)=>b.state.measures[key]-a.state.measures[key]||b.state.measures.sight-a.state.measures.sight);
 const recommended=feasible[0]?.id??null;
 const baselineRef=d.parts.length?{file:s.file,sha256:s.sha256,root:'2a'}:{...save(out,s.id+'-original',d),root:'2a1'};
 const file=save(out,s.id,{schema:1,source,developed,forms,pool,ablations,pierIds:piers.map(p=>p.id),recommended,ranking:key,sourceScope:d.scope,originalIs2A:!previous.length});
 const review=save(out,s.id+'-review',reviews);
 const meta={study:{...s,file:baselineRef.file,sha256:baselineRef.sha256},baseline:baselineRef,...file,recommended,review};
 fs.writeFileSync(path.join(out,s.id+'.entry.json'),JSON.stringify(meta),{flag:'wx'});
 bag.reverse().forEach(p=>p.delete());
}
if(require.main===module)run(process.argv[2],path.resolve(process.argv[3])).catch(e=>{console.error(e);process.exitCode=1;});
