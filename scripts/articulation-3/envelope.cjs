const p=require('./base.cjs'),{kit}=require('../articulation-detail/kit.cjs');
const {overlaps}=require('../articulation-campus/model.cjs'),{polygonBox}=require('../articulation-source/plan.cjs');
function envelope(ctx){
 const {m,items,ori,f,raw,gallery}=ctx, n=m.name,base=m.datum;
 const before=p.read(p.b2,n),report={source:gallery.sourceArchive,roofs:[],returns:[],removed:[],tiers:[],ceilings:[]};
 const earlier=p.meshes(p.b2,before.file);
 const out=[],north=n==='Northern',roof=ori.find(e=>e.id==='boundary-1-roof'),y=roof?p.bounds(roof.mesh).lo[1]:0;
 for(const r of ori.filter(e=>/enclosed roof$|gallery-roof$|boundary-1-roof$/.test(e.id))){
   const bound=p.bounds(r.mesh),probe=e=>e.find(o=>o.id===r.id);
   report.roofs.push({id:r.id,source:bound,versions:[earlier,items].map(arr=>probe(arr)?p.bounds(probe(arr).mesh):'embedded or cut in shell')});
 }
 for(const e of items){
   // The two garden ascents were overlaid as independent walking courses. T4 is the crown itself.
   if(/^path-[01]$/.test(e.space)&&/walking course/.test(e.id)){report.removed.push(e.id);continue}
   if(north&&/^N-0[45]$/.test(e.space)){
     if(/ceiling integrated/.test(e.id)){
       report.ceilings.push({id:e.id,b2:p.bounds(earlier.find(o=>o.id===e.id).mesh),b3:p.bounds(e.mesh),newSoffit:y});continue;
     }
     const b=p.bounds(e.mesh);
     if(b.hi[1]>y-.01){
       const h=b.hi[1]-b.lo[1],top=/head beam/.test(e.id)?y:/inset clerestory/.test(e.id)?y-.54:y-.24;
       if(/hanger/.test(e.id)){report.removed.push(e.id);continue}
       const low=/inset clerestory/.test(e.id)?b.lo[1]:top-h;
       const positions=e.mesh.positions.map((u,i)=>i%3===1?low+(u-b.lo[1])*(top-low)/h:u);
       out.push({...e,mesh:{...e.mesh,positions},changed:true}); continue;
     }
   }
   out.push(e);
 }
 if(roof){
   // Keep the original roof footprint and thickness, including any original holes.
   const panel=f.solid(roof.mesh),main=f.solid(items[0].mesh),missing=f.cut(panel,main);
   report.roofRepairFt3=missing.volume();
   if(!missing.isEmpty())out.push({id:'boundary-1-roof / replace missing portions',space:'Northern',material:'roof',role:'restored',mesh:f.mesh(missing)});
 }
 for(const t of m.landscape.terraces)report.tiers.push({id:t.id,levels:t.levels,walk:t.walk,units:t.terminalUnits});
 const parts=ori.filter(e=>e.id.startsWith('linear-edge-gallery/')).map(e=>({...e,b:p.bounds(e.mesh)}));
 const letters=new Map(raw.orientation.components.filter(e=>e.id.startsWith('linear-edge-gallery/')).map(l=>[l.id,p.bounds(l.mesh)]));
 const scene=p.surveyMesh(out), limits=m.bands.map(r=>[p.boundary(r.contours),r.cap+base]);
 // Rank 0 is a solid foot. Look only between its crest and a documented higher bearing.
 // On higher ranks examine the half return left open by the neighbouring lifts.
 for(const web of parts.filter(e=>e.id.includes('/daylight-return-'))){
   const [side,tail]=web.id.split('/daylight-return-'),[rank,j]=tail.split('-').map(Number);
   const prior=gallery.returns.find(e=>e.id===web.id);
   const a={id:web.id,sources:web.sources,existing:prior?.panes.length||0};report.returns.push(a);
   if(a.existing){a.status='recessed pane retained';continue}
   const body=f.solid(web.mesh),plan=f.project(body),ring=f.contours(plan)[0];
   if(!ring?.length){a.status='degenerate return';continue}
   const length=([u,v])=>Math.hypot(u[0]-v[0],u[1]-v[1]);
   const [u,v]=ring.map((p,i)=>[p,ring[(i+1)%ring.length]]).sort((a,b)=>length(b)-length(a))[0];
   const rad=Math.atan2(v[1]-u[1],v[0]-u[0]),ax=p.axes(...u,rad),uv=ring.map(e=>ax.local(...e)),X=uv.map(e=>e[0]),Z=uv.map(e=>e[1]),l=Math.min(...X),r=Math.max(...X),mid=(Math.min(...Z)+Math.max(...Z))/2;
   const crest=Math.max(...web.sources.map(s=>letters.get(s).hi[1])),top=web.b.hi[1],bottom=web.b.lo[1];
   let low=top,high=crest;
   if(!rank){
     high=parts.find(e=>e.id===side+'/plank-return-'+j)?.b.lo[1];
   }else if(crest<=top+.05){
     high=bottom;
     const lifts=raw.orientation.components.filter(e=>e.id.startsWith(side+'/lift-'+(rank-1)+'/')).filter(e=>{
       const vs=[];for(let i=0;i<e.mesh.positions.length;i+=3)vs.push(ax.local(e.mesh.positions[i],e.mesh.positions[i+2])[1]);
       return Math.max(...vs)>=Math.min(...Z)-.015&&Math.min(...vs)<=Math.max(...Z)+.015;
     });
     low=Math.max(...lifts.map(e=>letters.get(e.id).hi[1]));
   }
   if(!Number.isFinite(high-low)||high-low<.45||r-l<.37){a.status='no bounded aperture';continue}
   a.range=[low,high]; a.panes=[];
   const count=Math.ceil((r-l)/.22),step=(r-l)/count;
   const clear=i=>{
     const [x,z]=ax.world(l+(i+.5)*step,mid);
     if(limits.some(([b,h])=>b.inside(x,z)&&high>h))return false;
     for(const d of [-.05,0,.05]){
       const [x,z]=ax.world(l+(i+.5)*step,mid+d);
       if(scene.view([x,low+.055,z],[0,1,0],high-low-.11))return false;
     }return true;
   };
   let start=0;
   for(let i=0;i<=count;i++){
     if(i<count&&clear(i))continue;
     const w=(i-start)*step-.1,c=l+(start+i)*step/2;start=i+1;
     if(w<.32)continue;
     const plan=polygonBox(f,ax,c,mid,w,.075),query=f.prism(plan,low+.05,high-low-.1),bb=p.bounds(f.mesh(query));
     if(parts.some(e=>overlaps(bb,e.b)&&f.clip(query,e.body??=f.solid(e.mesh)).volume()>1e-6))continue;
     const x=ax.world(c,mid),pane=kit(out,'Original gallery envelope',x,rad,low,web.id);
     pane.box('recessed return glass','glass',0,0,.05,w,.064,high-low-.1);
     for(const sign of [-1,1])pane.box('return frame','steel',sign*(w/2-.023),0,.05,.045,.072,high-low-.1);
     a.panes.push({center:x,width:w});
   }
   a.status=a.panes.length?'infill':'obstructed or too narrow';
 }
 scene.g.dispose();
 const detail=report.returns;
 report.summary=['lower','upper'].map(level=>{
   const rows=detail.filter(t=>t.id.includes('/'+level));
   return {level,webs:rows.length,retained:rows.reduce((s,r)=>s+r.existing,0),new:rows.reduce((s,r)=>s+(r.panes?.length||0),0),noPair:rows.filter(r=>r.status==='no bounded aperture').length,blocked:rows.filter(r=>r.status.startsWith('obstructed')).length};
 });
 p.save(n+'-audit',report);console.log(n,report.summary,report.roofRepairFt3,report.removed.length);
 return out;
}
module.exports={envelope};
if(require.main===module)p.context(process.argv[2]).then(ctx=>{const a=envelope(ctx);p.writeGlb(ctx.m.name+'-shell',a,p.meta,p.out);ctx.dispose()});
