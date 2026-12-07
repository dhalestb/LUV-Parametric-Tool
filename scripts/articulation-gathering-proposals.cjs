// Compute the unconfirmed published proposals once for each immutable solid.
// The interactive confirmation and local annotation restoration still belong to Evaluations.
const path=require('node:path'),fs=require('node:fs'),z=require('node:zlib');
const {readStudy,unzip,json,digest}=require('./articulation-refinement-solids.cjs');
require('./ts-test-register.cjs');
const v='../src/components/evaluations-v50e47fa/v4/';
const {buildV4Context}=require(v+'evaluateV4.ts'),{centralizedContext}=require(v+'centralizedContext.ts');
const {reconstructArchitecturalRegions}=require(v+'architecturalRegions.ts'),{createSpatialReview}=require(v+'spatialReviewFactory.ts'),{geometryHash}=require(v+'verifiedCentralizedResult.ts');
async function gathering(root){
 const k=await require('manifold-3d/manifold.js').default();k.setup();
 const catalog=json(path.join(root,'index.json')),files={};
 for(const e of catalog.entries){
  const s=e.study,base=e.baseline.root==='2a1'?unzip(path.join(root,e.baseline.file)):readStudy(s),rev=unzip(path.join(root,e.file));
  const topology=unzip(path.join(root,e.review.file)),states={};
  const source=key=>key==='retained'?(base.retained??base.original):/^b\d+$/.test(key)?base.parts[+key.slice(1)]:rev.pool[key];
  for(const phase of ['original','baseline',...rev.forms.map(f=>f.id)]){
   const f=rev.forms.find(f=>f.id===phase),t=topology[phase];
   const pool=t?(f?[source(f.retained),...f.parts.map(p=>source(p.mesh))]:[base.retained,...base.parts]).flatMap(m=>m.positions):[];
   const positions=t?Float32Array.from(t.refs.flatMap(v=>(v<0?t.extra:pool).slice(3*(v<0?-1-v:v),3*(v<0?-1-v:v)+3))):Float32Array.from(base.original.positions);
   const indices=t?.indices??base.original.indices,faces=[];for(let i=0;i<indices.length;i+=3)faces.push({vertices:indices.slice(i,i+3)});
   const id='Miami-2A1-v1-'+s.id+'-'+phase,ctx=centralizedContext(buildV4Context({positions,faces,up:'y',unitScale:1},id));
   const hash=await geometryHash({positions,faces},'y','feet');
   states[phase]=await createSpatialReview(ctx,reconstructArchitecturalRegions(ctx,{enabled:true}),{hash,id,filename:id+'.obj',unit:'feet',up:'y'},k);

  }
  const file=s.id+'-gathering.json.gz',bytes=z.gzipSync(JSON.stringify(states),{level:8});
  fs.writeFileSync(path.join(root,file),bytes,{flag:'wx'});files[s.id]={file,sha256:digest(bytes)};console.log('Prepared gathering review',s.id);
 }
 fs.writeFileSync(path.join(root,'gathering.json'),JSON.stringify(files),{flag:'wx'});
}
module.exports={gathering};
