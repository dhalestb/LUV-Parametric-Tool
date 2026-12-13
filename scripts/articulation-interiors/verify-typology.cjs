const assert=require('node:assert/strict');
const {read,out,previous,meshes,save,names}=require('./project.cjs');
const {frame,parent}=require('../articulation-refinement-solids.cjs');

async function verify(){
 const k=await require('manifold-3d/manifold.js').default();k.setup();
 for(const n of names){
  const m=read(out,n),old=read(previous,n),t=read(out,n+'-typology'),parts=meshes(out,m.file),bag=[];
  const survey=read(out,n+'-measure');
  const f=frame(k,{center:[1200,m.datum,n==='Northern'?-1920:-2350],angle:0},bag);
  const shell=f.solid(parts[0].mesh),source=parent(old).components;
  const exported=new Map(parts.filter(e=>e.space==='Original gallery envelope').map(e=>[e.id,f.solid(e.mesh)]));
  const bands=m.bands.map(b=>f.prism(f.rings(b.contours),m.datum+b.cap,90));
  const checks=[];
  for(const roof of t.gallery.scopes){
    const ids=source.filter(c=>c.id===roof.id);
    const solid=f.solid(ids[0].mesh);
    const missing=f.cut(solid,exported.get(roof.id)).volume(),total=solid.volume();
    checks.push({id:roof.id,totalFt3:total,missingFt3:missing,coveredFraction:1-missing/total});
    assert.ok(missing/total<.0004,roof.id+' roof missing material');
  }
  for(const id of [t.gallery.lowerRoof,...t.gallery.scopes.map(r=>r.id)]){
    const prefix=id.slice(0,id.lastIndexOf('/'))+'/';
    const walls=source.filter(c=>c.id.startsWith(prefix)&&/\/side-|perimeter closures|edge-column/.test(c.id));
    let missing=0,total=0;
    for(const c of walls){
      let expected=f.solid(c.mesh);
      for(const band of bands)expected=f.cut(expected,band);
      if(expected.isEmpty())continue;
      const actual=exported.get(c.id);
      assert.ok(actual,'Missing original component '+c.id);
      missing+=f.cut(expected,actual).volume(); total+=expected.volume();
    }
    checks.push({id:prefix+'solid letter walls',parts:walls.length,totalFt3:total,missingFt3:missing,retainedFraction:1-missing/total});
    assert.ok(missing/total<.0004,id+' letter wall loss '+missing+' of '+total+' ft³');
  }
  const glazing=parts.filter(e=>e.id.includes('recessed return glass'));
  assert.equal(glazing.length,t.gallery.returns.flatMap(r=>r.panes).length);
  assert.equal(m.changes.filter(e=>e.source.startsWith('linear-edge-gallery')&&/window mullion|clerestory/.test(e.id)).length,0);
  const glass=f.union(glazing.map(c=>f.solid(c.mesh)));
  const blocked=f.clip(glass,f.union([shell,...exported.values()])).volume();
  assert.ok(blocked<.02,'Source wall obstructs recessed glass');
  const deck=f.rings(t.gallery.deck),cover=f.join(t.gallery.scopes.map(r=>f.rings(r.roof)));
  const conflict=f.clip(deck,cover).area();
  assert.ok(conflict<.01);
  for(const g of m.gardens.filter(g=>g.source===t.gallery.lowerRoof))for(const bed of g.beds)
    assert.ok(f.cut(f.rings(bed.rings),deck).area()<.01,'Garden bed escapes measured deck');
  for(const a of t.terraces){
    assert.equal(new Set(a.tiers.map(t=>t.level)).size,4);
    assert.ok(a.tiers.every(t=>t.area>5));
    assert.ok(a.tiers.at(-1).walk.length>1);
    assert.ok(a.tiers.some(t=>t.beds.some(b=>b.area>50)));
    const highWalk=survey.routes.find(r=>r.name===a.field+' · upper garden promenade');
    const stair=survey.routes.find(r=>r.name.startsWith(a.field+' ·') && r.name.endsWith('exterior gallery stair'));
    assert.ok(highWalk?.complete && highWalk.length>10,'Unverified upper promenade in '+n+' '+a.field);
    assert.ok(stair?.complete,'Unverified exterior stair in '+n+' '+a.field);
  }
  const results={cluster:n,sourceGeometry:m.sourceGeometry,baselineArchive:t.gallery.sourceArchive,
    modelSHA:m.sha256,restored:checks,panes:glazing.length,glassInWallFt3:blocked,deckUnderRoofFt2:conflict,
    terraceElevations:t.terraces.map(a=>({field:a.field,ft:a.tiers.map(t=>t.level)}))};
  save(n+'-typology-checks',results);
  console.log(n,checks.map(r=>[r.id,r.missingFt3]),glazing.length,'glazed openings;',blocked,'ft3 in solid walls');
  bag.reverse().forEach(v=>v.delete());
 }
}
verify().catch(e=>{console.error(e);process.exitCode=1;});
