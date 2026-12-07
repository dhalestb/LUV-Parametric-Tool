const {test,before}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {frame,base,index,json,unzip,digest,readStudy,height}=require('./articulation-refinement-solids.cjs');
const {assess,boundary}=require('./articulation-height-review.cjs');
const root=path.join(base,'production-2a1/v1'),manifest=json(path.join(root,'index.json'));
const published=[[100,45.5,45.5,37.2],[37.8,72,50.7,15.8],[100,51,50.6,36.2],[0,34.4,39,40.4]];
const developed=[[100,38.9,57,38.1],[28.5,41.7,71.6,15],[100,52.4,48.9,36.2],[18.8,23.3,48.5,33.2]];
let k;before(async()=>{k=await require('manifold-3d/manifold.js').default();k.setup();});
function open(file){const b=fs.readFileSync(path.join(root,file.file));assert.equal(digest(b),file.sha256);return unzip(path.join(root,file.file));}
test('independent study boundaries and immutable Production 2A references',()=>{
 assert.equal(manifest.entries.length,5);for(const [i,e] of manifest.entries.entries()){
 const s=e.study,d=open(e);assert.deepEqual(e.scope,d.sourceScope);if(i<4){const ref=index.studies.find(p=>p.id===s.id);assert.equal(e.baseline.sha256,ref.sha256);assert.deepEqual(readStudy(ref).scope,e.scope);}
 for(const other of manifest.entries.slice(0,i).filter(v=>v.study.parent===s.parent)){const a=new k.CrossSection(e.scope,'EvenOdd'),b=new k.CrossSection(other.scope,'EvenOdd'),overlap=a.intersect(b);try{assert.ok(overlap.area()<.005);}finally{a.delete();b.delete();overlap.delete();}}
 }
});
for(const [i,e] of manifest.entries.entries())test(e.study.field+' three states, physical floors, source placement, clear passages and upper-level access',()=>{
 const s=e.study,a=open(e),d=i<4?readStudy(s):open(e.baseline),h=height.clusters.find(p=>p.id===s.parent),domains=h.bands.map(b=>boundary(b.contours));
 assert.equal(d.parentGeometry,h.geometryHash);assert.equal(d.parent,s.parent);
 assert.ok(a.forms.some(g=>g.id===a.recommended));assert.ok(new Set(a.forms.map(f=>f.state.sourceHash)).size>=2);
 if(i<4){for(const [state,ref] of [[a.source,published[i]],[a.developed,developed[i]]])Object.values(state.published).slice(0,4).forEach((v,j)=>assert.ok(Math.abs(v-ref[j])<=.051));}
 for(const g of a.forms){
  const bag=[],f=frame(k,s,bag);
  try{
   function fetch(key){return key==='retained'?(d.retained??d.original):/^b\d+$/.test(key)?d.parts[+key.slice(1)]:a.pool[key];}
   const parts=g.parts.map(p=>({...p,body:f.solid(fetch(p.mesh))})),built=f.union([f.solid(fetch(g.retained)),...parts.map(p=>p.body)]);
   assert.equal(built.status(),'NoError');assert.ok(built.volume()>0);
   const review=open(json(path.join(root,'reviews.json'))[s.id])[g.id],pool=[fetch(g.retained),...g.parts.map(p=>fetch(p.mesh))].flatMap(m=>m.positions);
   const positions=Float32Array.from(review.refs.flatMap(v=>(v<0?review.extra:pool).slice(3*(v<0?-1-v:v),3*(v<0?-1-v:v)+3)));
   const ix=Uint32Array.from(review.indices);
   const proposal=open(json(path.join(root,'gathering.json'))[s.id])[g.id];
   assert.equal(proposal.sourceId,'Miami-2A1-v1-'+s.id+'-'+g.id);assert.equal(proposal.coverageConfirmed,false);
   assert.ok(!proposal.confirmedFloors?.length&&proposal.regions.length>0);
   const faces=[];for(let j=0;j<ix.length;j+=3)faces.push([ix[j],ix[j+1],ix[j+2]]);
   assert.equal(digest(JSON.stringify({positions:Array.from(positions),faces,up:'y',scale:1})),proposal.geometryHash);
   assert.equal(digest(Buffer.concat([Buffer.from(positions.buffer),Buffer.from(ix.buffer)])),review.hash);
   let volume=0;
   for(let j=0;j<ix.length;j+=3){
    const [a,b,c]=[ix[j],ix[j+1],ix[j+2]].map(id=>s.center.map((v,axis)=>positions[id*3+axis]-v));
    volume+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;
   }
   assert.ok(Math.abs(volume-built.volume())<Math.max(1,built.volume()*.0002),'Review boundary volume');
   for(const p of parts){assert.equal(p.body.status(),'NoError');
    if(!/^b\d+$/.test(p.mesh))for(const [j,b] of h.bands.entries())assert.equal(assess(fetch(p.mesh),domains[j],b.cap,h.datum).highFaces,0,p.id);}
   function clear(id,profile,top,head=7.5){assert.ok(profile.area()>.10,id);
    const air=f.clip(built,f.prism(profile,top+.03,head-.06)),floor=f.cut(f.prism(profile,top-.031,.021),built);
    assert.ok(air.volume()<.04&&floor.volume()<.04,id+' obstruction/support gap '+air.volume()+' / '+floor.volume());}
   for(const p of s.probes??[])if(['forum','shop'].includes(s.kind))clear(p.id,f.rings(p.points),s.level,p.height);
   const steps=parts.filter(p=>p.role==='stair'&&/tread |forum stair |access stair /.test(p.id));
   assert.ok(steps.length>=15);for(const p of steps){let shape=f.inset(f.project(p.body),-.18);
    if(p.id.startsWith('access stair ')){const width=s.kind==='studio'?12:13;shape=f.clip(shape,f.rect(-30,width+.45,30,width+4));}
    clear(p.id,shape,p.body.boundingBox().max[1]+s.center[1]);}
   const ground=g.floors[0].level,upper=g.floors[1].level;
   const tops=steps.map(p=>p.body.boundingBox().max[1]+s.center[1]);assert.ok(Math.abs(tops.at(-1)-upper)<.01);
   for(let j=0;j<tops.length;j++){
    const rise=tops[j]-(j?tops[j-1]:ground);assert.ok(rise>0&&rise<.67,prefix('riser'));
    if(j){const a=f.project(steps[j-1].body),b=f.project(steps[j].body);assert.ok(f.clip(f.inset(a,.03),b).area()>.035,prefix('tread edge'));}
   }
   if(s.kind==='forum'){
    const old=parts.find(p=>p.id==='overlook gallery'),added=parts.find(p=>p.id==='Perimeter technology breakout and overlook');
    assert.ok(f.clip(f.inset(f.project(old.body),.03),f.project(added.body)).area()>.12,'New gallery joins the inherited overlook');
   }
   function prefix(detail){return s.field+' '+g.id+' '+detail;}
   for(const v of g.validation.air)clear(v.id,f.rings(v.rings),v.y,v.height);
   assert.ok(g.validation.checks.every(p=>p.pass));assert.ok(g.floors.every(l=>l.net>80&&l.gross>=l.net));assert.ok(g.floors.some(l=>l.added>75));
   assert.equal(g.state.published.centralized,null);assert.equal(g.state.refined.centralized,null);assert.ok(g.state.floors.length>0);
   assert.equal(g.state.versions.refined.verticallyIntegrated,'covered-double-height-candidate-v1');
   assert.equal(Object.keys(g.state.drawings).length,5);assert.ok(Object.values(g.state.drawings).some(v=>v.length>0));
  }finally{bag.reverse().forEach(x=>x.delete());}
 }
 const best=a.forms.find(g=>g.id===a.recommended).state;
 if(s.kind==='shop')assert.ok(best.measures.dominant>a.developed.measures.dominant);
 if(s.kind==='studio'){assert.equal(a.pierIds.length,11);assert.ok(best.measures.doubleArea>a.developed.measures.doubleArea*3);}
 if(s.kind==='recovery'){assert.equal(a.source.measures.doubleArea,0);assert.ok(best.measures.doubleArea>500);}
});
