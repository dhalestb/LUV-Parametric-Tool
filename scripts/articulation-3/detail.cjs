const p=require('./base.cjs'),{kit,furniture}=require('../articulation-detail/kit.cjs');
const {verifyRoutes}=require('../articulation-campus/validation.cjs');
const {fs,path,out,z}=p;
const {obj}=require('../articulation-source/build.cjs');
const spec=[
 ['S015','S-05',4,'Clinical review', 'biotech'],['S015','S-05',9,'Sample handoff','biotech'],['S015','S-05',8,'Family consultation','finance'],['S015','S-06',2,'Prototype inspection','manufacturing'],
 ['N072','N-03',6,'Controlled consultation','finance'],['N072','N-03',4,'Critique table','shared'],['N072','N-05',1,'Materials library','design'],['N072','N-05',3,'Pin-up rail','design'],
 ['N008','N-01',10,'Code exchange','technology'],['N008','N-01',9,'Project huddle','shared'],['N008','N-02',1,'Demo desk','technology'],['N008','N-04',1,'Forum table','shared'],['N008','N-04',3,'Software bench','technology']
];
function stair(ctx,items,v){
 const {f}=ctx,edge=v.id==='N072',a=edge?[1260,-1955.35]:[1240.55,-1919.6],rad=edge?-Math.PI/2:Math.PI;
 const y=1.433,rise=9.25,h=rise/16,{ax,box:B,rod:R}=kit(items,v.id,a,rad,y,'open stair');
 const clear=f.prism(f.rings([[[14,-2.1],[18,-2.1],[18,2.1],[14,2.1]].map(pt=>ax.world(...pt))]),10,8);
 for(const e of items.filter(e=>e.id.includes(edge?'N072-studio overlook guard':'N018-recovery overlook guard'))){
   e.mesh=f.mesh(f.cut(f.solid(e.mesh),clear));e.changed=true;
 }
 for(let j=0;j<15;j++){
   const b=(j+1)*h;
   B('ash tread','ash',j+.5,0,b-.12,1,4,.12,.016);
   B('edge inlay','brass',j+.08,0,b-.009,.055,3.95,.01);
   B('closed riser','steel',j+.047,0,b-h,.094,3.96,h-.115);
   for(const k of [-1,1]) {
     const d=1.91*k;
     R('stringer','graphite',[j,d,b-h-.12],[j+1,d,b-.12],.13);
     if(j%2===0)R('post','steel',[j+.5,d,b-.18],[j+.5,d,b+3.16],.052);
   }
 }
 B('top sill','steel',15.26,0,rise-.15,.54,4,.15);
 B('shoe','graphite',.26,0,0,.52,4,.14);
 for(const k of [-1,1])for(const H of [1.08,2.07,3.17])R('handrail',H>3?'teak':'steel',[0,k*1.91,H+h/2],[15.2,k*1.91,H+rise-h/2],H>3?.082:.035);
 const points=[-3,-.1,...Array.from({length:15},(_,i)=>i+.5),15.35,18].map(j=>{const [x,z]=ax.world(j,0);return [x,y+5.2+Math.max(0,Math.min(16,Math.ceil(j)))*h,z]});
 v.stair={name:v.id+' / internal stair',kind:'stair',building:v.n,points};
}
function exportSet(name,items,ctx,data){
 const {profiles,m}=ctx;
 const glb=p.writeGlb(name,items,{...p.meta,parent:m.parent},out);
 const native=Object.fromEntries(items.filter(e=>e.native||(!e.changed&&profiles[e.id]&&!/^N-0[45] .*\/( light channel| diffuser)/.test(e.id))).map(e=>[e.id,e.native||profiles[e.id]]));
 fs.writeFileSync(path.join(out,name+'-profiles.json.gz'),z.gzipSync(JSON.stringify(native)));
 p.save(name,{...p.meta,name,parent:m.parent,archive:ctx.gallery.sourceArchive,sourceGeometry:m.sourceGeometry,previous:m.sha256,datum:m.datum,regions:m.regions,...data,...glb});
 obj(name,items,out);
 console.log(name,glb.triangles,items.length);
}
function crop(f,items,v){
 const clip=f.prism(f.rings([v.outline]),-1,65),[x,z,u,w]=v.rect,res=[];v.exceptions=[];
 for(const e of items){
   const {lo:a,hi:b}=p.bounds(e.mesh);
   if(a[0]>=u||b[0]<=x||a[2]>=w||b[2]<=z)continue;
   if(a[0]>=x&&b[0]<=u&&a[2]>=z&&b[2]<=w){res.push(e);continue}
   try{
     const body=f.clip(f.solid(e.mesh),clip);
     if(!body.isEmpty()&&body.volume()>.000001)res.push({...e,mesh:f.mesh(body),native:null,changed:true});
   }catch(err){v.exceptions.push(e.id);if(e.space===v.n)throw err}
 }
 return res;
}
function insert(items,ctx,v,row,bay,i){
 const [,space,num,title,sector]=row,r=ctx.m.regions.find(r=>r.id===space);
 const b={...bay,kind:sector==='shared'?'forum':sector==='finance'?'perch':'studio'};
 const height=r.level===10.653?9.22:r.clearHeight;
 const custom={...r,id:v.id,sector,clearHeight:height,cap:height};
 const local=[],{box:B,rod:R,ax}=kit(local,v.id,b.point,b.angle,r.level+.035,title);
 const enclosed=sector==='finance'||sector==='biotech';
 if(sector==='finance'){
   const w=b.w/2-.15,d=b.d/2-.15;
   B('back lining','acoustic',0,d,0,2*w,.22,7.32);
   for(const s of [-1,1]){
     B('side screen','glass',s*w,0,0,.115,d*2,7.3);
     for(const j of [-1,1])B('mullion','brass',s*w,j*d,0,.15,.2,7.36);
     B('side frosted band','ice',s*(w-.064),0,2.6,.02,d*2,2.2);
     B('upholstered seat','indigo',0,s*2,1.28,4.7,1.4,.36,.14);
     B('bench base','ash',0,s*2,0,4.5,1.2,1.28);
     B('bolster','fabric',0,s*2.67,1.46,4.7,.22,1.74,.09);
   }
   B('sliding screen','glass',-w+1.86,-d,0,3.68,.1,7.1);
   B('sliding track','steel',0,-d,7.1,2*w,.2,.21);
   B('pull','brass',-w+3.44,-d+.13,3,.06,.1,1.7);
   B('review top','teak',0,0,2.35,4.7,1.7,.16,.3);
   for(const s of [-1,1])B('trestle','graphite',s*1.65,0,0,.2,1.45,2.35);
   B('downlight','light',0,0,7.1,4,.3,.1);
   for(const s of [-1,1])R('suspension','steel',[s*1.63,0,7.2],[s*1.63,0,height-.04],.025);
 }else{
   furniture(local,custom,b,i);
   if(sector==='biotech'){
     B('observation glass','glass',0,-b.d/2+.12,0,b.w-.45,.095,7);
     B('observation rail','jade',0,-b.d/2+.12,3.12,b.w-.38,.18,.13);
     B('reader','screen',b.w/2-.14,-b.d/2+.4,3.51,.31,.5,.45);
     for(let j=-2;j<=2;j++)B('sealed specimen drawer','ice',j*1.09,b.d/2-.87,2.85,1,.84,1.06,.06);
   }
   if(sector==='design'||sector==='technology'||sector==='shared'){
     const t=b.d/2-.28;
     B('review spine','graphite',0,t,0,b.w-.46,.16,5.75);
     if(sector==='design')for(let j=-3;j<=3;j++){
       B('material panel',['ash','terrazzo','fabric','jade','coral','teak','brass'][j+3],j*1.08,t-.11,2.74,.98,.08,2.7);
     }else B('collaboration display','screen',0,t-.11,3.24,5,.1,2.26);
   }
 }
 const tag=v.id+' / '+title+' / ';
 for(const e of local){e.id=tag+e.id.split(' / ').slice(1).join(' / ');e.fitted=true;items.push(e)}
 v.fittings.push({space,num,title,sector,bay:b,enclosed,level:r.level,count:local.length});
}
async function build(n){
 const ctx=await p.context(n),{f,m,q,gallery,zones}=ctx,layouts=p.read(p.prior,n+'-layouts');
 const rows=spec.filter(r=>r[0].startsWith(n[0]));
 const shell=p.meshes(out,n+'-shell.glb');
 const retain=shell.filter(e=>{
   if(/^boundary-1-mezzanine \/ (work bay screen|borrowed light transom) 0-30$/.test(e.id))return false;
   const [,num]=e.id.match(/ \/ (?:studio|forum|perch) (\d+) \//)||[];
   if(!num)return true;
   return !rows.some(row=>row[1]===e.space&&row[2]===+num)&&!(e.space==='N-02'&&[4,6,8,10].includes(+num));
 });
 const items=retain.slice();
 for(const v of zones){
   v.fittings=[];
   if(n==='Northern')stair(ctx,items,v);
   else v.stair=q.routes.find(r=>r.name.endsWith('promenade · upper-0'));
   for(const [i,row] of rows.filter(r=>r[0]===v.id).entries()){
     const b=layouts.find(a=>a.id===row[1]).bays[row[2]-1];if(!p.inside(v.rect,b.point))throw Error(row+' '+b.point);
     insert(items,ctx,v,row,b,i);
   }
 }
 const checks=verifyRoutes(items,[...zones.map(v=>v.stair),...q.routes.filter(r=>/promenade ·|upper garden promenade|Interior|Arrival/.test(r.name))],true);
 console.log(checks.map(e=>[e.name.slice(-26),e.complete,e.blocked,e.failures[0]?.point]));
 const bands=m.bands.map(b=>{
    const {assess}=require('../articulation-height-review.cjs'),d=p.boundary(b.contours);
    const test=assess(require('../articulation-campus/model.cjs').join(items.filter(e=>e.space!==n||e.id!==items[0].id).map(e=>e.mesh)),d,b.cap,m.datum);
    console.log(n,b.role,test.highFaces,test.max);return {...b,highFaces:test.highFaces,nonShellMax:test.max,unchangedShell:m.sha256};
 });
 if(bands.some(b=>b.highFaces))throw Error('Review height');
 exportSet(n,items,ctx,{polygon:m.polygon,scale:m.scale,bands,cores:m.cores,landscape:m.landscape,access:m.access,lift:m.lift,deck:gallery.deck,paths:checks});
 for(const v of zones){
   const part=crop(f,items,v);
   console.log('clip omissions',v.exceptions.length);
   exportSet(v.id,part,ctx,{study:v});
 }
 ctx.dispose();
}
module.exports={crop};
if(require.main===module)build(process.argv[2]);
