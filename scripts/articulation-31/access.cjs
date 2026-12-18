const p=require('./base.cjs'),{scanner}=require('./scan.cjs'),hits=require('./box.cjs'),{dist}=require('../articulation-3/measure.cjs'),{r3}=p;
const length=pts=>r3(pts.slice(1).reduce((d,v,i)=>d+dist(v,pts[i]),0));
function check(s,P,Q,width=3) {
 const d=dist(P,Q),a=Math.atan2(Q[1]-P[1],Q[0]-P[0]),ax=p.axes(...P,a),n=Math.ceil(d/.38);
 let prev;
 for(let i=0;i<=n;i++){
  let t=d*i/n,u=ax.world(t,0),y=s.foot(...u,1.35)??s.foot(...u,.78);
  if(!y)return [t,'floor',u];
  if(prev&&Math.abs(y-prev)>.29)return [t,'step',prev,y];prev=y;
  for(let h of [-.48,-.23,.23,.48]){
   const pt=ax.world(t,h*width),f=s.foot(...pt,y);
   if(!f||Math.abs(y-f)>.29)return [t,'edge',pt,y,f];
  }
  const b=hits(s,...u,a,y,width,-.20,.20);
  if(b.length)return [t,'hit',b.slice(0,3),u,y];
 }
}
const name=process.argv[2],m=p.read(p.out,name),a=p.meshes(p.out,m.file),shared=p.meshes(p.campus,p.read(p.baseline,'Review').site.shared.file),s=scanner(a.concat(shared),m);
for(let r of m.doors){
 const ax=p.axes(...r.target,r.rad);
 console.log(r.id,'inside',check(s,ax.world(0,0),ax.world(9,0)),'outside',check(s,r.target,r.outside));
}

