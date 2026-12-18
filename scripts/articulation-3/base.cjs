const p=require('../articulation-detail/project.cjs'),fs=require('fs'),path=require('path'),z=require('zlib');
const g=require('../articulation-refinement-solids.cjs'),out=path.resolve(p.out,'../../production-3/v1');
fs.mkdirSync(out,{recursive:true});
const checkpoint='5602d5dd75dfe17395522f1f7a48c284eaad412f',meta={generator:'The Interface / Production 3',checkpoint,units:'world feet / GLB metres'};
const save=(n,data)=>fs.writeFileSync(path.join(out,n+'.json'),JSON.stringify(data));
const box=([x,y,u,v])=>[[x,y],[u,y],[u,v],[x,v]],inside=([x,z,a,b],[u,v])=>x<=u&&u<=a&&z<=v&&v<=b;
const zones=[
 {id:'S015',type:'Corner',name:'Clinical design exchange',rect:[1136,-2516,1294,-2424],rooms:['S-05','S-04','S-06'],scale:144,levels:[1.185,30.653]},
 {id:'N072',type:'Edge',name:'Waterfront critique studio',rect:[1224,-2044,1314,-1938],rooms:['N-03','N-05','N-02'],scale:96,levels:[1.403,10.653]},
 {id:'N008',type:'Internal',name:'Software commons',rect:[1194,-1938,1279,-1848],rooms:['N-01','N-02','N-04'],scale:96,levels:[1.403,10.653]}
].map(v=>{
 const n=v.id.startsWith('S')?'Southern':'Northern',r=g.survey.clusters.find(c=>c.name.startsWith(n)).regions.find(r=>r.id===v.id),s=g.index.studies.find(s=>s.field===v.id);
 const field=r.cells.map(([i,j])=>box([5*i-2.5,5*j-2.5,5*i+2.5,5*j+2.5]));
 return {...v,n,outline:box(v.rect),field,original:s?g.readStudy(s).scope:field,origin:r.center,angle:r.angle,reference:r,study:s?.id};
});
async function context(n){
 const k=await require('manifold-3d/manifold.js').default();k.setup();
 const m=p.read(p.out,n),q=p.read(p.out,n+'-measure'),gallery=p.read(p.prior,n+'-typology').gallery;
 if(p.hash(path.join(p.out,m.file))!==m.sha256) throw Error('2B3 checksum mismatch');
 const bag=[],f=g.frame(k,{center:[1200,m.datum,n==='Northern'?-1920:-2350],angle:0},bag);
 const archive=path.join(g.root,'approved-miami-clusters',m.parent.slice(0,8)+'.json.gz');
 if(p.hash(archive)!==gallery.sourceArchive)throw Error('Original checksum mismatch');
 const raw=g.unzip(archive),ori=raw.design.architecture.components;
 const items=p.meshes(p.out,m.file);
 const profiles=g.unzip(path.join(p.out,n+'-profiles.json.gz'));
 return {f,m,q,gallery,ori,items,profiles,raw,zones:zones.filter(a=>a.n===n),dispose:()=>bag.reverse().forEach(a=>a.delete())};
}
module.exports={...p,g,out,prior:p.out,b2:p.prior,meta,save,zones,checkpoint,box,inside,context,fs,path,z};
