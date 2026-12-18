const a=require('../articulation-3/base.cjs'),{path,fs}=a,baseline=a.out,out=path.resolve(baseline,'../../production-3.1/v1');
const checkpoint='2cd06dcfd72d3162774be5094bedbcd45fdc9d67',meta={...a.meta,checkpoint,generator:'The Interface / Production 3.1'};
const save=(n,o)=>fs.writeFileSync(path.join(out,n+'.json'),JSON.stringify(o));
async function context(n){
 const c=await a.context(n),m=a.read(baseline,n);
 if(a.hash(path.join(baseline,m.file))!==m.sha256||m.sourceGeometry!==c.m.sourceGeometry||JSON.stringify(m.polygon)!==JSON.stringify(c.m.polygon))throw Error(n+' baseline');
 return {...c,m,q:a.read(baseline,n+'-measure'),items:a.meshes(baseline,m.file),profiles:a.g.unzip(path.join(baseline,n+'-profiles.json.gz')),zones:a.zones.filter(v=>v.n===n).map(v=>a.read(baseline,v.id).study)};
}
module.exports={...a,out,meta,checkpoint,save,baseline,context};
