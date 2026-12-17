const p=require('../../articulation-31/base.cjs'),{scanner}=require('../../articulation-31/scan.cjs'),hits=require('../../articulation-31/box.cjs'),fs=require('fs'),T=require('three');
const dir='public/architectural-articulation/production-3.2/v1/b1',R=k=>p.read(p.out,k),m=R('Southern'),b=p.read(dir,'Access').Southern,items=p.meshes(p.out,'Southern.glb'),st=[...new Map(m.paths.filter(a=>a.kind==='stair').map(a=>[a.name,a])).values()];

const tmp='tmp/s015-review/',out=dir.replace('/b1','/s015')+'/evidence/',paper=JSON.parse(fs.readFileSync(tmp+'S015-Route-Coordinates.json')),flip=([x,z])=>[x,-4940-z],revised=process.argv.includes('--day');
fs.mkdirSync(out,{recursive:true})
const site=p.read(dir,'Site'),list=items.concat(p.meshes(p.out,'Northern.glb'),p.meshes(dir,'Landscape.glb'),{id:'Miami ground',mesh:{positions:new Float32Array(site.positions),indices:new Uint32Array(site.indices)}})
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

const checks={}, f=R('S015').study,field=f.reference.walk.map(plan),q2=[[1238,-2472],[1241,-2472]],survey=(x,z,y=1.2)=>{
 const ray=new T.Ray(new T.Vector3(x,y+1,z),new T.Vector3(0,-1,0))
 let h=s.sc.tree.raycastFirst(ray,T.DoubleSide,0,12)
 return h?[x,z,h.point.y,list[s.sc.lookup[h.faceIndex]].id,hits(s,x,z,0,h.point.y,1.85,-.85,.85)]:null
}
checks.queue=q2.map(v=>survey(...v))
checks.evening=f.field.map(r=>survey(r[0][0]+2.5,r[0][1]+2.5,2.96))
checks.field=scan(field,3,2.96)
checks.access=scan([field.at(-1),[1246,-2478],[1241,-2471]],3,2.96)
checks.lifts=[[1165.35,-2487.11],[1132.24,-2420.51]].map((pt,i)=>[1.185,30.653].map(y=>[survey(...pt,y),scan([pt,i?[1134,-2418]:[1168,-2489]],3,y)]))
checks.sun={}
for(let [name,x,y,z] of [['clinical',1216.55,5,-2455.46],['handoff',1235.62,5,-2459.66],['inspection',1177.82,35,-2496.49],['family',1166.81,5,-2495.31],['field',1270,8,-2475]]){
 let clear=0
 for(let e of [15,35,55,75])for(let a=0;a<360;a+=15){
   let b=e*Math.PI/180,c=a*Math.PI/180,dir=[Math.cos(b)*Math.cos(c),Math.sin(b),Math.cos(b)*Math.sin(c)]
   let d=0
   for(let i=0;i<40;i++){
    let h=s.sc.view([x+dir[0]*d,y+dir[1]*d,z+dir[2]*d],dir,180-d)
    if(!h){clear++;break}
    if(list[s.sc.lookup[h.faceIndex]].material!=='glass')break
    d+=h.distance+.012
   }
 }
 checks.sun[name]=clear
}
checks.steps=st.map((a,i)=>{
 let ang=i?-.6647:-.6695,o=p.axes(...plan(a.points[0]),ang),rr=[]
 for(let w of [2.5,3,3.25]){
  let path=[o.world(25.9,0),o.world(25.9,4),o.world(24.7,4)]
  let turn=scan(path,w,16.197),top=scan([o.world(-1,4),o.world(-3.3,4),o.world(-3.3,8)],w,30.653)
  rr.push({w,turn,top})
 }
 return rr
})
checks.exitS3=scan(b.doors[2].test.q,3,1.32)
checks.dry=scan([[1237,-2472],[1240,-2467],[1244,-2464],[1242,-2460]],2,1.185)
checks.testZone=scan([[1248,-2483],[1253,-2480],[1257,-2477],[1267,-2477]],3,1.185)
checks.occ=[]
for(let e of list.filter(e=>e.id.startsWith("S015 + Sample")&&e.id.includes("Cart")))checks.occ.push(p.bounds(e.mesh))

