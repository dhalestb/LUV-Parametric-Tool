const fs=require('node:fs'),path=require('node:path');
const {NodeIO}=require('@gltf-transform/core');
const {mergeDocuments,unpartition}=require('@gltf-transform/functions');
const {ALL_EXTENSIONS}=require('@gltf-transform/extensions');
const {out,prior,campus,read,meshes,hash,save,names,meta,palette,writeGlb,checkpoint}=require('./base.cjs');
const {verifyRoutes}=require('../articulation-campus/validation.cjs');
const {obj}=require('../articulation-source/build.cjs');
async function run(){
  const review=read(require('./base.cjs').baseline,'Review'),all=[],routes=[];
  for(const b of review.buildings){
    const m=read(out,b.name),q=m,local=meshes(out,m.file);
    routes.push(...q.paths.map(r=>({...r,building:b.name})));
    b.assets['2b']=b.assets.final;
    b.assets.final={file:path.relative(campus,path.join(out,m.file)).replaceAll('\\','/'),sha256:m.sha256};
    b.triangles=m.triangles;
    all.push(...local.map(e=>({...e,id:b.name+'/'+e.id,space:b.name+'/'+e.space})));
  }
  all.push(...meshes(campus,review.site.shared.file));
  const series=review.series.filter(r=>r.kind==="cinematic"||r.building==="Both").map(r=>{
    if(r.kind==='cinematic')return r;
    const verified=r.building==='Both'?verifyRoutes(all,[r],true)[0]:routes.find(v=>v.name===r.name);
    if(!verified?.complete)throw Error(r.name);
    return {...r,...verified};
  });
  const landscapeRoutes=[];
  for (const b of review.buildings){
    const arr=meshes(out,b.name+'.glb');
    const walks=review.landscapeRoutes.filter(v=>v.building===b.name&&/Upper landscaped gallery|upper garden promenade/.test(v.name));
    landscapeRoutes.push(...verifyRoutes(arr,walks,true).filter(s=>s.complete));
  }
  for(const id of ['S015','N072','N008']){
    const v=read(out,id).study;
    const walk=routes.find(s=>s.name===v.stair.name);if(!walk.complete)throw Error(id);
    series.push({...walk,name:id+' · '+v.name+' / stair and landing'});
    if(id==='S015'){
      const e=routes.find(r=>r.building==='Southern'&&r.name.includes('Interior'));
      const pts=e.points.filter(a=>a[0]>=v.rect[0]&&a[2]<=v.rect[3]);
      const route=verifyRoutes(all,[{...e,name:id+' · Clinical threshold',points:pts}],true)[0];
      if(route.complete) series.push(route);
    }
  }
  const combined=writeGlb('Campus',all,meta,out);
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const target=await io.read(path.join(out,'Campus.glb'));
  const context=await io.read(path.resolve(campus,'../../../samples/miami-waterfront.glb'));
  const scene=target.getRoot().getDefaultScene(),copy=mergeDocuments(target,context).get(context.getRoot().getDefaultScene());
  const root=target.createNode('Miami waterfront context').setScale(Array(3).fill(review.contextScale));
  scene.addChild(root);for(const c of [...copy.listChildren()])root.addChild(c);copy.dispose();
  target.getRoot().setDefaultScene(scene);
  await target.transform(unpartition());
  await io.write(path.join(out,'Miami-site.glb'),target);
  save('Review',{...review,checkpoint,version:'3.1',series,landscapeRoutes,combined,files:[]});
  console.log(series.length,landscapeRoutes.length);
  obj('Campus',all,out);
  fs.writeFileSync(path.join(out,'Miami.mtl'),Object.entries(palette).map(([id,[hex,label]])=>{
    const rgb=[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255).toFixed(4)).join(' ');
    return '# '+label+'\nnewmtl '+id+'\nKd '+rgb+'\nd '+(id==='glass'?'.42':'1')+'\n'+(id==='light'?'Ke '+rgb+'\n':'');
  }).join('\n'));
}
run().catch(e=>{console.error(e);process.exitCode=1;});
