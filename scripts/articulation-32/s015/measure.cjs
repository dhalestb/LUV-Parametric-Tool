const p=require('../../articulation-31/base.cjs'),{scanner}=require('../../articulation-31/scan.cjs'),hits=require('../../articulation-31/box.cjs'),fs=require('fs'),T=require('three');
const dir='public/architectural-articulation/production-3.2/v1/b1',R=k=>p.read(p.out,k),m=R('Southern'),b=p.read(dir,'Access').Southern,items=p.meshes(p.out,'Southern.glb'),st=[...new Map(m.paths.filter(a=>a.kind==='stair').map(a=>[a.name,a])).values()];

const {r3}=p;
const sum=(a,fn)=>a.reduce((s,e)=>s+fn(e),0),dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),len=a=>sum(a.slice(1).map((b,i)=>dist(a[i],b)),x=>x);
const close=(a,pt)=>a.reduce((s,r)=>!s||dist(pt,r.p)<dist(pt,s.p)?r:s,null);
function grid(s,y,rect,ok,route=false){
 const box=new T.Box3();
 const open=(a,b)=>{
    const floor=Math.max(a[1],b[1])-5.2;
    box.min.set(Math.min(a[0],b[0])-.74,floor+.7,Math.min(a[2],b[2])-.74);
    box.max.set(Math.max(a[0],b[0])+.74,floor+6.6,Math.max(a[2],b[2])+.74);
    return !s.tree.shapecast({intersectsBounds:b=>b.intersectsBox(box),intersectsTriangle:t=>box.intersectsTriangle(t)});
 };
 const [x,z,u,w]=rect,sites=[],map=new Map(),pitch=route?1:2;
 for(let i=x;i<=u;i+=pitch)for(let j=z;j<=w;j+=pitch){
   if(!ok(i,j))continue;
   const f=s.floor(i,j,y);
   if(f.height>=7&&(route||f.height<65)){
     const r={p:[i,j],h:f.height,eye:[i,f.foot+5.2,j],next:[]};if(route&&!open(r.eye,r.eye))continue;sites.push(r);map.set(r.p.join(),r);
     for(const [a,b] of [[i-pitch,j],[i,j-pitch]]){
       const n=map.get([a,b].join());
       if(n&&(!route||open(n.eye,r.eye))&&Math.abs(n.eye[1]-r.eye[1])<.5&&[.8,3.25,6.6].every(h=>!s.view([i,f.foot+h,j],[a-i,0,b-j],pitch))){
         n.next.push(r);r.next.push(n);
       }
     }
   }
 }
 const groups=[];
 for(const r of sites)if(!r.group){
   const g=[r];r.group=g;for(const v of g)for(const a of v.next)if(!a.group){a.group=g;g.push(a)}
   groups.push(g);
 }
 return {sites,groups:groups.sort((a,b)=>b.length-a.length)};
}
function metrics(s,v,y,domains){
 const G=grid(s,y,v.rect,(x,z)=>domains.some(b=>b.inside(x,z))),{sites:S,groups}=G,big=groups[0]||[];
 const goal=close(S.filter(a=>a.group.length>10),v.target),sector=new Set(),sample=S.filter((u,i)=>i%Math.ceil(S.length/55)===0);
 let visible=0,tests=0,reach=0;
 for(const a of sample)for(const b of sample){
   const d=dist(a.eye,b.eye);if(d<6||a.eye[0]>b.eye[0])continue;tests++;
   const dir=a.eye.map((v,i)=>b.eye[i]-v);
   let t=0;
   for(let j=0;j<10;j++){
     const hit=s.view(a.eye.map((v,i)=>v+dir[i]*t/d),dir,d-t);
     if(!hit){visible++;reach+=d;break}
     if(s.items[s.lookup[hit.faceIndex]].material!=='glass')break;
     t+=hit.distance+.05;
   }
 }
 if(goal)for(const a of goal.group)if(dist(a.p,goal.p)>=8&&dist(a.p,goal.p)<=12)sector.add(Math.round(Math.atan2(a.p[1]-goal.p[1],a.p[0]-goal.p[0])*2/Math.PI+4)%4);
 return {evidence:{clear:big.map(a=>a.p),covered:big.filter(a=>a.h>=16).map(a=>a.p),focus:goal?.p},level:y,qualifying:S.length*4,continuous:big.length*4,volume:Math.round(sum(big,r=>r.h*4)),visible,tests,reach:r3(reach/(visible||1)),sightPct:r3(100*visible/(tests||1)),double:S.filter(a=>a.h>=16).length*4,networks:groups.length,links:sum(S,a=>a.next.length)/2,focus:goal?.p,reachable:4*(goal?.group.length||0),approachQuadrants:sector.size,centralized:'Pending floor review'};
}
function visible(s,a,b){
 const v=b.map((t,i)=>t-a[i]),d=Math.hypot(...v),dir=v.map(t=>t/d);
 let at=0;
 for(let j=0;j<24&&at<d;j++){
  const hit=s.view(a.map((t,i)=>t+dir[i]*at),dir,d-at);
  if(!hit)return true;
  if(s.items[s.lookup[hit.faceIndex]].material!=='glass')return false;
  at+=hit.distance+.012;
 }
 return at>=d
}