// A clear strip after the last stair nosing, moving cart and deck tests.
const check={}
for(let w of [3,3.15,3.25,3.5,4]){
 const F=p.axes(1141.46246,-2446.11523,-.6695)
 check[w]=scan([F.world(-.72,0),F.world(-5.68,0)],w)
}
checks.lower=check
checks.candidates=[]
for(let x=1235;x<=1246;x++)for(let z=-2479;z<=-2466;z++){
 let pt=[x,z],a=survey(x,z),b=survey(x+3,z)
 if(!a||!b||a[4].length||b[4].length||Math.abs(a[2]-1.215)>.05||Math.abs(b[2]-1.215)>.05)continue
 checks.candidates.push(pt)
}
checks.eveningEdge=[]
for(let x=1260;x<=1282;x++)for(let z=-2485;z<=-2460;z++){
 const a=survey(x,z,2.96)
 if(!a||a[4].length||!/waterproof structural topping/.test(a[3]))continue
 checks.eveningEdge.push(a.slice(0,3))
}
checks.east=scan([[1248,-2483],[1255,-2478],[1265,-2478]],3,1.185)
checks.publicDoor=scan([[1233,-2454],[1232,-2458],[1230,-2463]],2.5)
checks.landingDetail={}
for(let i=0;i<2;i++){
 let axis=p.axes(...plan(st[i].points[0]),i?-.6647:-.6695)
 let q=st[i].points.slice(i?52:51,i?60:55).map(plan)
 checks.landingDetail[i]=[2,2.5,3].map(w=>scan(q,w,16.197))
}
checks.crossSection=[]
for(let j=0;j<=25;j++){
 let u=j/25,x=1155-11*u,z=-2427+6*u
 checks.crossSection.push([x,z,s.foot(x,z,30.65),hits(s,x,z,0,30.65,.3,-.15,.15)])
}
checks.gradeRuns={}
for(let r of b.doors){
 let along=p.axes(...r.target,Math.atan2(r.outside[1]-r.target[1],r.outside[0]-r.target[0]))
 let heights=[]
 for(let k=-20;k<=110;k++){
   let [x,z]=along.world(k/5,0)
   heights.push([k/5,survey(x,z,r.y)?.[2]])
 }
 checks.gradeRuns[r.id]=heights
}

// Small event on the inner paved shoulder. No changes to the six cells.
const places=[[1266,-2478],[1266,-2475],[1266,-2472],[1266,-2469]]
checks.event={places,walk:scan([[1263.7,-2478],[1263.7,-2470]],3,3.223),sight:places.slice(1).map(([x,z])=>hits(s,x,(z-2478)/2,Math.PI/2,3.223,.15,-Math.abs(z+2478)/2,Math.abs(z+2478)/2))}
checks.service=[]
const landing=[[1244,-2460],[1244.5,-2459],[1244,-2458],[1243,-2457.5]]
for(let pt of landing)checks.service.push(scan([[1241,-2471],[1244,-2464],pt],2))
checks.f1options=[]
for(let i=0;i<2;i++){
 let axis=p.axes(...plan(st[i].points[0]),i?-.6647:-.6695)
 for(let a=25;a<=26.8;a+=.1){
   let d=scan([axis.world(a,0),axis.world(a,4)],3,16.197)
   checks.f1options.push([i,a,d.breaks.length,d.breaks[0]?.why])
 }
}
checks.unobstructed=scan([[1246,-2469],[1249,-2469]],3,1.185)
checks.vehicle=[]
for(let door of b.doors.slice(2))checks.vehicle.push(scan(door.publicProposal,3,1.32,.35))
fs.writeFileSync(out+'detail.json',JSON.stringify(checks,(k,v)=>typeof v==='number'?+v.toFixed(4):v))
s.dispose()
