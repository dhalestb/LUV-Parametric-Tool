const fs=require('node:fs'),path=require('node:path');
const {read,out,previous,campus,meshes,save}=require('./project.cjs');
const {bounds,overlaps}=require('../articulation-campus/model.cjs');
const {shape,slice,limits,raster}=require('../articulation-campus/drawings.cjs');
const {boundary}=require('../articulation-height-review.cjs');
const {surveyMesh}=require('./survey.cjs');
const {perspective}=require('./views.cjs');
const round=n=>Math.round(n*10)/10;
const names=['Northern','Southern'];
const titles=['Saved source','Production 2B.1','Revised 2B.2'];
function svg(file, rings, body) {
  const [x,z,w,h]=limits(rings),pad=Math.max(w,h)*.035;
  fs.writeFileSync(path.join(out,file),'<svg xmlns="http://www.w3.org/2000/svg" width="950" viewBox="'+[x-pad,z-pad,w+pad*2,h+pad*2].join(' ')+'"><rect x="'+(x-pad)+'" y="'+(z-pad)+'" width="100%" height="100%" fill="#f5f2e8"/>'+body+'</svg>');
}
function local(items,box) {
  return items.flatMap(e=>{
    if(!overlaps(e.box??=bounds(e.mesh),box))return [];
    const {positions:p,indices:ix}=e.mesh;
    if(ix.length<1800)return [e];
    const indices=[];
    for(let i=0;i<ix.length;i+=3){
      const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3;
      if([0,1,2].some(k=>Math.min(p[a+k],p[b+k],p[c+k])>box.hi[k] || Math.max(p[a+k],p[b+k],p[c+k])<box.lo[k]))continue;
      indices.push(ix[i],ix[i+1],ix[i+2]);
    }
    return indices.length?[{...e,mesh:{positions:p,indices}}]:[];
  });
}
function review(name,kernel){
  const typ=read(out,name+'-typology'),survey=read(out,name+'-measure');
  const stages=[meshes(previous,name+'-original.glb'),meshes(previous,name+'.glb'),meshes(out,name+'.glb')];
  const drawings=[],forms=typ.gallery.scopes, deck=typ.gallery.deck;
  const fp=deck.concat(forms.flatMap(s=>s.roof));
  const garden=read(out,name).gardens.find(g=>g.source===typ.gallery.lowerRoof);
  const seats=stages[2].filter(e=>e.space===garden?.id && e.id.includes('timber seat')).map(e=>{
    const b=bounds(e.mesh);return [(b.lo[0]+b.hi[0])/2,(b.lo[2]+b.hi[2])/2];
  });
  const water=read(out,name).bands.find(b=>b.role==='water').contours.flat();
  const target=water.reduce((a,p)=>a.map((v,k)=>v+p[k]/water.length),[0,0]);
  const scene=surveyMesh(stages[2]);
  let outlook;
  for(const route of survey.routes.filter(r=>r.complete && r.name.startsWith('Upper landscaped'))) {
    for(const eye of route.points.filter((_,i)=>i%6===0)){
      const dx=target[0]-eye[0],dz=target[1]-eye[2],dist=Math.hypot(dx,dz);
      const direction=[dx/dist,-.04,dz/dist], hit=scene.view(eye,direction,dist);
      const clear=hit?.distance??dist;
      if(!outlook||clear>outlook.clear)outlook={eye,at:eye.map((v,i)=>v+direction[i]*18),clear};
    }
  }
  const egress=survey.routes.filter(r=>!r.complete);
  let html='<h2>'+name+' cluster</h2>';
  function figure(file,label){drawings.push({file,caption:label,building:name});return '<figure><a href="'+file+'"><img src="'+file+'" alt="'+label+'"></a><figcaption>'+label+'</figcaption></figure>';}
  function triplet(id,rings,lo,hi,title,plans){
    const [x,z,w,h]=limits(rings),mid=[x+w*.5,(lo+hi)/2,z+h*.5],box={lo:[x-2,lo-1,z-2],hi:[x+w+2,hi+1,z+h+2]};
    const memory=[],f=require('../articulation-refinement-solids.cjs').frame(kernel,{center:mid,angle:0},memory);
    const mask=plans?f.join(plans.map(r=>f.rings(r))):f.rings([[[x-2,z-2],[x+w+2,z-2],[x+w+2,z+h+2],[x-2,z+h+2]]]);
    const crop=f.prism(mask,lo,hi-lo);
    const inside=boundary(f.contours(mask));
    // Crop triangles and solids to the identical source footprint at each stage. Adjacent
    // buildings can otherwise hide the landscape even when the camera is tightly framed.
    const eye=[mid[0]+60,mid[1]+146,mid[2]+68];
    html+='<h4>'+title+'</h4><div class="three">';
    stages.forEach((items,i)=>{
      const file=name+'-'+id+'-'+i+'.png';
      const visible=[];
      for(const item of items){
        const b=item.box??=bounds(item.mesh);
        if(!overlaps(b,box))continue;
        if(item.material==='frond'){
          const p=item.mesh.positions;
          if(inside.inside(p[0],p[2]) && p[1]>=lo && p[1]<=hi)visible.push(item);
          continue;
        }
        const object=f.solid(item.mesh);
        const piece=f.clip(object,crop);
        if(!piece.isEmpty() && piece.volume()>.0001)visible.push({...item,mesh:f.mesh(piece)});
      }
      raster(path.relative(campus,path.join(out,file)),title,name,visible,eye,mid,false,780,box);
      html+=figure(file,titles[i]);
    });
    html+='</div>';
    memory.reverse().forEach(o=>o.delete());
  }
  function section(id,rings,levels,title) {
    const [x,z,w,h]=limits(rings),axis=w>=h?2:0;
    const ranges=levels.map(t=>boundary(t.rings));
    const low=axis===2?z:x, length=axis===2?h:w, across=axis===2?w:h;
    let best=low+length*.5, score=-1;
    for(let j=1;j<40;j++){
      const cut=low+length*j/40;
      const widths=ranges.map(d=>{let n=0;for(let k=0;k<=80;k++){
        const v=(axis===2?x:z)+across*k/80;if(axis===2?d.inside(v,cut):d.inside(cut,v))n++;
      }return n;});
      const q=widths.filter(v=>v).length*200+widths.reduce((s,n)=>s+Math.min(12,n),0);
      if(q>score){score=q;best=cut;}
    }
    const y0=Math.min(...levels.map(t=>t.level))-(id.includes('roof')?5:3),y1=Math.max(...levels.map(t=>t.level))+10;
    const box={lo:[x-.5,y0,z-.5],hi:[x+w+.5,y1,z+h+.5]};
    const start=axis===2?x:z;
    const geo=slice(local(stages[2],box),axis,best,p=>[axis===2?p[0]:p[2],-p[1]]);
    const file=name+'-'+id+'-section.svg';
    const paths=levels.map((t,i)=>'<path d="M'+start+' '+(-t.level)+'h'+across+'" stroke="#846b48" stroke-width=".13" stroke-dasharray="1 1" />').join('');
    svg(file,[[[start,-y1],[start+across,-y0]]],geo+paths);
    html+=figure(file,title+' · '+(axis===0?'X':'Z')+' '+round(best)+' ft · '+levels.map(s=>round(s.level)+' ft').join(' / '));
  }
  html+='<h3>Linear Edge Gallery</h3><p>Upper roof footprints and floor enclosures come from the archived letter courses. The exposed field uses the lower roof as its bearing surface. Core openings are excluded.</p>';
  const plan=name+'-gallery-roof-plan.svg';
  const routeLines=typ.gallery.walks.map(w=>'<path d="M'+w.points.map(p=>[p[0],p[2]].join(' ')).join('L')+'" stroke="#a96c2f" fill="none" stroke-width="1.4"/>').join('');
  const stairs=typ.gallery.exteriorStairs.map(w=>'<path d="M'+w.points.map(p=>[p[0],p[2]].join(' ')).join('L')+'" stroke="#5f657b" fill="none" stroke-width="1.4" stroke-dasharray="2 1"/>').join('');
  const access=typ.gallery.exteriorStairs.map(w=>w.points.map(p=>[p[0],p[2]]));
  const furniture=seats.map(p=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="1" fill="#863c24"/>').join('');
  const view=outlook?'<path d="M'+[outlook.eye[0],outlook.eye[2]].join(' ')+'L'+[outlook.at[0],outlook.at[2]].join(' ')+'" stroke="#136875" stroke-width="1.2"/>':'';
  svg(plan,[...fp,...access],shape(deck,'#dbd5bf')+forms.map(s=>shape(s.roof,'#748e9b','#354e59',.3)).join('')+forms.map(s=>shape(s.inside,'#97afb8')).join('')+(garden?.beds??[]).map(b=>shape(b.rings,'#517d58')).join('')+routeLines+stairs+furniture+view);
  html+=figure(plan,'Blue · enclosed rooms and original roof. Sand · exterior deck. Green · planting. Ochre · deck walks. Dashed · exterior stair approaches.');
  if(outlook){
    const file=name+'-waterfront-outlook.png';
    perspective(scene,outlook,file,740,true);
    html+=figure(file,'Exterior deck at eye level · '+round(outlook.clear)+' ft of clear sightline toward the water height region. Rust dots on the plan locate '+seats.length+' built seats beside the planting.');
  }
  scene.g.dispose();
  for(const [i,s] of forms.entries()){
    triplet('upper-gallery-'+i,s.roof,s.floorLevel-.6,s.roofLevel+7,'Upper gallery '+(i+1)+' · '+Math.round(s.enclosedFt2).toLocaleString()+' ft² enclosed floor');
    const [x,z,w,h]=limits(s.roof);
    const neighborhood=[[[x-8,z-8],[x+w+8,z-8],[x+w+8,z+h+8],[x-8,z+h+8]]];
    section('roof-'+i,neighborhood,[{level:s.floorLevel,rings:deck},{level:s.roofLevel,rings:s.roof}],'Source roof and adjacent upper deck');
  }
  html+='<h3>Original partial returns</h3><p>The diagrams locate the archived return webs and installed recessed panes. Each pane has two source letter IDs and a measured clear interval in the <a href="'+name+'-typology.json">opening schedule</a>.</p>';
  for(const [i,course] of [typ.gallery.lowerRoof,...forms.map(f=>f.id)].entries()){
    const prefix=course.slice(0,course.lastIndexOf('/'))+'/';
    const returns=typ.gallery.returns.filter(r=>r.id.startsWith(prefix));
    const panels=returns.flatMap(r=>r.panes);
    const plans=returns.flatMap(r=>r.returnPlan);
    if(!plans.length)continue;
    const file=name+'-returns-'+i+'.svg';
    svg(file,plans,returns.map(r=>shape(r.returnPlan,'#b49c7e','#876b46',.22)).join('')+panels.map(p=>shape(p.rings,'#007677','#007677',.25)).join(''));
    html+=figure(file,prefix.split('/')[2]+' · '+returns.length+' partial returns · '+panels.length+' panes in turquoise');
    const sample=returns.filter(r=>r.panes.length).sort((a,b)=>b.panes[0].apertureWidth-a.panes[0].apertureWidth)[0];
    if(sample){const [x,z,w,h]=limits(sample.returnPlan), p=sample.panes[0];
      triplet('facade-'+i,[[[x-6,z-6],[x+w+6,z+h+6]]],Math.min(sample.webBottom,p.bottom)-2,Math.max(sample.webTop,p.top)+2,
        'Return detail · '+sample.id.slice(prefix.length)+' · glazing interval '+round(p.bottom)+'–'+round(p.top)+' ft');
      const ring=sample.returnPlan[0], edges=ring.map((a,j)=>[a,ring[(j+1)%ring.length]]);
      const len=e=>Math.hypot(e[1][0]-e[0][0],e[1][1]-e[0][1]);
      const edge=edges.sort((a,b)=>len(b)-len(a))[0],dx=(edge[1][0]-edge[0][0])/len(edge),dz=(edge[1][1]-edge[0][1])/len(edge);
      const extent=points=>points.flat().map(q=>(q[0]-edge[0][0])*dx+(q[1]-edge[0][1])*dz);
      const rect=(xs,b,t)=>[[[Math.min(...xs),-b],[Math.max(...xs),-b],[Math.max(...xs),-t],[Math.min(...xs),-t]]];
      const web=rect(extent(sample.returnPlan),sample.webBottom,sample.webTop);
      const plates=sample.panes.map(p=>rect(extent(p.rings),p.bottom,p.top));
      const detail=name+'-return-elevation-'+i+'.svg';
      svg(detail,[...web,...plates.flat()],shape(web,'#9a886d','#4e483c',.04)+plates.map(q=>shape(q,'#65b7c3','#306a74',.03)).join(''));
      html+=figure(detail,'Return elevation · original solid in brown and inset glass in blue · '+sample.sources.map(v=>v.split('/').slice(-2).join('/')).join(' + '));
    }
  }
  for(const [i,f] of typ.terraces.entries()){
    const rings=f.tiers.flatMap(t=>t.rings),file=name+'-landscape-'+i+'.svg';
    html+='<h3>Stepped Amphitheater · '+f.field.split('/')[1]+'</h3>';
    const colors=['#e2d2ac','#cec29e','#c2af8a','#af986e'];
    const shapes=f.tiers.map((t,i)=>shape(t.rings,colors[i],'#7e7157',.15)+shape(t.paving,'#f9eed3')+t.beds.map(b=>shape(b.rings,'#59825c')).join('')+t.seats.map(r=>shape(r,'#855934')).join('')+shape(t.existingStairs,'#859ea6')).join('');
    svg(file,rings,shapes);
    html+=figure(file,'Four principal terraces · green garden beds, brown seats, cream paths and blue stair or landing zones');
    section('tiers-'+i,rings,f.tiers,'Principal finished elevations, ascending');
    triplet('garden-'+i,rings,0,18,'Cascading landscape · matched source footprint',
      [...f.tiers.map(t=>t.rings),...f.tiers.map(t=>t.existingStairs),f.centralPlatform]);
  }
  html+='<h3>Garden access and entrances</h3>';
  html+='<p>Each terraced bed has a lining, a drainage course and a recessed soil surface. The promenade topping bears on the existing stepped field. The exterior stair uses paired stringers, intermediate bearings and guards. Drain outlets, saturated soil loads and tree root volumes require detailed design.</p>';
  for (const stair of typ.gallery.exteriorStairs) {
    const result=survey.routes.find(r=>r.name===stair.name);
    html+='<p>'+stair.source.split('/')[1]+' garden · '+stair.risers+' rises with two intermediate landings · '+(result?.complete?'continuous surveyed route to the deck':'landing under review')+'. The short upper landing crosses the facade rebate at deck level. The stair bears on the existing landscape.</p>';
  }
  for(const r of survey.routes.filter(r=>r.entranceReview))html+='<p>'+r.description+' The revised path is '+round(r.length)+' ft long.</p>';
  html+='<p>The existing two-stop lifts provide an alternative to the stair flights inside the galleries. Accessible travel from each outdoor garden requires a separate check of door clearances, turning space and landing slopes.</p>';
  if(egress.length)html+='<ul>'+egress.map(r=>'<li>'+r.name+' · '+r.blocked+' obstructed or unsupported samples. See <a href="'+name+'-measure.json">recorded positions</a> before authorizing a new opening.</li>').join('')+'</ul>';
  html+='<p><a href="'+name+'-typology-checks.json">Roof, wall and glazing checks</a> · <a href="'+name+'-measure.json">Interior and exterior survey</a> · <a href="'+name+'.glb">Building GLB</a> · <a href="'+name+'.obj.gz">Building OBJ</a></p>';
  save(name+'-typology-drawings',drawings);
  return html;
}
async function assemble(){
const kernel=await require('manifold-3d/manifold.js').default();kernel.setup();
const sections=names.map(n=>review(n,kernel));
fs.writeFileSync(path.join(out,'Typology-review.html'),'<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>Miami · Galleries and amphitheaters</title><style>body{font:16px/1.5 system-ui;color:#253733;background:#f8f7f0;margin:3rem auto;padding:0 4vw;max-width:1240px}h1{font:3rem Georgia}h2{border-bottom:2px solid #a88a55;margin-top:3em}h3{margin-top:2.4em}figure{margin:1em 0}img{display:block;background:#ecebe3;width:100%;max-height:500px;object-fit:contain}figcaption{font-size:.9rem;padding:.4rem 0}a{color:#0e6057}.three{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}@media(max-width:650px){.three{grid-template-columns:1fr}}</style><main><h1>Galleries and amphitheaters</h1><p>Miami Innovation Exchange · Production 2B.2 architectural review</p>'+sections.join('')+'<p><a href="Report.html">Interior perspectives and descriptor measurements</a></p></main></html>');
}
assemble().catch(e=>{console.error(e);process.exitCode=1;});