const {evaluate}=require('../../articulation-refinement-evaluation.cjs'),{join}=require('../../articulation-campus/model.cjs')
const out=dir.replace('/b1','/s015')+'/evidence/'
const adds=JSON.parse(fs.readFileSync('tmp/s015-review/inserts.json')).map(a=>({id:a.name,material:a.name.split(' / ').pop(),mesh:{positions:new Float32Array(a.v),indices:new Uint32Array(a.t)}}))
const fixed=adds.filter(a=>!a.id.startsWith('Person')),crop=p.meshes(p.out,'S015.glb'),v=p.zones.find(e=>e.id==='S015')
let record={}
for(let [label,kit] of [['baseline',[]],['review',fixed],['day',adds]]){
 const sc=p.surveyMesh(items.concat(kit)),s=R('S015').study
 const physical=v.levels.map(level=>metrics(sc,{...v,target:s.fittings.find(f=>f.level===level).bay.point},level,m.regions.filter(r=>r.level===level).map(r=>p.boundary(r.footprint))))
 const pairs=R('Paired-sightlines').S015.map(({eyes})=>{
    let seen=0,total=0
    for(let [j,a] of eyes.entries())for(let b of eyes.slice(j+1))if(Math.hypot(a[0]-b[0],a[2]-b[2])>=6){total++;if(visible(sc,a,b))seen++}
    return {total,seen,pct:100*seen/total}
 })
 let targets=[[1216.55,5.4,-2455.46],[1235.62,5.4,-2459.66],[1166.81,5.4,-2495.31],[1141.46,6.4,-2446.12],[1142.67,35.85,-2441.97]]
 let eyes=[[1119.72,6.385,-2435.93],[1237,6.385,-2472],[1140,6.385,-2443],[1174,35.853,-2495]]
 let vertical=0,total=0
 for(let a of R('Paired-sightlines').S015[0].eyes)for(let b of R('Paired-sightlines').S015[1].eyes){total++;if(visible(sc,a,b))vertical++}
 record[label]={physical,pairs,eyes,targets,views:eyes.map(a=>targets.map(b=>visible(sc,a,b))),vertical,total}
 sc.g.dispose()
}
fs.writeFileSync(out+'physical.json',JSON.stringify(record))
const mesh=join(crop.concat(fixed).map(a=>a.mesh)),q=evaluate({positions:Array.from(mesh.positions),indices:Array.from(mesh.indices)},'S015-furnished-review')
fs.writeFileSync(out+'evaluation.json',JSON.stringify(q))
console.log(q.published,q.refined)
