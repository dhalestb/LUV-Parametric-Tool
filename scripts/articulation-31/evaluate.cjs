const p=require('./base.cjs'),{crop}=require('../articulation-3/detail.cjs'),{evaluate}=require('../articulation-refinement-evaluation.cjs'),{join}=require('../articulation-campus/model.cjs');
async function run(id){
 const v=p.zones.find(v=>v.id===id),ctx=await p.context(v.n),a=p.meshes(p.out,id+'.glb');
 const original=crop(ctx.f,p.meshes(p.previous,v.n+'-original.glb'),v);
 if(!original.length)throw Error('missing parent');
 p.save(id+'-prior-evaluation',p.read(p.baseline,id+'-furnished-evaluation'));const tilt=[['saved',original],['developed',a.filter(e=>!(/ \/ (studio|perch|forum) \d+ \//.test(e.id)||e.space===v.id&&!e.id.includes('open stair'))||/spine|screen|lining|return|door|pocket|jamb|mullion|rail|glass/.test(e.id))],['furnished',a]];
 for(const [label,parts] of tilt){
   const name=id+'-'+label,mesh=join(parts.map(a=>a.mesh)),q=evaluate({positions:Array.from(mesh.positions),indices:Array.from(mesh.indices)},name);
   p.save(name+'-evaluation',q);console.log(name,q.refined);
 }
 ctx.dispose();
}
run(process.argv[2]);
