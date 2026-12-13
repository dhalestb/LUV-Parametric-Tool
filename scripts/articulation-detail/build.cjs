const fs=require('node:fs'),path=require('node:path');
const {context,out,checkpoint,meta,save,writeGlb,surveyMesh,prior,read,hash,r3,bounds,boundary,xy}=require('./project.cjs');
const {develop,measure}=require('./plan.cjs');
const {verifyRoutes}=require('../articulation-campus/validation.cjs');
const {kit}=require('./kit.cjs');
async function build(name){
  const ctx=await context(name),{parent,m,q,t,paths,f}=ctx;
  fs.mkdirSync(out,{recursive:true});
  const remove=new Set(m.extensions.flatMap((r,i)=>r.name.endsWith('exterior gallery stair')?['path-'+i]:[]));
  const rooms=new Set(m.regions.map(r=>r.id));
  const items=parent.filter(e=>!remove.has(e.space)&&(!rooms.has(e.space)||/occupied floor finish|ceiling integrated|window mullion|perimeter sill|clerestory and windows|head beam|suspended room finish/.test(e.id)));
  for(const r of m.regions){
    const foot=f.rings(r.footprint);
    r.cap=Math.min(...m.bands.filter(b=>f.clip(foot,f.rings(b.contours)).area()>.001).map(b=>m.datum+b.cap-r.level-.04));
  }
  const saved=process.argv.includes('--reuse-layouts')?read(out,name+'-layouts'):null;
  const {plans,pieceList}=saved?{plans:saved,pieceList:[]}:develop(ctx,items);
  for(const [i,plan] of plans.entries()){
    if(saved)plan.bays.forEach((b,j)=>require('./kit.cjs').furniture(pieceList,m.regions[i],b,j));
    if(!plan.bays.length)pieceList.push(...parent.filter(e=>e.space===plan.id&&!items.includes(e)));
  }
  save(name+'-layouts',plans);
  if(process.argv.includes('--plan'))return ctx.dispose();
  items.push(...pieceList);
  const landscape=require('./gardens.cjs').plant(ctx,items);
  require('./connections.cjs').detail(ctx,items);
  const model=writeGlb(name,items,meta,out);
  const native=Object.fromEntries(items.filter(e=>e.native).map(e=>[e.id,e.native]));
  fs.writeFileSync(path.join(out,name+'-profiles.json.gz'),require('node:zlib').gzipSync(JSON.stringify(native)));
  const scene=surveyMesh(items);
  const routes=verifyRoutes(items,paths,true);
  const access=require('./connections.cjs').inspect(ctx,scene,routes);
  const regions=m.regions.map((r,i)=>measure(scene,r,plans[i]));
  const levels=[...new Set(regions.map(r=>r.level))].map(level=>{
    const sum=k=>r3(regions.filter(r=>r.level===level).reduce((v,r)=>v+r.measured[k],0));
    return {level,supported:sum('bearing'),coveredClear:sum('covered'),covered16:sum('double'),open:sum('sky')};
  });
  const gardens=landscape.views;
  const source={...m,...model,generator:meta.generator,checkpoint,previous:m.sha256,regions,gardens,extensions:m.extensions.filter(e=>!e.name.includes('exterior gallery stair')),changes:m.changes.filter(c=>items.some(e=>e.id===c.id)),landscape,access,removedParts:parent.filter(e=>!items.includes(e)).map(e=>e.id),newParts:items.slice(1).filter(e=>!parent.includes(e)).map(e=>[e.space,e.id,e.material])};
  save(name,source);
  save(name+'-measure',{name,levels,regions,gardens,routes,probes:[],checks:[],access});
  console.log(name,model.triangles,'triangles',Object.keys(native).length,'editable profiles',routes.filter(r=>!r.complete).map(r=>[r.name,r.blocked,r.failures[0]]));
  scene.g.dispose();ctx.dispose();
}
build(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
