const fs=require('node:fs'),path=require('node:path');
const {base,frame,readStudy,json,unzip}=require('./articulation-refinement-solids.cjs');
async function studioSection(root){
 const k=await require('manifold-3d/manifold.js').default();k.setup();
 const e=json(path.join(root,'index.json')).entries.find(e=>e.study.kind==='studio'),s=e.study,d=readStudy(s),r=unzip(path.join(root,e.file)),g=r.forms.find(g=>g.id===e.recommended);
 const bag=[],f=frame(k,s,bag),lookup=key=>key==='retained'?d.retained:/^b\d+$/.test(key)?d.parts[+key.slice(1)]:r.pool[key];
 // Rotate the saved section normal onto Z, then intersect the actual solid
 // with v=0. The horizontal coordinate is distance along the section.
 const section=m=>f.own(f.own(f.solid(m).rotate([0,s.angle*180/Math.PI,0])).slice(0)).toPolygons();
 const groups=[
  {title:'Original source',metrics:r.source,parts:[[d.original,'#a4afaa']]},
  {title:'Production 2A',metrics:r.developed,parts:[[d.retained,'#a4afaa'],...d.parts.map(p=>[p,'#e8dab9'])]},
  {title:'Opposing studio loggias',metrics:g.state,parts:[[lookup(g.retained),'#a4afaa'],...g.parts.map(p=>[lookup(p.mesh),p.role==='floor'?'#efc671':'#e8dab9'])]}
 ];
 try{
  const sets=groups.map(group=>group.parts.map(([m,color])=>({rings:section(m),color})));
  const points=sets.flat(2).flatMap(e=>e.rings.flat()),xmin=Math.min(...points.map(p=>p[0])),xmax=Math.max(...points.map(p=>p[0]));
  const zmin=s.datum-s.center[1]-.25,zmax=Math.max(...points.map(p=>p[1])),scale=Math.min(340/(xmax-xmin),188/(zmax-zmin));
  const y=z=>267-(z-zmin)*scale,panels=sets.map((parts,i)=>{
   const x=v=>37+405*i+(v-xmin)*scale;
   const paths=parts.map(({rings,color})=>'<path fill="'+color+'" fill-rule="evenodd" d="'+rings.map(r=>r.map(([a,b],j)=>(j?'L':'M')+x(a).toFixed(2)+' '+y(b).toFixed(2)).join('')+'Z').join('')+'"/>').join('');
   const state=groups[i].metrics;return '<g><text x="'+x(xmin)+'" y="73" font-size="19">'+groups[i].title+'</text><path stroke="#67787a" stroke-width=".7" d="M'+x(xmin)+' '+y(s.datum-s.center[1])+'H'+x(xmax)+'"/>'+paths+'<text x="'+x(xmin)+'" y="295" font-size="16">'+state.measures.doubleArea+' ft² covered double-height floor</text></g>';
  }).join('');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1235" height="355" viewBox="0 0 1235 355" role="img"><title>N072 waterfront studio · comparison at the saved section plane</title><rect width="1235" height="355" fill="#112328"/><g font-family="Arial,sans-serif" fill="#f2f0e8"><text x="37" y="35" font-size="24">N072 waterfront studio · same section through three states</text>'+panels+'<text x="37" y="333" font-size="14" fill="#b5c8c8">Grey · inherited solids     Sand · developed solids     Gold · revised program floors. Areas describe the entire fixed study boundary.</text></g></svg>';
  fs.writeFileSync(path.join(root,'N072-section.svg'),svg);
 }finally{bag.reverse().forEach(p=>p.delete());}
}
module.exports={studioSection};if(require.main===module)studioSection(path.join(base,'production-2a1/v1')).catch(e=>{console.error(e);process.exitCode=1;});
