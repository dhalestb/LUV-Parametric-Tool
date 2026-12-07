const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), {gunzipSync}=require('node:zlib'),{createHash}=require('node:crypto');
const {assess,boundary}=require('./articulation-height-review.cjs');
const root=path.join(__dirname,'../public'),base=path.join(root,'architectural-articulation'),out=path.join(base,'production-2a/v1');
const json=file=>JSON.parse(fs.readFileSync(file));
const index=json(path.join(out,'index.json')),height=json(path.join(base,'inherited-heights.json')),survey=json(path.join(base,'survey.json'));
const hash=b=>createHash('sha256').update(b).digest('hex'), files=[];
function reopen(r){const b=fs.readFileSync(path.join(out,r.file));assert.equal(hash(b),r.sha256);return JSON.parse(gunzipSync(b));}
function close(a,b,eps=.03){assert.ok(Math.abs(a-b)<=eps,a+' differs from '+b);}
let k;
test.before(async()=>{k=await require('manifold-3d/manifold.js').default();k.setup();});
test('approved archive identities, world transforms and complete vertical column inventory',()=>{
 for(const c of index.clusters){
  const h=height.clusters.find(h=>h.id===c.id),p=survey.clusters.find(p=>p.id===c.id);
  const b=fs.readFileSync(path.join(root,'approved-miami-clusters',c.id.slice(0,8)+'.json.gz'));
  assert.equal(hash(b),c.archiveHash);assert.equal(c.archiveHash,h.archiveSha256);
  const original=JSON.parse(gunzipSync(b));assert.equal(original.design.architecture.geometryHash,c.hash);
  assert.equal(original.orientation.zoneId,h.zoneId);assert.deepEqual(original.orientation.site.coordinates,h.coordinates);
  assert.deepEqual(original.orientation.site.zones.find(z=>z.id===h.zoneId).polygon,p.polygon);
  const scan=reopen(c),counts=scan.rows.reduce((n,r)=>{n[r[3]]++;return n;},Array(9).fill(0));
  assert.equal(scan.rows.length,c.counts.flat().reduce((a,b)=>a+b,0));assert.ok(counts.every(n=>n>0));
  assert.equal(new Set(scan.rows.map(r=>r[0]+','+r[2])).size,c.columns);
  for(const r of scan.rows){assert.ok(r[1]>=0&&r[1]<h.bands[r[4]].cap);}
 }
});
for(const s of index.studies)test(s.id+' reopens as measurable solid geometry at its saved placement',()=>{
 const d=reopen(s),parent=height.clusters.find(h=>h.id===s.parent),owned=[],own=v=>(owned.push(v),v);
 try{
 const cs=r=>own(new k.CrossSection(r.map(t=>t.map(([x,z])=>[x,-z])),'EvenOdd'));
 function solid(m){
   const origin=d.precisionOrigin,v=new k.Mesh({numProp:3,vertProperties:Float32Array.from(m.positions,(n,i)=>n-origin[i%3]),triVerts:Uint32Array.from(m.indices),mergeFromVert:Uint32Array.from(m.mergeFromVert),mergeToVert:Uint32Array.from(m.mergeToVert)});
   const a=own(own(new k.Manifold(v)).translate(origin));assert.equal(a.status(),'NoError');return a;
 }
 assert.equal(d.parentGeometry,parent.geometryHash);assert.equal(d.parent,s.parent);assert.equal(d.version,1);assert.equal(d.metrics.id,s.id);
 assert.equal(d.sourceIds.length,s.sourceCount);assert.ok(d.letterIds.length>0);assert.ok(d.componentSubtractions.length>0);
 assert.deepEqual(d.metrics,sansFile(s));function sansFile({file,sha256,...rest}){return rest;}
 const original=solid(d.original),retained=solid(d.retained),elements=d.parts.map(solid),built=own(k.Manifold.union([retained,...elements]));
 // Measure the serialized triangles directly. Re-importing touching shells
 // into a Boolean kernel can simplify them before volume() is evaluated.
 function triangleVolume(m){
   const p=m.positions,ix=m.indices,o=d.precisionOrigin;let signed=0;
   for(let i=0;i<ix.length;i+=3){
     const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3;
     const ax=p[a]-o[0],ay=p[a+1]-o[1],az=p[a+2]-o[2];
     const bx=p[b]-o[0],by=p[b+1]-o[1],bz=p[b+2]-o[2];
     const cx=p[c]-o[0],cy=p[c+1]-o[1],cz=p[c+2]-o[2];
     signed+=(ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx))/6;
   }return signed;
 }
 close(triangleVolume(d.original)-triangleVolume(d.retained),s.removedVolume,.03);
 close(triangleVolume(d.retained),s.retainedVolume,.03);assert.ok(s.removedVolume>0);
 const parcel=cs([parent.polygon]),buffer=own(parcel.offset(.004));
 const domains=parent.bands.map(b=>boundary(b.contours));
 for(const [i,e] of d.parts.entries()){
  const projection=own(own(elements[i].rotate([90,0,0])).project());
  assert.ok(own(projection.subtract(buffer)).area()<.005,'outside '+e.id);
  for(const [j,b] of parent.bands.entries())assert.equal(assess(e,domains[j],b.cap,parent.datum).highFaces,0);
 }
 for(const p of s.probes){
   const base=cs(p.points),sweep=(y,h)=>own(own(own(base.extrude(h)).rotate([-90,0,0])).translate([0,y,0]));
   const probe=sweep(s.level+.015,p.height-.03),support=sweep(s.level-.035,.025);
   close(own(original.intersect(probe)).volume(),p.beforeObstruction,.15);
   close(own(built.intersect(probe)).volume(),0,.015);close(own(support.subtract(built)).volume(),0,.015);
 }
 for(const t of s.stairs){close(t.blocked,0);close(t.unsupported,0);}
 for(const l of s.ledger){close(l.added+l.reconstructed,l.gross);close(l.net+l.service+l.circulation+l.withheld,l.gross);assert.ok(l.roofed<=l.gross+.01);}
 if(s.kind==='studio'||s.kind==='suite'){const upper=s.ledger.at(-1);assert.ok(upper.added>.8*upper.gross);assert.ok(upper.net>300);assert.ok(s.stairs.length>10);}
 if(s.kind==='forum'){
   assert.ok(s.routeEnds&&s.stairs.length===20);const end=s.routeEnds[1],n008=survey.clusters.find(c=>c.id===s.parent).regions.find(r=>r.id==='N008');
   assert.deepEqual(end,[n008.center[0],n008.center[2]]);
   const ramp=d.parts.find(m=>m.id==='transition to original N008 floor');assert.ok(ramp);
   const far=Array.from({length:ramp.positions.length/3},(_,i)=>ramp.positions.slice(3*i,3*i+3)).filter(([x,,z])=>Math.hypot(x-end[0],z-end[1])>5.5);
   close(Math.max(...far.map(p=>p[1])),n008.center[1],.005);
 }
 files.push({scope:d.scope,parent:s.parent});
 }finally{owned.reverse().forEach(v=>v.delete());}
});
test('study boundaries are disjoint within each parent and support independent floor totals',()=>{
 assert.equal(files.length,4);for(let i=0;i<files.length;i++)for(let j=0;j<i;j++)if(files[i].parent===files[j].parent){
   const a=new k.CrossSection(files[i].scope,'EvenOdd'),b=new k.CrossSection(files[j].scope,'EvenOdd'),overlap=a.intersect(b);
   try{close(overlap.area(),0,.001);}finally{a.delete();b.delete();overlap.delete();}
 }
});
