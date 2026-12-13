const fs = require('node:fs'), path = require('node:path');
const p = require('../articulation-interiors/project.cjs');
const {bounds, writeGlb, r3} = require('../articulation-campus/model.cjs');
const {surveyMesh} = require('../articulation-interiors/survey.cjs');
const {boundary} = require('../articulation-height-review.cjs');
const {frame} = require('../articulation-refinement-solids.cjs');
const {stroke,axes} = require('../articulation-campus/layout.cjs');
const out=path.resolve(p.out,'../../production-2b3/v1');
const checkpoint='9320f9d5cb6f256254918ad955252886410ef74d';
const save=(file,data)=>fs.writeFileSync(path.join(out,file+'.json'),JSON.stringify(data));
const meta={checkpoint,generator:'The Interface / Production 2B.3',units:'world feet / GLB metres'};
Object.assign(p.palette,{
  jade:['#448b80','Celadon enamel'], indigo:['#394b68','Indigo wool'],
  coral:['#ba6142','Kiln enamel'], brass:['#ba9356','Satin brass'],
  ice:['#a7c9cd','Ice blue laminate'], screen:['#183945','Anti-glare display'],
  teak:['#a97348','Oiled teak'], sand:['#eee0bd','Tension fabric'],
  leaf:['#5b9352','Coastal green'], limestone:['#dbc8a5','Coral limestone']
});
const xy=v=>[v[0],v[2]];
const run=(f,points,width)=>stroke(f,[points.map(xy)],width);
function keepPaths(f,paths,y,h,width=4.5) {
  const lines=[];
  for (const {points} of paths) for(let j=1;j<points.length;j++){
    const a=points[j-1],b=points[j];
    if(Math.max(a[1],b[1])+2<y || Math.min(a[1],b[1])-5.8>y+h)continue;
    lines.push([xy(a),xy(b)]);
  }
  return stroke(f,lines,width);
}
async function context(name){
  const k=await require('manifold-3d/manifold.js').default();k.setup();
  const m=p.read(p.out,name), q=p.read(p.out,name+'-measure'), t=p.read(p.out,name+'-typology');
  if(p.hash(path.join(p.out,m.file))!==m.sha256)throw Error('Changed input '+name);
  const bag=[],f=frame(k,{center:[1200,m.datum,name==='Northern'?-1920:-2350],angle:0},bag);
  const parent=p.meshes(p.out,m.file);
  const paths=q.routes.filter(a=>!a.name.includes('exterior gallery stair'));
  const reservations=paths.concat(p.read(p.out,'Review').series.filter(a=>a.building==='Both'&&a.kind!=='cinematic'));
  return {name,m,q,t,f,parent,paths,reservations,dispose:()=>bag.reverse().forEach(v=>v.delete())};
}
module.exports={...p,prior:p.out,out,checkpoint,save,meta,bounds,writeGlb,r3,surveyMesh,boundary,axes,run,keepPaths,context,xy};
