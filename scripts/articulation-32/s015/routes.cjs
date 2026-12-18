const p=require('../../articulation-31/base.cjs'),{scanner}=require('../../articulation-31/scan.cjs'),hits=require('../../articulation-31/box.cjs'),fs=require('fs'),T=require('three');
const dir='public/architectural-articulation/production-3.2/v1/b1',R=k=>p.read(p.out,k),m=R('Southern'),b=p.read(dir,'Access').Southern,items=p.meshes(p.out,'Southern.glb'),st=[...new Map(m.paths.filter(a=>a.kind==='stair').map(a=>[a.name,a])).values()];

const tmp='tmp/s015-review/',out=dir.replace('/b1','/s015')+'/evidence/',paper=JSON.parse(fs.readFileSync(tmp+'S015-Route-Coordinates.json')),flip=([x,z])=>[x,-4940-z],revised=process.argv.includes('--day');
fs.mkdirSync(out,{recursive:true})
const site=p.read(dir,'Site'),list=items.concat(p.meshes(dir,'Landscape.glb'),{id:'Miami ground',mesh:{positions:new Float32Array(site.positions),indices:new Uint32Array(site.indices)}})
if(revised)for(let a of JSON.parse(fs.readFileSync(tmp+'inserts.json')))list.push({id:a.name,mesh:{positions:new Float32Array(a.v),indices:new Uint32Array(a.t)}})
const s=scanner(list,m),g=paper.ground_candidates,dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),length=q=>q.slice(1).reduce((d,v,i)=>d+dist(q[i],v),0),plan=([x,y,z])=>[x,z];
function scan(q,w=3,y=1.185){
 let run=0,prev,low=Infinity,breaks=[],last,ys=[],loc
 for(let i=1;i<q.length;i++){
  let a=q[i-1],e=q[i],d=dist(a,e),ang=Math.atan2(e[1]-a[1],e[0]-a[0]),n=Math.ceil(d/.2),ax=p.axes(...a,ang)
  for(let j=0;j<=n;j++){
    let t=d*j/n,v=ax.world(t,0),f=s.sc.floor(...v,y),why
    if(f.foot==null&&y<2)f=s.sc.floor(...v,.75)
    if(f.foot==null)why='missing level'
    else{
     if(f.height<low){low=f.height;loc=v}
     if(prev!=null&&Math.abs(f.foot-prev)>.29)why='step'
     for(let u of [-.49,-.25,.25,.49])if(Math.abs((s.foot(...ax.world(t,u*w),f.foot)??-100)-f.foot)>.29)why='edge'
     why=hits(s,...v,ang,f.foot,w,-.105,.105)[0]||why
     if(ys.length===0||Math.abs(ys.at(-1)[1]-f.foot)>.07)ys.push([run+t,f.foot])
    }
    prev=f.foot
    if(why&&why!==last)breaks.push({at:run+t,v,why})
    last=why
  }run+=d
 }
 return {d:run,low,loc,breaks,ys}
}
const result={registration:b.doors.map(o=>dist(o.target,flip(plan(paper.door_markers[o.id])))),ground:{},stairs:[],bays:[],grid:{},gap:[]}
for(let door of b.doors){
 const id=door.id,q=g[id]?g[id].line_XZ.map(flip):door.path
 result.ground[id]={q,inside:scan(q),wide:scan(q,3.5),landing:scan([door.target,door.outside]),street:scan(door.publicProposal),w:door.w,path:door.publicProposal,review:door.review}
}
result.connection=scan(g.shared_segment_XZ.map(flip))
result.overlap=g.S2.overlapping_subpaths_XZ.map(a=>scan(a.map(flip)))
result.f2exit=scan([plan(st[1].points[0]),...b.doors[1].path])
result.thresholds=items.filter(v=>/^S[1-4] \//.test(v.id)).map(a=>[a.id,p.bounds(a.mesh)])
const ray=new T.Ray()
function head(x,z,y){
 ray.origin.set(x,y+.05,z);ray.direction.set(0,1,0);let h=s.sc.tree.raycastFirst(ray,T.DoubleSide,0,65)
 return h?[h.point.y-y,list[s.sc.lookup[h.faceIndex]].id]:[65,'sky']
}
for(let [k,a] of st.entries()){
 let steps=items.filter(e=>e.id.includes(k?'upper-0-second/contour floor / ':'upper-0/contour floor / ')&&/switchback tread|turning tread|switchback landing|upper arrival/.test(e.id))
 let q=a.points.map(([x,y,z])=>[x,y-5.2,z]),i=k?114:107
 let tread=steps.map(e=>{
   let {lo,hi}=p.bounds(e.mesh),x=(lo[0]+hi[0])/2,z=(lo[2]+hi[2])/2,y=hi[1],ang=k?-.6647:-.6695,ax=p.axes(x,z,ang)
   let u=[],v=[],ps=e.mesh.positions
   for(let j=0;j<ps.length;j+=3){let X=ps[j]-x,Z=ps[j+2]-z;u.push(Math.cos(ang)*X+Math.sin(ang)*Z);v.push(-Math.sin(ang)*X+Math.cos(ang)*Z)}
   return {id:e.id.split(' / ').pop(),x,y,z,depth:Math.max(...u)-Math.min(...u),width:Math.max(...v)-Math.min(...v),head:[-1.45,0,1.45].map(t=>head(...ax.world(0,t),y)),body:hits(s,x,z,ang,y,3,-.1,.1)}
 })
 result.stairs.push({tread,q,end:i,walk:length(q.slice(i)),flight:length(q.slice(0,i+1)),top:scan(q.slice(i).map(plan),3,30.653),turn:q.slice(50,k?60:56).map(([x,y,z])=>[x,y,z,s.foot(x,z,y),head(x,z,y)])})
}
const [A,B]=paper.upper_test.closest_points_XZ.map(flip)
for(let i=0;i<=30;i++){let [x,z]=A.map((v,k)=>v+(B[k]-v)*i/30);result.gap.push([x,z,s.foot(x,z,30.653),head(x,z,30.653),hits(s,x,z,0,30.653,1,-.1,.1)])}
for(let a of b.samples.filter(a=>['S-04','S-05','S-06','S-07'].includes(a.room))){
 result.bays.push({room:a.room,point:a.point,bay:a.bay,exits:a.options.map(e=>[e.id,scan(e.path)]),upper:a.partials?.map(e=>[e.stair,scan(e.path,3,30.653)])})
}
for(let y of [1.185,30.653]){
 let cells=[]
 for(let x=1094;x<=(y>2?1210:1258);x++)for(let z=-2512;z<=-2392;z++){
  let h=s.foot(x,z,y);if(h==null||Math.abs(y-h)>.27)continue
  if(s.block(x,z,h,3))continue
  if([[-1.45,-1.45],[-1.45,1.45],[1.45,-1.45],[1.45,1.45]].every(([u,v])=>Math.abs((s.foot(x+u,z+v,h)??-100)-h)<.28))cells.push([x,z])
 }
 result.grid[y]=cells
}
let tests={cross:scan([[1155,-2427],[1144,-2421]],3,30.653),gap:scan([A,B],3,30.653),s4:scan(b.doors[3].path,3,1.67),s4Landing:scan([b.doors[3].target,b.doors[3].outside],3,1.67)}
for(let i=0;i<2;i++){
 let {tread,q,end}=result.stairs[i],a=plan(q[0]),v=plan(q[2]),e=dist(a,v),f=t=>a.map((u,k)=>u+(u-v[k])*t/e)
 tests['F'+(i+1)+'bottom']=scan(i?[f(.7),f(3),...b.doors[1].path.slice(1)]:[f(.7),...result.ground.S1.q.slice(1)])
 tests['F'+(i+1)+'top']=scan([i?[1118,-2408]:[1142,-2444],plan(q[end])],3,30.653)
 tests['F'+(i+1)+'opening']=tread.slice(26,53).map(t=>[t.id,[-1.3,0,1.3].map(w=>head(...p.axes(t.x,t.z,i?-.6647:-.6695).world(0,w),t.y+.08)[0])])
}
result.tests=tests
result.lifts=items.filter(e=>/lift |shaft |car |elevator/.test(e.id)).map(e=>[e.id,p.bounds(e.mesh)])
s.dispose()
fs.writeFileSync(out+(revised?'occupied':'routes')+'.json',JSON.stringify(result,(k,x)=>typeof x==='number'?+x.toFixed(5):x))
