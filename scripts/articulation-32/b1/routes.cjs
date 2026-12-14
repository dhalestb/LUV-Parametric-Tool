// Re-test stored paths and search the stair landing components on the current meshes.
const p=require('../../articulation-31/base.cjs'),{scanner}=require('../../articulation-31/scan.cjs'),hits=require('../../articulation-31/box.cjs');
const dir='public/architectural-articulation/production-3.2/v1/b1',R=k=>p.read(p.out,k),route=p.read(dir,'Route'),land=p.meshes(dir,'Landscape.glb');
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),length=q=>q.slice(1).reduce((s,b,i)=>s+dist(q[i],b),0),plan=([x,y,z])=>[x,z];
const result={};
const site=p.read(dir,'Site');land.push({id:'Miami ground',mesh:{positions:new Float32Array(site.positions),indices:new Uint32Array(site.indices)}});
function scan(s,path,level=1.32,width=3,interval=.35){
 let run=0,previous,min=Infinity,first,breaks=[],last;
 for(let k=1;k<path.length;k++){
  const a=path[k-1],b=path[k],d=dist(a,b),angle=Math.atan2(b[1]-a[1],b[0]-a[0]),ax=p.axes(...a,angle),n=Math.max(1,Math.ceil(d/interval));
  for(let i=0;i<=n;i++){
   const t=i*d/n,point=ax.world(t,0),f=s.sc.floor(...point,level);
   if(f.foot==null&&level<2)Object.assign(f,s.sc.floor(...point,.75));
   const y=f.foot;
   let why;
   if(y==null)why='floor gap or rise';
   else{
    min=Math.min(min,f.height);
    if(previous!=null&&Math.abs(y-previous)>.29)why='step';
    for(let w of [-.48,-.23,.23,.48]){
     const h=s.foot(...ax.world(t,w*width),y);
     if(h==null||Math.abs(h-y)>.29)why='edge support';
    }
    const hit=hits(s,...point,angle,y,width,-.19,.19);
    if(hit.length)why=hit[0];
   }
   previous=y;
   if(why&&why!==last){let item={point,at:run+t,why};breaks.push(item);first??=item}
   last=why;
  }run+=d
 }
 return {length:run,first,breaks,minimumHead:min};
}
for(const name of ['Southern','Northern']){
 const m=R(name),s=scanner([...p.meshes(p.out,m.file),...land,...(name==='Southern'?p.meshes(p.out,'Northern.glb'):[])],m),old=R(name+'-access'),doors=R('Openings')[name],samples=[];
 for(const r of [...doors].sort((a,b)=>(b.id==='S3')-(a.id==='S3'))){
  if(r.id==='S3'){
   // Compare a streetward return before the planting, with the inherited line.
   const tries=[];
   for(let rise of [5,8,12,16,20,22])for(let z=-2252;z<=-2236;z+=2){
    const q=[r.target,r.target.map((v,i)=>v+(r.outside[i]-v)*rise/22),[1094,z],[1030,z]];
    const check=scan(s,q);tries.push({q,...check});
   }
   r.test=tries.sort((a,b)=>(b.first?.at??999)-(a.first?.at??999)||a.length-b.length)[0];
  }
  r.local=scan(s,r.path);r.landing=scan(s,[r.target,r.outside]);r.onward=scan(s,r.publicProposal);
  console.log(r.id,r.local.first?.why,r.onward.first?.why,r.onward.first?.at);
 }
 // Flood the supported floor at 1 ft spacing. Require a clear 3 x 7 ft box and test the last segment.
 const caches=new Map(),get=(x,z,l)=>{
  const k=[x,z,l].join('/');if(caches.has(k))return caches.get(k);
  const h=s.poly.inside(x,z)?s.foot(x,z,l):null;
  let v=null;
  if(h!=null&&Math.abs(h-l)<.37&&!s.block(x,z,h,3,7.12,3,.12)&&[-1.4,1.4].every(i=>[-1.4,1.4].every(j=>Math.abs(s.foot(x+i,z+j,h)-h)<.29)))v={pt:[x,z],h};
  caches.set(k,v);return v;
 };
 function graph(pt,l,radius=4){
  let seeds=[];
  for(let x=Math.round(pt[0])-radius;x<=pt[0]+radius;x++)for(let z=Math.round(pt[1])-radius;z<=pt[1]+radius;z++){
   let v=get(x,z,l); if(v&&dist(pt,v.pt)<=radius)seeds.push(v)
  }
  let first=seeds.sort((a,b)=>dist(a.pt,pt)-dist(b.pt,pt)).find(a=>!scan(s,[pt,a.pt],l).first);
  const q=first?[first]:[],links=new Map(q.map(a=>[a,null]));
  for(let v of q)for(let [i,j] of [[0,1],[0,-1],[1,0],[-1,0]]){
   let [x,z]=v.pt,w=get(x+i,z+j,l);
   if(w&&!links.has(w)&&Math.abs(w.h-v.h)<.29&&!s.block(x+i*.5,z+j*.5,Math.max(w.h,v.h),3+Math.abs(i),7.12,3+Math.abs(j),.12)){
    q.push(w);links.set(w,v)
   }
  }
  return (dest,limit=4,inside=()=>true)=>{
   const v=q.filter(a=>inside(a.pt)).sort((a,b)=>dist(a.pt,dest)-dist(b.pt,dest))[0];
   if(!v||dist(v.pt,dest)>limit)return;
   let path=[];for(let a=v;a;a=links.get(a))path.push(a.pt);
   path.push(pt);
   const simple=path.filter((a,i)=>!i||i===path.length-1||a[0]*2!==path[i-1][0]+path[i+1][0]||a[1]*2!==path[i-1][1]+path[i+1][1]);
   if(!scan(s,simple,l).first)return simple;
  }
 }
 const gs=doors.map(d=>graph(d.origin,1.32));
 for(const a of old.samples){
  let options=[],point=a.point,room=m.regions.find(t=>t.id===a.room),inside=p.boundary(room?.footprint||m.arrival.rings);
  for(let i=0;i<4;i++){
   const door=doors[i],orig=a.options.find(t=>t.id===door.id);
   if(door.local.first)continue;
   let path=orig?.path;
   if(!path){
    let h=gs[i](point||a.bay,point?1:9,b=>inside.inside(...b));
    if(!h)continue;
    if(point)h.unshift(point);
    path=h.concat(door.path.slice(1));
   }
   if(!scan(s,path).first){point=path[0];options.push({id:door.id,path,travel:length(path)})}
  }
  samples.push({room:a.room,bay:a.bay,point,options,priorGap:!a.options.length})
 }
 const stairs=[];
 for(const t of m.paths.filter(v=>v.kind==='stair')){
  if(stairs.some(q=>q.name===t.name))continue;
  const lower=plan(t.points[0]),upper=plan(t.points.at(-1)),level=t.points.at(-1)[1]>30?30.653:10.653;
  const links=[];
  for(let i=0;i<4;i++){
   const path=gs[i](lower,5);
   if(path&&!doors[i].local.first){
    const down=[lower,...path,...doors[i].path.slice(1)];
    if(!scan(s,down).first)links.push({id:doors[i].id,path:down,travel:length(down)})
   }
  }
  const graphTop=graph(upper,level,6);
  stairs.push({name:t.name,lower,upper,level,run:t.length,path:t.points.map(plan),complete:t.complete,links,graphTop,head:Math.min(...t.points.map(([x,y,z])=>s.sc.floor(x,z,y-5.2).height??Infinity))})
 }
 for(const r of m.regions.filter(q=>q.level>2)){
  const bounds=p.boundary(r.footprint),bays=p.read(p.prior,name+'-layouts').find(f=>f.id===r.id)?.bays.map(f=>f.point)||[];
  if(!bays.length)bays.push(r.footprint[0].reduce((a,b)=>a.map((v,i)=>v+b[i]/r.footprint[0].length),[0,0]));
  for(const bay of bays){
   let point,options=[],partials=[];
   stairs.forEach((t,i)=>{
    if(t.level!==r.level)return;
    const path=t.graphTop(point||bay,point?0:10,b=>bounds.inside(...b));if(!path)return;
    point=path[0];partials.push({stair:i,path,length:length(path)});
    if(t.complete)for(const b of t.links)options.push({id:b.id,stair:i,travel:length(path)+t.run+b.travel,path})
   });
   samples.push({room:r.id,bay,point,options,partials})
  }
 }
 for(let a of samples){
  a.options.sort((x,y)=>x.travel-y.travel);
  a.pairs=[];
  for(const x of a.options)for(const y of a.options){
   if(x.id>=y.id)continue;
   let D=id=>doors.find(t=>t.id===id),sep=dist(D(x.id).target,D(y.id).target);
   const common=x.path.filter(u=>y.path.some(v=>dist(u,v)<1.5));
   const shared=common.length?length(x.path.slice(0,x.path.lastIndexOf(common.at(-1))+1)):0;
   a.pairs.push({exits:[x.id,y.id],sep,shared,screen:sep>=149&&shared<=100&&Math.max(x.travel,y.travel)<=300&&(x.stair==null||x.stair!==y.stair)})
  }
 }
 const outdoor={};
 if(name==='Southern'){
  for(const [id,list] of [['walk',route],...route.ramps.map((x,i)=>['ramp'+i,x])]){
   let min=Infinity,at,obstacles=[],gaps=0,last,headMin=Infinity;
   for(let i=1;i<list.profile.length;i++){
    const [d,x,z,y]=list.profile[i],a=list.profile[i-1],ang=Math.atan2(z-a[2],x-a[1]);
    const xy=p.axes(x,z,ang);
    for(const off of [-1.95,0,1.95]){
     const b=xy.world(0,off),q=s.sc.floor(...b,y);
     if(q.foot==null){gaps++;continue}
     if(q.height>1)headMin=Math.min(headMin,q.height);
     if(q.height<min){min=q.height;at=[d,q.overhead]}
     if(q.height<7&&last!==q.overhead){obstacles.push([d,q.overhead]);last=q.overhead}
    }
   }
   outdoor[id]={min,headMin,at,obstacles,gaps};
  }
 }
 result[name]={samples,doors,stairs,pairs:old.pairs,outdoor};
 console.log(name,samples.length,samples.filter(a=>a.options.length).length,stairs.map(t=>t.links.length),JSON.stringify(outdoor).slice(0,400));
 s.dispose()
}
p.fs.writeFileSync(dir+'/Access.json',JSON.stringify(result));
