const assert=require('node:assert/strict');
const {surveyMesh,boundary,r3}=require('./project.cjs');
// Test the same spatial pairs twice. If a new furnishing occupies an eye location,
// that former view is a lost opportunity, not a new, shorter sample.
function sections(ctx,furnished,q){
  const {m,f,t}=ctx;
  const rooms=new Set(m.regions.map(r=>r.id));
  const shell=surveyMesh(furnished.filter(e=>!rooms.has(e.space)||/occupied floor finish|ceiling integrated|window mullion|perimeter sill|clerestory and windows|head beam|suspended room finish/.test(e.id)));
  const scene=surveyMesh(furnished);
  const sees=(s,a,b)=>{
    const delta=b.map((v,i)=>v-a[i]);
    return !s.view(a,delta,Math.hypot(...delta)-.05);
  };
  const stairs=q.access.stairs.map((s,j)=>{
    const route=q.routes.find(p=>p.name===s.route),inside=boundary(t.gallery.scopes[j].inside);
    assert(route.points.every(v=>inside.inside(v[0],v[2])),s.route+' leaves its enclosure');
    const [lower,upper]=[s.start[1]+1,s.end[1]-1];
    const from=route.points.filter(v=>v[1]<=lower),to=route.points.filter(v=>v[1]>=upper);
    const pairs=from.flatMap(a=>to.map(b=>[a,b]));
    return {origin:s.origin,route:s.route,enclosedSamples:route.points.length,interlevelPairs:pairs.length,
      shellSight:pairs.filter(p=>sees(shell,...p)).length,furnishedSight:pairs.filter(p=>sees(scene,...p)).length};
  });
  const samplings=m.regions.map(r=>{
    const field=boundary(r.footprint),pts=r.footprint.flat(),xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]);
    const pitch=r.scheduledFt2<160?1:5,cells=[];
    for(let x=Math.min(...xs)+pitch/2;x<Math.max(...xs);x+=pitch)for(let z=Math.min(...zs)+pitch/2;z<Math.max(...zs);z+=pitch){
      if(!field.inside(x,z))continue;
      const {foot,height}=shell.floor(x,z,r.level);if(foot==null||height<6.7)continue;
      const sample=scene.floor(x,z,r.level);
      cells.push({eye:[x,foot+5.2,z],free:sample.foot!=null&&sample.height>=6.7});
    }
    return {id:r.id,y:r.level,cells};
  });
  const views=[];
  for(const a of samplings)for(const b of samplings){
    if(b.y-a.y<7)continue;
    const row={from:a.id,to:b.id,pairs:0,shell:0,furnished:0};
    for(const p of a.cells)for(const q of b.cells){
      if(Math.hypot(p.eye[0]-q.eye[0],p.eye[2]-q.eye[2])>42)continue;
      row.pairs++;
      if(sees(shell,p.eye,q.eye))row.shell++;
      if(p.free&&q.free&&sees(scene,p.eye,q.eye))row.furnished++;
    }
    if(row.pairs)views.push(row);
  }
  shell.g.dispose();scene.g.dispose();
  const bed=furnished.find(v=>v.space==='G01'&&v.id.includes('protected planting substrate'));
  const soilVolumeFt3=r3(f.solid(bed.mesh).volume());
  return {stairs,views,soilVolumeFt3,bedLoadBasis:'Multiply soil volume by confirmed saturated unit weight, then add retaining edge, drainage, planting, occupancy and canopy reactions. No capacity assumed.'};
}
module.exports={sections};
