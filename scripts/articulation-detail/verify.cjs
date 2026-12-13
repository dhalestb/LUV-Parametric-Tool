const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {out,prior,read,save,meshes,hash,checkpoint,names,context,campus}=require('./project.cjs');
const {verifyRoutes}=require('../articulation-campus/validation.cjs');
const {profile}=require('../articulation-campus/layout.cjs');
async function verify(){
  const review=read(out,'Review'),checks=read(out,'Site-checks'),records=[];
  assert.equal(review.checkpoint,checkpoint);
  assert.equal(checks.bands.length,6);
  for(const band of checks.bands){assert.equal(band.totalExcessFt3,0);assert.equal(band.openSurfaceExcessFt2,0);}
  assert(checks.cinematic.length===2&&checks.cinematic.every(r=>!r.blocked));
  for(const name of names){
    const m=read(out,name),q=read(out,name+'-measure'),p=read(prior,name),ctx=await context(name);
    const archive='public/approved-miami-clusters/'+m.parent.slice(0,8)+'.json.gz';
    const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
    assert.equal(git('hash-object',archive),git('rev-parse',checkpoint+':'+archive));
    for(const key of ['parent','sourceGeometry','scale','polygon','datum','bands','cores','lift'])assert.deepEqual(m[key],p[key]);
    assert.deepEqual(m.bands.map(r=>r.cap),[60,40,20]);
    assert.equal(m.sha256,hash(path.join(out,m.file)));
    const a=meshes(out,m.file),glass=a.filter(e=>e.id.includes('recessed return glass'));
    assert.equal(glass.length,ctx.t.gallery.returns.flatMap(r=>r.panes).length);
    const keep=e=>e===ctx.parent[0]||e.space==='Original gallery envelope'||e.id.includes('recessed return glass');
    for(const el of ctx.parent.filter(keep)){
      const v=a.find(e=>e.id===el.id&&e.space===el.space);assert(v,el.id);
      assert.deepEqual(v.mesh.positions,el.mesh.positions);assert.deepEqual(v.mesh.indices,el.mesh.indices);
    }
    for(const scope of ctx.t.gallery.scopes)assert(a.find(e=>e.id===scope.id));
    assert.equal(q.access.stairs.length,2);
    for(const stair of q.access.stairs)assert(stair.origin&&stair.inside&&stair.complete&&stair.liftFt2>0&&stair.steps===53&&stair.landing);
    for(const [j,e] of p.extensions.entries())if(e.name.includes('exterior gallery stair'))assert(!a.some(v=>v.space==='path-'+j));
    assert(!a.some(v=>v.id.includes('continuous promenade')||v.id.includes('promenade guard')));
    const {f}=ctx;
    for(const b of m.landscape.beds.filter(b=>b.id==='G01'))for(const s of ctx.t.gallery.scopes)assert(f.clip(f.rings(b.rings),f.rings(s.inside)).area()<.003);
    for(const t of m.landscape.terraces)assert(t.addedShoulders>0&&t.unsupported<.01);
    const plans=read(out,name+'-layouts');
    assert.equal(plans.length,p.regions.length);
    for(const row of plans){
      assert.equal(row.centralized,'pending');assert.equal(row.layouts.length,3);
      assert.deepEqual(row.priorities,profile[({technology:'tech',biotech:'bio',manufacturing:'shop'})[row.sector]??row.sector]);
    }
    const paths=verifyRoutes(a,q.routes,true);
    for(const p of paths)assert(p.complete,p.name+' '+JSON.stringify(p.failures.slice(0,1)));
    const render=read(out,name+'-render'),rhino=read(out,name+'-rhino');
    assert.equal(rhino.objects,a.length);assert.equal(rhino.invalid,0);assert(rhino.maxError<.003);
    assert.equal(render.triangles,m.triangles);
    for(const [file,checksum] of [['.3dm',rhino.sha256],['-render.glb',render.glb],['.obj.gz',render.obj]])assert.equal(checksum,hash(path.join(out,name+file)));
    const record={name,sections:require('./sections.cjs').sections(ctx,a,q),archive,archiveHash:hash(archive),sourceGeometry:m.sourceGeometry,originalPlacement:true,unchangedShellAndEnvelope:ctx.parent.filter(keep).length,glass:glass.length,
      upperFt2:ctx.t.gallery.scopes.reduce((s,v)=>s+v.enclosedFt2,0),deckFt2:ctx.t.gallery.deckFt2,rooms:q.regions.length,walks:paths.length,checks:paths.reduce((s,v)=>s+v.checks,0),rhino,render};
    records.push(record);ctx.dispose();
    console.log(name,record.glass,record.upperFt2,record.deckFt2,record.walks,'walks');
  }
  const court=review.series.filter(r=>r.building==='Both'&&r.kind!=='cinematic');
  const walks=verifyRoutes(meshes(out,'Campus.glb'),court,true);
  assert(walks.length>0&&walks.every(p=>p.complete));
  save('Verification',{checkpoint,records,checks,court:walks.map(v=>({name:v.name,length:v.length,checks:v.checks})),cameraRoutes:review.series.length+review.landscapeRoutes.length,centralized:'pending'});
}
verify().catch(e=>{console.error(e);process.exitCode=1;});
