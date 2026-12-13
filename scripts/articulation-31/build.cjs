const p=require('./base.cjs'),{kit}=require('../articulation-detail/kit.cjs'),{verifyRoutes}=require('../articulation-campus/validation.cjs');
const {scanner}=require('./scan.cjs'),hits=require('./box.cjs'),{crop}=require('../articulation-3/detail.cjs'),{obj}=require('../articulation-source/build.cjs');
const {save,out,fs,path,r3}=p;
const mid=(a,b)=>a.map((x,i)=>(x+b[i])*.5);
function modify(e,fn){const q=e.mesh.positions.slice();for(let i=0;i<q.length;i+=3){let pt=fn(q[i],q[i+1],q[i+2]);for(let j=0;j<3;j++)q[i+j]=pt[j]}e.changed=true;e.mesh={...e.mesh,positions:q};delete e.native;}
function refine(ctx){
 const {zones,m}=ctx;let edits=[];
 const removed=[];
 ctx.items=ctx.items.filter(e=>{
  if(e.id.startsWith('S-04 / studio 4 /')){removed.push(e.id);return false}
  const zone=zones.find(v=>v.id===e.space),fitting=zone?.fittings.find(t=>e.id.startsWith(zone.id+' / '+t.title+' / '));
  const b=p.bounds(e.mesh),[x,y,z]=mid(b.lo,b.hi);
  const inDetail=zones.find(v=>p.inside(v.rect,[x,z]));
  if(!inDetail)return true;
  if(fitting){
    const b=fitting.bay,axis=p.axes(...b.point,b.angle);
    if(/review spine|collaboration display|presentation plane/.test(e.id)&&zone.id!=='S015'&&fitting.title!=='Materials library'&&fitting.title!=='Pin-up rail'){removed.push(e.id);return false}
    if(/Critique table|Project huddle|Forum table/.test(e.id)&&!/casework|service surface|storage|plinth|front|pull|lining/.test(e.id)){
     modify(e,(x,y,z)=>{let [u,v]=axis.local(x,z),pt=axis.world(u*.77,v*.89);return [pt[0],y,pt[1]]});edits.push(e.id);
    }
    if(/Sample handoff.*observation glass/.test(e.id)){removed.push(e.id);return false}
  }
  if(/\/( studio| perch| forum) \d+ \//.test(e.id)&&!['N-01','S-03'].includes(e.space)&&/acoustic spine|presentation plane|video rail|screen support|high back|display frame|monitor arm|screen \d/.test(e.id)){
   if(!/return|leaf|track/.test(e.id)&&b.hi[1]-b.lo[1]<6.2&&b.hi[1]>m.regions.find(r=>r.id===e.space)?.level+3.6){
    if(/acoustic spine/.test(e.id)){modify(e,(x,y,z)=>[x,b.lo[1]+(y-b.lo[1])*.6,z]);edits.push(e.id);}
    else {removed.push(e.id);return false}
   }
  }
  return true;
 });
 for(const v of zones)for(let u of v.fittings){
  const {bay:b}=u,kg=kit(ctx.items,v.id,b.point,b.angle,u.level+.035,u.title+' detail'),B=kg.box;
  if(u.title==='Sample handoff'){
   const t=-b.d/2+.12;
   B('sealed panel','glass',-1.38,t,0,b.w*.5,.09,7);
   B('transfer head','glass',2.4,t,4.36,3,.09,2.64);B('staff plinth','resin',2.4,t,0,3,.15,3);
   B('pass tray','steel',2.4,t,3,3,.78,.12,.03);
   for(let a of [.94,3.86])B('guide','brass',a,t,3,.08,.14,4);
   B('sliding sash','glass',2.4,t-.075,4.44,2.79,.05,1.29);
  }
  if(/Critique table|Project huddle|Forum table/.test(u.title)){
   B('inlaid power and data','brass',0,0,2.627,1.25,.32,.03,.03);
   for(let j=-1;j<=1;j++)B('folio','ice',j*.67,.66,2.634,.57,.45,.038,.02);
  }
  if(u.title==='Prototype inspection'){B('inspection jig','brass',-.7,-.9,2.93,1.24,.53,.14,.06)}
  if(/Critique table|Forum table|Project huddle|Demo desk|Code exchange/.test(u.title)){
    const t=b.d/2-.31;
    B('low team rail','ash',0,t,0,b.w*.64,.23,2.78);
    B('writable edge','ice',0,t-.126,.9,b.w*.61,.04,1.73);
    B('marker groove','brass',0,t-.21,.89,b.w*.6,.17,.048);
  }
 }
 return {removed,edits};
}
function services(ctx){
 const {m,items,f}=ctx,layouts=p.read(p.prior,m.name+'-layouts'),N=m.name==='Northern';
 const specs=N?{'N-01':[2,5],'N-02':[12,15],'N-03':[1],'N-04':[5],'N-05':[2],'N-06':[7,9],'N-07':[3],'N-08':[2],'N-09':[4],'N-10':[2],'N-11':[1]}:{'S-04':[1,6,10],'S-05':[6,8,12],'S-06':[6],'S-07':[2]};
 const modules=[],reserves=[];
 const keep=p.keepPaths(f,m.paths,1,56,5);
 for(let r of m.regions){
  const list=layouts.find(l=>l.id===r.id)?.bays||[];
  const scope=f.rings(r.footprint);
  for(const [index,num] of (specs[r.id]||[]).entries()){
   const b=list[num-1];if(!b)continue;
   const ax=p.axes(...b.point,b.angle),w=Math.min(8.4,b.w-.6),d=Math.min(8.4,b.d-.6),h=Math.min(7.9,r.clearHeight-.18);
   const rect=p.box([-w/2,-d/2,w/2,d/2]).map(pt=>ax.world(...pt)),area=f.rings([rect]);
   if(f.clip(keep,area).area()>.05||f.cut(area,scope).area()>.05)continue;
   if(index===2){reserves.push({space:r.id,level:r.level,rings:[rect],area:area.area()});continue}
   const other=items.filter(e=>!(e.space===r.id&&new RegExp(' / (studio|forum|perch) '+num+' /').test(e.id)));
   const near=other.filter(e=>{let {lo,hi}=p.bounds(e.mesh);return lo[0]<b.point[0]+7&&hi[0]>b.point[0]-7&&lo[2]<b.point[1]+7&&hi[2]>b.point[1]-7&&lo[1]<r.level+8&&hi[1]>r.level+.18});
   const ss=scanner(near,m);
   const conflict=hits(ss,...b.point,b.angle,r.level+.04,d,-w/2,w/2);
   ss.dispose();if(conflict.length)continue;
   items.splice(0,items.length,...other);
   const wc=index===0,id=r.id+(wc?' / washroom':' / building services'),{box:B,post:P}=kit(items,id,b.point,b.angle,r.level+.03,'support');
   modules.push({id,space:r.id,level:r.level,rings:[rect],door:ax.world(-.55,-d/2),area:r3(area.area()),use:wc?'WC + chase':'electrical / mechanical',angle:b.angle});
   for(let j of [-1,1]){
    B('partition','partition',j*(w/2-.13),0,0,.26,d,h);
    const edge=j*1.74-.55;
    B('jamb','ash',edge,-d/2+.13,0,.09,.3,7.12);
    B('return','partition',(j*(w/2-.26)+edge)/2,-d/2+.13,0,Math.abs(j*(w/2-.26)-edge),.26,h);
   }
   B('head','ash',-.55,-d/2+.13,7.08,3.5,.26,h-7.08);
   B('inward door leaf','ash',-2.27,-d/2+1.95,0,.12,3.37,7);
   B('wet wall','partition',0,d/2-.14,0,w-.52,.28,h);
   B('riser','steel',w/2-.9,d/2-.93,0,1.25,1.24,h);
   if(wc){
    B('cistern','ice',-1.15,d/2-.7,0,1.59,.69,2.9,.1);B('fixture','resin',-1.15,d/2-1.86,0,1.46,1.76,1.49,.61);
    B('basin','resin',w/2-1.1,-1.12,2.43,1.68,2.5,.45,.18);P('waste','steel',w/2-.95,-1.12,0,.13,2.45);
   }else for(let j=-1;j<=1;j++)B('panelboard','steel',j*1.74-.61,d/2-1.12,.24,1.59,1.48,6.2);
  }
 }
 return {modules,reserves};
}

