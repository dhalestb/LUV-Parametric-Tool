const fs=require('node:fs'),path=require('node:path');
const {NodeIO}=require('@gltf-transform/core');
const {mergeDocuments,unpartition}=require('@gltf-transform/functions');
const {ALL_EXTENSIONS}=require('@gltf-transform/extensions');
const {out,prior,campus,read,meshes,hash,save,names,meta,palette,writeGlb,checkpoint}=require('./project.cjs');
const {verifyRoutes}=require('../articulation-campus/validation.cjs');
const {obj}=require('../articulation-source/build.cjs');
async function run(){
  const review=read(prior,'Review'),all=[],routes=[];
  for(const b of review.buildings){
    const m=read(out,b.name),q=read(out,b.name+'-measure'),local=meshes(out,m.file);
    routes.push(...q.routes.map(r=>({...r,building:b.name})));
    b.assets['2b']=b.assets.final;
    b.assets.final={file:path.relative(campus,path.join(out,m.file)).replaceAll('\\','/'),sha256:m.sha256};
    b.triangles=m.triangles;
    all.push(...local.map(e=>({...e,id:b.name+'/'+e.id,space:b.name+'/'+e.space})));
  }
  all.push(...meshes(campus,review.site.shared.file));
  const series=review.series.map(r=>{
    if(r.kind==='cinematic')return r;
    const verified=r.building==='Both'?verifyRoutes(all,[r],true)[0]:routes.find(v=>v.name===r.name);
    if(!verified?.complete)throw Error(r.name);
    return {...r,...verified};
  });
  const landscapeRoutes=routes.filter(r=>!series.some(v=>v.name===r.name)&&r.complete).map(r=>({...r,name:r.building+' · '+r.name}));
  const combined=writeGlb('Campus',all,meta,out);
  writeGlb('Architecture',all.filter(e=>!['soil','frond','groundcover','leaf','membrane','canopy'].includes(e.material)),meta,out);
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const target=await io.read(path.join(out,'Campus.glb'));
  const context=await io.read(path.resolve(campus,'../../../samples/miami-waterfront.glb'));
  const scene=target.getRoot().getDefaultScene(),copy=mergeDocuments(target,context).get(context.getRoot().getDefaultScene());
  const root=target.createNode('Miami waterfront context').setScale(Array(3).fill(review.contextScale));
  scene.addChild(root);for(const c of [...copy.listChildren()])root.addChild(c);copy.dispose();
  target.getRoot().setDefaultScene(scene);
  await target.transform(unpartition());
  await io.write(path.join(out,'Miami-site.glb'),target);
  save('Review',{...review,checkpoint,version:'2B.3',series,landscapeRoutes,combined,files:[]});
  console.log(series.length,landscapeRoutes.length,combined);
  obj('Campus',all,out);
  fs.writeFileSync(path.join(out,'Miami.mtl'),Object.entries(palette).map(([id,[hex,label]])=>{
    const rgb=[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255).toFixed(4)).join(' ');
    return '# '+label+'\nnewmtl '+id+'\nKd '+rgb+'\nd '+(id==='glass'?'.42':'1')+'\n'+(id==='light'?'Ke '+rgb+'\n':'');
  }).join('\n'));
}
run().catch(e=>{console.error(e);process.exitCode=1;});
