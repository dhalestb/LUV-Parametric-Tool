const p=require('./base.cjs'),{read,out,save,xy,r3}=p;
const {verifyRoutes}=require('../articulation-campus/validation.cjs'),T=require('three');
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
 return {level:y,qualifying:S.length*4,continuous:big.length*4,volume:Math.round(sum(big,r=>r.h*4)),visible,tests,reach:r3(reach/(visible||1)),sightPct:r3(100*visible/(tests||1)),double:S.filter(a=>a.h>=16).length*4,networks:groups.length,links:sum(S,a=>a.next.length)/2,focus:goal?.p,reachable:4*(goal?.group.length||0),approachQuadrants:sector.size,centralized:'Pending floor review'};
}
function access(m,items,scene){
 const N=m.name==='Northern',ends=N?[[1083,-1982],[1091,-1794],[1310,-1902],[1269,-2078]]:[[1106,-2421],[1071,-2340],[1333,-2316],[1265,-2177]];
 const origins=N?[[1118,-1957],[1112,-1836],[1244,-1920],[1260,-1952]]:[[1141,-2446],[1117,-2409],[1301,-2292],[1271,-2248]];
 const outside=N?[[1042,-1982],[1052,-1794],[1360,-1902],[1266,-2112]]:[[1059,-2421],[1043,-2340],[1360,-2316],[1266,-2148]];
 const polygon=p.boundary([m.polygon]),G=grid(scene,1.35,N?[1080,-2080,1312,-1768]:[1070,-2518,1334,-2174],(x,z)=>polygon.inside(x,z),true);
 const records=[],tours=[];
 for(const [i,target] of ends.entries()){
   const r=close(G.sites,origins[i]),q=[r],parent=new Map([[r,null]]);
   for(const a of q)for(const b of a.next)if(!parent.has(b)){q.push(b);parent.set(b,a)}
   const exits=ends.map((goal,j)=>{
     let nearest=close(q,goal),pts=[];
     for(let a=nearest;a;a=parent.get(a))pts.push(a.eye);
     pts.reverse();
     const last=pts.at(-1),gap=dist(xy(last),goal);
     return {j,pts,gap,full:pts.concat([[goal[0],last[1],goal[1]]]),distance:len(pts)+gap};
   });
   if(i===3){
      const arrival=m.paths.find(r=>r.name.includes('Arrival'));
      const pts=arrival.points.slice().reverse();
      exits[i]={j:i,pts,full:pts,gap:0,distance:len(pts)};
      ends[i]=xy(pts.at(-1));
      for(const e of exits)if(e.j!==i){
        const gap=dist(pts[0],e.full[0]);e.full.unshift(pts[0]);e.distance+=gap;e.gap+=gap;
      }
   }
   const route=exits[i],alt=exits.filter(v=>v!==route).sort((a,b)=>a.distance-b.distance)[0];
   let same=0;while(route.pts[same]&&route.pts[same]===alt.pts[same])same++;
   const id=m.name[0]+(i+1);
   for(const [j,t] of [route,alt].entries())tours.push({name:id+(j?' alternate':' discharge'),points:t.full});
   const stair=i!==3&&m.paths.find(b=>b.kind==='stair'&&dist(xy(b.points[0]),r.p)<6);
   records.push({id,target:ends[i],origin:xy(route.full[0]),outside:outside[i],path:route.full.map(xy),gap:r3(route.gap),distance:r3(route.distance),discharge:r3(dist(ends[i],outside[i])),alternate:{to:alt.j+1,distance:r3(alt.distance),gap:r3(alt.gap),path:alt.full.map(xy)},common:r3(len(route.pts.slice(0,same))),stair:stair&&{name:stair.name,path:stair.points.map(xy),length:r3(stair.length),toExit:r3(stair.length+dist(r.eye,stair.points[0])+route.distance)}});
 }
 const checks=verifyRoutes(items,tours,true);
 const pairs=ends.flatMap((a,i)=>ends.slice(i+1).map((b,j)=>({pair:[i+1,i+j+2],d:r3(dist(a,b))}))).sort((a,b)=>b.d-a.d);
 return {records:records.map((r,i)=>({...r,primary:checks[i*2].complete,second:checks[i*2+1].complete})),checks,pairs};
}
async function run(n){
 const m=read(out,n),a=p.meshes(out,n+'.glb'),s=p.surveyMesh(a),zones=p.zones.filter(v=>v.n===n);
 const routes=access(m,a,s),comparisons={},levels=[],areas=[];
 const survey=read(out,'Site-checks'),checks=survey.bands.filter(b=>b.name===n);
 const rooms=m.regions.map(r=>({...r,domain:p.boundary(r.footprint)}));
 for(const [stage,scene] of [['saved',p.surveyMesh(p.meshes(p.previous,n+'-original.glb'))],['prior',p.surveyMesh(p.meshes(p.prior,n+'.glb'))],['developed',p.surveyMesh(a.filter(e=>!(/ \/ (studio|perch|forum) \d+ \//.test(e.id)||p.zones.some(z=>e.space===z.id)&&!e.id.includes('open stair'))||/spine|screen|lining|return|door|pocket|jamb|mullion|rail|glass/.test(e.id)))],['furnished',s]]){
   for(const v of zones){
     const t=read(out,v.id).study;
     (comparisons[v.id]??={})[stage]=v.levels.map(y=>{
       const focus=t.fittings.find(r=>r.level===y&&/Critique|huddle|Forum|Clinical/.test(r.title))||t.fittings.find(r=>r.level===y);
       return metrics(scene,{...v,target:focus.bay.point},y,rooms.filter(r=>r.level===y).map(r=>r.domain));
     });
   }
   if(scene!==s)scene.g.dispose()
 }
 for(const y of [...new Set(rooms.map(r=>r.level))]){
   const rs=rooms.filter(r=>r.level===y),pitch=y===16.653?.5:2,plan=new Set(),counts={level:y,supported:0,coveredClear:0,covered16:0,open:0};
   for(const r of rs){
     const pts=r.footprint.flat(),x=pts.map(v=>v[0]),z=pts.map(v=>v[1]),u=Math.max(...x),w=Math.max(...z);
     for(let i=Math.floor(Math.min(...x)/pitch)*pitch;i<u;i+=pitch)for(let j=Math.floor(Math.min(...z)/pitch)*pitch;j<w;j+=pitch){
       const key=i+','+j;
       if(!r.domain.inside(i,j)||plan.has(key))continue;
       plan.add(key);const f=s.floor(i,j,y),k=pitch*pitch;
       if(f.foot===undefined)continue;counts.supported+=k;
       if(f.height===Infinity)counts.open+=k;else if(f.height>=7){counts.coveredClear+=k;if(f.height>=16)counts.covered16+=k}
     }
   }levels.push(counts);
 }
 for(const level of [...new Set(rooms.map(r=>Math.round(r.level)))]){
   const gross=sum(rooms.filter(r=>Math.round(r.level)===level),r=>r.scheduledFt2);
   const cores=[...m.cores,...(m.lift?[m.lift]:[])].filter(r=>r.levels.some(y=>Math.round(y)===level));
   const core=sum(cores,c=>c.area),service=sum(cores,c=>c.service||0);
   areas.push({level,gross,core,service,reserve:Math.max(0,.2*gross-core),upper:.3*gross});
 }
 const regions=zones.flatMap(v=>read(out,v.id+'-cuts').cameras.map((c,i)=>({id:v.id,title:i?'Approach':v.name,camera:c})));
 save(n+'-measure',{name:n,levels,checks,regions,gardens:[],probes:[],routes,areas,comparisons,profile:require('../articulation-campus/layout.cjs').profile});
 console.log(n,checks.length,routes.records.map(r=>[r.id,r.distance,r.gap,r.primary,r.stair?.toExit]),areas.map(r=>[r.level,r.core,r.service]));
 s.g.dispose();
}
module.exports={grid,dist,close};if(require.main===module)run(process.argv[2]);