// Separate option in the derivative. Never replace or re-author a source letter.
function lobby(ctx){
 const {m,f,items}=ctx;if(m.name!=='Southern')return;
 const axis=p.axes(1118,-2259.9,-1.84),polygon=[[-2,-4],[9,-4],[13,-10],[26,-10],[31,-5],[31,5],[24,10],[12,10],[8,4],[-2,4]].map(v=>axis.world(...v));
 const plan=f.clip(f.rings([polygon]),f.rings([m.polygon])),floor=1.185;
 const affected=ctx.ori.filter(r=>r.id.startsWith('vertical-void-lobby/')&&p.bounds(r.mesh).hi[2]>-2295&&p.bounds(r.mesh).lo[0]<1135);
 // Limited ground-storey reveal. Leave the tall shafts, original crowns and all upper levels unchanged.
 const ext=f.prism(f.rings([polygon]),floor-.01,9.15);
 const main=f.solid(items[0].mesh),sources=[];
 for(let e of affected)if(f.clip(f.solid(e.mesh),ext).volume()>.002)sources.push(e.id);
 const voids=f.clip(main,ext),q=voids.volume();if(!sources.length||q<1)throw Error('check lobby');
 items[0].mesh=f.mesh(f.cut(main,ext));items[0].changed=true;
 const kg=kit(items,'South arrival',axis.world(0,0),-1.84,floor,'vertical void'),B=kg.box,P=kg.post;
 items.push({space:'South arrival',id:'Vertical Void / arrival floor',material:'terrazzo',mesh:f.mesh(f.prism(plan,m.datum,floor-m.datum))});
 for(let end of [-1,1]){
  for(let i of [13,24]){P('bearing','steel',i,end*8.2,0,.4,9.12);B('collector','graphite',i,0,8.4,.55,17,.61)}
  B('gathering seat','teak',19,end*7.3,1.36,8.4,1.7,.23,.11);
  for(let i of [15.7,22.3])B('bench leg','steel',i,end*7.3,0,.25,1.4,1.36);
  B('entry jamb','brass',1,end*3.45,0,.22,.22,8.15);
 }
 B('reception desk','ash',22,1,0,2.1,6.4,2.8,.12);B('counter','resin',22,1,2.8,2.45,6.65,.23,.11);
 B('orientation rail','jade',19,8.7,3,10,.31,1);B('sign','light',19,8.52,3.6,9,.05,.1);
 B('arrival strip','brass',7,0,.008,16,.16,.016);
 B('head','ash',1,0,8.02,.25,7.12,.33);
 return {rings:f.contours(plan),area:plan.area(),point:axis.world(17,0),entry:axis.world(1,0),sources,removedFt3:q,level:floor,review:'Local lower reveal and transfer bearings need architectural and structural review. No upper floor or roof inserted.'};
}
function gates(ctx){
 const {m,f,items}=ctx,N=m.name==='Northern';
 const gates=N?[
 [1087.051,-1949.26,-.21,1.22,'side-17/base-wall-20','N-07',[1114,-1946]],
 [1089.094,-1806.603,-.211,1.22,'side-15/base-wall-6','N-09',[1115,-1811]],
 [1309.991,-1900.136,3.075,1.44,'infill','N-02',[1264,-1919]],
 [1295.754,-2040.877,2.065,1.44,'infill','N-03',[1277,-2014]]
 ]:[
 [1110.105,-2438.675,.278,1.22,'side-14/base-wall-8','S-04',[1142,-2444]],
 [1097.185,-2402.797,.41,1.22,'side-13/base-wall-28','S-04',[1115,-2410]],
 [1118,-2259.9,-1.84,1.19,'lobby','S-VV',[1113,-2277]],
 [1265.985,-2189.998,2.979,1.67,'infill','S-01',[1256,-2243]]
 ];
 return gates.map(([x,z,a,y,type,zone,from],i)=>{
   const id=m.name[0]+(i+1),kg=kit(items,id,[x,z],a,y,'threshold'),{ax,box:B}=kg;
   const moving=type.startsWith('side'),w=moving?3.15:4.08,records=[];
   if(moving){
    // Keep the entire short wall leaf and its source ID. Move into a sliding pocket, with no incision in the panel.
    const e=items.find(e=>e.id.endsWith('/'+type)&&e.id.includes('lower-0/'));
    const body=f.solid(e.mesh),source=ctx.ori.find(r=>r.id===e.id);
    const old=p.bounds(e.mesh),main=f.solid(items[0].mesh),v=f.clip(main,body).volume();
    // Check the complete source set before releasing a coincident fit-out backing.
    const passage=f.prism(f.rings([p.box([1,-1.54,6.35,1.54]).map(q=>ax.world(...q))]),y+.008,7.54);
    const backing=f.clip(passage,main);
    const conflicts=[];
    for(const src of ctx.ori.filter(o=>o.id!==source.id)){
     const b=p.bounds(src.mesh);
     if(b.lo[0]>x+10||b.hi[0]<x-10||b.lo[2]>z+10||b.hi[2]<z-10||b.lo[1]>9)continue;
     if(f.clip(f.solid(src.mesh),passage).volume()>.0002)conflicts.push(src.id);
    }
    console.log(id,'other underlying source conflicts',conflicts,'backing',backing.volume());
    if(id!=='N1'&&!conflicts.length){const fix=require('./release.cjs')(ctx,main,{id,target:[x,z],rad:a,y});items[0].mesh=fix.mesh;items[0].changed=true;records.push({junctionChangeFt3:fix.delta})}
    records.push({coincidentBacking:backing.volume(),otherSources:conflicts});
    let [u,t]=ax.local(...p.xy(mid(old.lo,old.hi)));
    const delta=ax.world(-u-.95,4.32-t).map((q,j)=>q-[x,z][j]);
    modify(e,(X,Y,Z)=>[X+delta[0],Y,Z+delta[1]]);
    records.push({panel:e.id,sources:source.sources,before:old,translationXZ:delta,coincidentVolume:v});
    B('pocket track','steel',-.95,2,9.13,.34,8.9,.32);
   }
   if(type==='infill'){
    const cut=f.prism(f.rings([p.box([-1.15,-2.24,8.5,2.24]).map(q=>ax.world(...q))]),y-.032,7.95);
    for(let e of items.filter(e=>/perimeter sill|clerestory and windows|window mullion/.test(e.id))){
      const b=p.bounds(e.mesh);if(b.lo[1]>y+8||b.hi[0]<x-8||b.lo[0]>x+8||b.hi[2]<z-8||b.lo[2]>z+8)continue;
      const s=f.solid(e.mesh),v=f.clip(s,cut).volume();if(v<.00001)continue;
      records.push({element:e.id,volume:v});e.changed=true;e.mesh=f.mesh(f.cut(s,cut));
    }
   }
   for(let k of [-1,1])B('jamb','steel',0,k*(w/2+.085),0,.29,.15,7.84);
   B('head','brass',0,0,7.62,.34,w+.31,.24);
   if(!moving)B('outward open leaf','teak',-w/2-.2,-w/2+.064,0,w,.11,7.5);
   const end=type==='open'?5.7:6.3;
   B('sill','terrazzo',(end-5)/2,0,-.176,end+5,w+.6,.181);
   const drop=y-m.datum-.04,run=14;
   B('sloped threshold','limestone',-5-run/2,0,-.32,run,w+.6,.325);
   modify(items.at(-1),(X,Y,Z)=>[X,Y+drop*(ax.local(X,Z)[0]+5)/run,Z]);
   B('forecourt','limestone',-21.5,0,-drop-.23,5,5.6,.235);
   for(let k=0;k<4;k++)B('tactile strip','brass',-3.6-k*.18,0,.006,.073,w,.016);
   const old=ctx.q.routes.records[i];
   return {id,zone,from,type,target:[x,z],outside:ax.world(-22,0),rad:a,y,w,records,original:{gap:old.gap,target:old.target,origin:old.origin},review:moving?'Whole return moved in option. Bearing and slide need approval.':type==='lobby'?'New ground-level reception reveal, subject to review.':type==='infill'?'Door in non-source sill and glazing. Review swing.':'Existing edge gap. Review swing.'};
 });
}
function deliver(name,items,c,extra){
 const d=p.writeGlb(name,items,{...p.meta,parent:c.m.parent},out),native=Object.fromEntries(items.filter(e=>!e.changed&&(e.native||c.profiles[e.id])).map(e=>[e.id,e.native||c.profiles[e.id]]));
 fs.writeFileSync(path.join(out,name+'-profiles.json.gz'),p.z.gzipSync(JSON.stringify(native)));
 save(name,{...p.meta,name,parent:c.m.parent,archive:c.m.archive,sourceGeometry:c.m.sourceGeometry,previous:c.m.sha256,datum:c.m.datum,regions:c.m.regions,...extra,...d});
 obj(name,items,out);
}
async function build(n){
 const ctx=await p.context(n),{m,f}=ctx;
 const changes=refine(ctx),support=services(ctx),arrival=lobby(ctx),doors=gates(ctx);
 const items=ctx.items.filter(e=>e.mesh.indices.length),paths=verifyRoutes(items,m.paths.map(t=>ctx.zones.find(v=>v.stair.name===t.name)?.stair||t),true);
 console.log(n,support.modules.map(m=>m.id),arrival?.sources,doors.map(r=>[r.id,r.records.length]),paths.filter(v=>!v.complete).map(r=>[r.name,r.failures[0]]));
 const data={...m,changes,support,arrival,doors,paths};for(let k of ['generator','checkpoint','previous'])delete data[k];
 deliver(n,items,ctx,data);save(n+'-audit',p.read(p.baseline,n+'-audit'));
 for(let v of ctx.zones){const a=crop(f,items,v);console.log(v.id,v.exceptions.length);deliver(v.id,a,ctx,{study:v})}
 ctx.dispose();
}
build(process.argv[2]).catch(e=>{console.error(e.stack?.slice(-1300));process.exitCode=1});