const allowed=m.regions.filter(r=>r.level<2).map(r=>({...r,d:p.boundary(r.footprint)}));
if(m.arrival)allowed.push({id:'S-VV',footprint:m.arrival.rings,d:p.boundary(m.arrival.rings)});
const cache=new Map(),id=q=>q.join(','),find=(x,z)=>{
 const k=x+','+z;if(cache.has(k))return cache.get(k);
 const ok=s.poly.inside(x,z),y=ok&&s.foot(x,z,1.32);
 let v;
 if(y&&!s.block(x,z,y,3,7.12,3,.12)&&[-1.39,1.39].every(i=>[-1.39,1.39].every(j=>Math.abs(s.foot(x+i,z+j,y)-y)<.29)))v={point:[x,z],y};
 cache.set(k,v);return v;
};
const trace=(node,parent)=>{let a=[];for(let v=node;v;v=parent.get(v))a.push(v.point);return a};
const simplify=arr=>{
 let pts=[arr[0]];
 for(let i=0;i<arr.length-1;){
   let j=Math.min(i+22,arr.length-1);
   while(j>i+1&&check(s,arr[i],arr[j]))j--;
   pts.push(arr[j]);i=j;
 }return pts;
};
const assess=pts=>pts.slice(1).map((v,i)=>check(s,pts[i],v)).filter(Boolean);
const graphs=[];
for(let r of m.doors){
 const ax=p.axes(...r.target,r.rad),seeds=[];
 for(let i=2;i<14;i+=.5)for(let j=-3;j<=3;j+=.5){
  let [x,z]=ax.world(i,j).map(Math.round),v=find(x,z);
  if(!v||seeds.includes(v))continue;
  seeds.push(v);
 }
 let slot;
 for(let d=10;d>=2&&!slot;d-=.5){
  const end=ax.world(d,0);
  if(check(s,r.target,end))continue;
  for(let v of seeds.sort((a,b)=>dist(a.point,end)-dist(b.point,end))){
   if(dist(v.point,end)>4)break;
   if(!check(s,end,v.point)){slot={end,v};break}
  }
 }
 if(!slot){console.log('no head',r.id);continue}
 const q=[slot.v],links=new Map([[slot.v,null]]);
 for(let v of q){
   let [x,z]=v.point;
   for(let [i,j] of [[0,1],[1,0],[0,-1],[-1,0]]){
    const u=find(x+i,z+j);
    if(!u||links.has(u)||Math.abs(v.y-u.y)>.29)continue;
    if(s.block(x+i*.5,z+j*.5,Math.max(u.y,v.y),3+Math.abs(i),7.12,3+Math.abs(j),.12))continue;
    q.push(u);links.set(u,v);
   }
 }
 const build=v=>simplify(trace(v,links).concat([slot.end,r.target]));
 let near=(pt,filter=()=>true)=>q.filter(filter).reduce((v,c)=>!v||dist(c.point,pt)<dist(v.point,pt)?c:v,null);
 const zone=allowed.find(a=>a.id===r.zone),within=v=>zone.d.inside(...v.point);
 let origin=near(r.from,within)||near(r.from);
 const path=build(origin),test=assess(path.concat([r.outside]));
 Object.assign(r,{origin:origin.point,insideProgram:within(origin),path,distance:length(path),discharge:r3(dist(r.target,r.outside)),tests:test,nodes:q.length,primary:!test.length&&within(origin)&&length(path)>8});
 console.log(r.id,JSON.stringify([r.origin,r.distance,r.insideProgram,r.nodes,r.tests.slice(0,2)]));
 graphs.push({r,build,near,links});
}
if(process.argv.includes('--quick'))process.exit(0);const samples=[];
for(const a of allowed){
 const layout=p.read(p.prior,name+'-layouts').find(t=>t.id===a.id);
 const pts=layout?.bays.length?layout.bays.map(v=>v.point):[m.doors.find(r=>r.zone===a.id)?.from||a.footprint[0][0]];
 for(const pt of pts){
  const candidates=graphs.map(g=>({g,v:g.near(pt,u=>a.d.inside(...u.point))})).filter(t=>t.v&&dist(pt,t.v.point)<10).sort((a,b)=>dist(a.v.point,pt)-dist(b.v.point,pt));
  const v=candidates[0]?.v,result={room:a.id,bay:pt,point:v?.point,options:[]};
  if(v)for(let g of graphs)if(g.links.has(v)){
    let path=g.build(v),fails=assess([...path,g.r.outside]);if(fails.length)continue;
    result.options.push({id:g.r.id,path,travel:length(path)});
  }
  result.options.sort((a,b)=>a.travel-b.travel);samples.push(result);
 }
}
for(let r of m.doors){
 if(!r.path)continue;
 let g=graphs.find(v=>v.r===r),v=find(...r.origin),a=graphs.find(vv=>vv!==g&&vv.links.has(v));
 if(a){
  let path=a.build(v),first=trace(v,g.links),second=trace(v,a.links),k=0;
  while(first[k]&&first[k]===second[k])k++;
  r.alternate={to:a.r.id,distance:length(path),path,common:length(first.slice(0,k)),checked:!assess([...path,a.r.outside]).length};
 }
}
const pairs=m.doors.flatMap((a,i)=>m.doors.slice(i+1).map(b=>({pair:a.id+' + '+b.id,d:r3(dist(a.target,b.target))}))).sort((a,b)=>b.d-a.d);
const stair=m.paths.filter(t=>t.kind==='stair').map(t=>({name:t.name,lower:p.xy(t.points[0]),upper:p.xy(t.points.at(-1)),run:t.length,links:graphs.map(g=>{let v=g.near(p.xy(t.points[0]));if(!v)return null;let gap=dist(v.point,p.xy(t.points[0]));return {id:g.r.id,gap:r3(gap),toExit:length(g.build(v)),bottomChecked:gap<4&&!check(s,p.xy(t.points[0]),v.point)}})}));
console.log('reached',samples.filter(t=>t.options.length).length,'two',samples.filter(t=>t.options.length>1).length,'of',samples.length);
p.save(name+'-access',{records:m.doors,samples,pairs,stair,width:3,head:7,stations:.38,support:'five lateral points, 0.29 ft maximum local difference, 0.12 ft toe allowance. Grade, swing and street tie remain open.'});
