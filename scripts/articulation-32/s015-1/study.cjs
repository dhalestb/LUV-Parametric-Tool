const p=require('../../articulation-31/base.cjs'),{scanner}=require('../../articulation-31/scan.cjs'),hits=require('../../articulation-31/box.cjs'),fs=require('fs'),T=require('three');
const dir='public/architectural-articulation/production-3.2/v1/b1',R=k=>p.read(p.out,k),m=R('Southern'),b=p.read(dir,'Access').Southern,items=p.meshes(p.out,'Southern.glb'),st=[...new Map(m.paths.filter(a=>a.kind==='stair').map(a=>[a.name,a])).values()];


const prev=dir+'/../s015/evidence/',out=dir+'/../s015-1/evidence/',tmp='tmp/s015-1/',read=n=>JSON.parse(fs.readFileSync(n)),r=read(prev+'occupied.json'),prior=read(prev+'Checks.json'),site=p.read(dir,'Site')
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),length=q=>q.slice(1).reduce((d,v,i)=>d+dist(q[i],v),0),plan=([x,y,z])=>[x,z]
const paper=read('tmp/s015-review/S015-Route-Coordinates.json')
const registration=b.doors.map(d=>[d.id,d.target,dist(r.ground[d.id].q.at(-1),d.target),dist(d.target,[paper.door_markers[d.id][0],-4940-paper.door_markers[d.id][2]])])
const last=r.stairs[0].tread[0],error=dist([last.x,last.y,last.z],[st[0].points[0][0],st[0].points[0][1]-5.2,st[0].points[0][2]])
if(registration.some(v=>Math.max(v[2],v[3])>.001)||error>.001)throw Error('registration')
const buf=fs.readFileSync(out+'../S015-Southern-Corner.glb'),n=buf.readUInt32LE(12),doc=JSON.parse(buf.subarray(20,20+n))
function acc(i,type){const a=doc.accessors[i];return new type(buf.buffer,buf.byteOffset+28+n+doc.bufferViews[a.bufferView].byteOffset,a.count*(a.type==='VEC3'?3:1))}
const floors=doc.nodes.filter(o=>['S-04 / floor','S-05 / ash'].includes(o.name)).map(o=>{
 const q=doc.meshes[o.mesh].primitives[0];return {id:o.name,mesh:{positions:acc(q.attributes.POSITION,Float32Array).map(v=>v/.3048),indices:acc(q.indices,Uint32Array)}}})
const inserts=read(tmp+'inserts.json').map(a=>({id:a.name,mesh:{positions:new Float32Array(a.v),indices:new Uint32Array(a.t)}}))
const list=items.filter(o=>!(/S001-fabrication .*wearing surface|S-0[45] \/ continuous occupied floor finish/.test(o.id))).concat(floors,p.meshes(dir,'Landscape.glb'),{id:'Miami ground',mesh:{positions:new Float32Array(site.positions),indices:new Uint32Array(site.indices)}},inserts)
const s=scanner(list,m),day=read(out+'day.json')
const clear=day.map((f,i)=>hits(s,f.x,f.z,f.facing,f.floor,1.54,-.53,.53).filter(a=>!a.startsWith('Person')))
console.log('cart worker',clear.at(-1))
const data={registration,error,clear}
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

const bay=R('S015').study.fittings[1].bay
const local=(u,v)=>p.axes(...bay.point,bay.angle).world(u,v)
data.counter=list.filter(a=>a.id.startsWith('S015 / Sample handoff')).map(a=>[a.id,p.bounds(a.mesh)])
data.front=[-3,-1,1,3].map(u=>hits(s,...local(u,-4.04),bay.angle,1.215,.25,-.05,.05))
data.side=[-4.68,4.68].map(u=>hits(s,...local(u,-2.34),bay.angle+Math.PI/2,1.215,.25,-1.45,1.45))
const save=()=>fs.writeFileSync(out+'Study.json',JSON.stringify(data,(k,v)=>typeof v==='number'?+v.toFixed(5):v))
save()

// Full depth and width scan. Finite transverse bins, no deleted structure.
const uniq=a=>[...new Set(a)],seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
function boxHits(q,y,ang,d,w,h=7,base=.005){
 const c=new T.Vector3(q[0],y+(h+base)/2,q[1]),rot=new T.Matrix4().makeRotationY(ang)
 const bb=new T.Box3().setFromCenterAndSize(c,new T.Vector3(w+d,h-base,w+d)),probe=new T.Box3().setFromCenterAndSize(new T.Vector3(),new T.Vector3(d,h-base,w)),tri=new T.Triangle(),a=new Set()
 s.sc.tree.shapecast({intersectsBounds:b=>bb.intersectsBox(b),intersectsTriangle:(t,i)=>{
   const id=list[s.sc.lookup[i]].id;if(a.has(id))return false
   tri.copy(t);for(const pt of [tri.a,tri.b,tri.c])pt.sub(c).applyMatrix4(rot)
   if(probe.intersectsTriangle(tri))a.add(id);return false
 }})
 return [...a]
}
const blocked=(q,y,w,ang=0)=>boxHits(q,y,ang,.14,w)
const overhead=([x,z],y)=>{
 let q=s.sc.tree.raycastFirst(new T.Ray(new T.Vector3(x,y+.002,z),new T.Vector3(0,1,0)),T.DoubleSide,0,65)
 return q?[q.point.y-y,list[s.sc.lookup[q.faceIndex]].id]:[65,'sky']
}
const C=t=>[t.x,t.z],angle=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0])
data.stairs=r.stairs.map(({tread:t,q,end},k)=>{
 const ang=angle(C(t[0]),C(t[26])),ax=p.axes(...C(t[0]),ang)
 const runs=t.slice(0,53).map((step,i)=>{
    const x=p.axes(...C(step),ang)
    const bands=seq(38,j=>{
      const v=-1.85+.1*j,a=x.world(0,v)
      return [v,boxHits(a,step.y,ang,.963,.1),overhead(a,step.y),s.foot(...a,step.y)]
    })
    return {i,blocks:uniq(bands.flatMap(o=>o[1])),inner3:uniq(bands.slice(4,34).flatMap(v=>v[1])),bands}
 })
 function pad(mid,extend){
    const landing=t[mid?53:55],z=landing.y,side=mid?1:-1,span=mid?7.8:3.8
    const a=p.axes(...C(landing),ang),deep=extend?3:2.4
    const line=mid?[a.world(extend?.30:0,-2),a.world(extend?.30:0,2)]:[a.world(.8,0),a.world(extend?-.30:0,0)]
    const path=seq(41,j=>{
       const u=mid?(extend?.3:0):.8-(extend?1.1:.8)*j/40,v=mid?-2+4*j/40:0
       const pt=a.world(u,v),obs=boxHits(pt,z,ang,mid?2.998:.1,mid?.1:3)
       const edge=seq(31,l=>{
         let x=mid?u-1.499+l*2.998/30:u,y=mid?v:(l-15)*.1
         if(extend&&x*side>1.199&&x*side<=1.801&&Math.abs(y)<=span/2)return false
         return Math.abs((s.foot(...a.world(x,y),z)??-999)-z)>.08
       }).some(Boolean)
       return {pt,obs,edge}
    })
    const zone=boxHits(a.world(side*(deep-2.4)/2,0),z,ang,deep-.002,span-.002)
    const ext=extend?boxHits(a.world(side*1.5,0),z,ang,.598,span-.002,.001,-.26):[]
    const conflicts=uniq(path.flatMap(q=>q.obs)),clear=path.filter(j=>!j.edge)
    return {line,zone,ext,edgeMiss:41-clear.length,first:path.find(q=>q.obs.length||q.edge),conflicts,
       afterHanger:conflicts.filter(id=>!id.includes('hanger 242')),afterRail:conflicts.filter(id=>!id.includes('rail ')),
       afterBoth:conflicts.filter(id=>!(/hanger 242|rail /.test(id))),extra:extend?.6*span:0}
 }
 const trace=q.slice(0,end+1).map(([x,y,z],j)=>[j,s.foot(x,z,y)??null,blocked([x,z],y,3,angle(plan(q[Math.max(0,j-1)]),plan(q[j+1]))).filter(n=>!n.includes('tread'))])
 return {ang,runs,mid:pad(true,false),turnExtension:pad(true,true),arrival:pad(false,false),topExtension:pad(false,true),recorded3D:length(q.slice(0,end+1)),trace,arrivalGap:dist(plan(q[end]),C(t[55]))}
})
const F=C(r.stairs[0].tread[0]),F2=C(r.stairs[1].tread[0])
const exit=[1256,-2478],short=Math.min(...prior.upper.slice(0,6).map(a=>a.toFoot))
data.remote={exit,straight:dist(F,exit),min:short+dist(F,exit),direct:scan([F,exit]),threshold:scan([[1247,-2478],[1266,-2478]]),separation:dist(exit,b.doors[0].target)}
data.doors=b.doors.map(d=>({id:d.id,path:d.path,target:d.target,outside:d.outside,street:d.publicProposal,inside:scan(d.path,3,d.y),apron:scan([d.target,d.outside],3,d.y),beyond:scan(d.publicProposal,3,d.y)}))
data.lower=['S1','S2'].map(n=>{
 const line=r.ground[n].q,ax=p.axes(...F,angle(F,line[1]))
 return {q:line,strip:scan([ax.world(.72,0),...line.slice(1)]),length:length(line)}
})
const bot2=p.axes(...F2,data.stairs[1].ang),d2=[bot2.world(-.7,0),bot2.world(-3,0),...b.doors[1].path.slice(1)]
data.lower2={q:d2,strip:scan(d2),length:.7+length(d2)}
const link=[[1155,-2427],[1144,-2421]],aa=angle(...link),axis=p.axes(...link[0],aa)
data.cross={link,straight:scan(link,3,30.653),sections:seq(127,j=>{
 const q=axis.world(j*.1,0),obs=blocked(q,30.683,3,aa)
 return {q,obs,foot:[-1.49,0,1.49].map(v=>s.foot(...axis.world(j*.1,v),30.65)),afterPair:obs.filter(n=>!(/upper-0(-second)?\/side-/.test(n)))}
})}
data.visitor={staging:day[7],through:[3.36,3.63,4.0].map(h=>boxHits(local(2.4,-4.03),1.22+h,bay.angle,1.22,1.44,.58,0)),side:boxHits(local(4.68,-2.34),1.215,bay.angle,.44,2.9,6.8),
 carts:scan([[1241,-2471],[1244,-2464],[1244,-2460]],2),queue:[1246,1249].map(x=>boxHits([x,-2466],1.215,0,1.7,1.85)),terrace:scan([[1242,-2465],[1266,-2475]]),
 event:[-2478,-2475,-2472,-2469].map(z=>[z,s.foot(1266,z,3.22),boxHits([1266,z],3.223,0,1.8,1.8)]),aisle:scan([[1263.7,-2478],[1263.7,-2470]],3,3.223)}
save()

// One-foot search on actual supports, then sample selected continuous strips at 0.2 ft.
const up=30.653,down=1.215,queue=[[1246,-2466],[1249,-2466]]
function grid(y,lo,hi){
 const keep=new Map()
 for(let x=lo[0];x<=hi[0];x++)for(let z=lo[1];z<=hi[1];z++){
  let h=s.foot(x,z,y)
  if(h==null||Math.abs(h-y)>.26||s.block(x,z,h,3))continue
  if(![-1.49,1.49].every(a=>[-1.49,1.49].every(c=>Math.abs((s.foot(x+a,z+c,h)??-999)-h)<.28)))continue
  keep.set([x,z].join(),[x,z])
 }
 return keep
}
function find(grid,start,goal){
 const nearest=q=>{let r,low=1e6;for(let a of grid.values()){let h=dist(a,q);if(h<low){low=h;r=a}}return r}
 const first=nearest(start),prev=new Map([[first.join(),null]]),q=[first];let end=first
 for(let i=0;i<q.length;i++){
   const a=q[i];if(dist(a,goal)<dist(end,goal))end=a
   if(dist(end,goal)<.0001)break
   for(const [x,z] of [[1,0],[-1,0],[0,1],[0,-1]]){
     const key=[a[0]+x,a[1]+z].join()
     if(grid.has(key)&&!prev.has(key)){q.push(grid.get(key));prev.set(key,a)}
   }
 }
 let path=[];for(let j=end;j;j=prev.get(j.join()))path.push(j)
 return {q:path.reverse(),start:dist(start,first),gap:dist(end,goal)}
}
const compact=q=>q.filter((v,i)=>!i||dist(v,q[i-1])>.00001)
function chain(grid,a,b,y){
 let f=find(grid,a,b),q=compact([a,...f.q,b]),line=scan(q,3,y)
 return {...f,q,length:length(q),first:line.breaks[0],low:line.low}
}
const high=grid(up,[1094,-2512],[1210,-2392]),low=grid(down,[1094,-2512],[1270,-2387])
const publicOnly=new Map([...low].filter(([k,v])=>queue.every(q=>dist(q,v)>2.7)&&![ [1241,-2471],[1244,-2464],[1244,-2460] ].some(q=>dist(q,v)<2.65)))
const ends=r.stairs.map(a=>C(a.tread[55]))
data.upper=prior.upper.map((a,i)=>{
 let j=+(i>=6),terminal=ends[j],landing=plan(r.stairs[j].q[r.stairs[j].end]),tail=dist(landing,terminal)
 let q=compact([a.origin,...a.grid.path,terminal,landing]),check=scan(q,3,up)
 const heights=q.map(v=>s.foot(...v,up)),span=length(q.map(([x,z],i)=>[x,heights[i]??up,z]))
 return {origin:a.origin,grid:a.grid.steps,gap:a.grid.gap,tail,span,q,heights,check,foot:span+data.stairs[j].recorded3D,
 local:chain(high,a.origin,terminal,up),other:chain(high,a.origin,ends[1-j],up),toLink:chain(high,a.origin,link[j],up)}
})
data.fromLink=ends.map((v,i)=>chain(high,link[i],v,up))
data.adjacent=[...high.values()].filter(([x,z])=>x>1100&&x<1198)
const city=new Map(low)
for(let x=1070;x<=1335;x++)for(let z=-2392;z<=-2170;z++){
 let h=s.foot(x,z,1.41)
 if(h==null||s.block(x,z,h,3))continue
 if([-1.49,1.49].every(a=>[-1.49,1.49].every(c=>Math.abs((s.foot(x+a,z+c,h)??-999)-h)<.28)))city.set([x,z].join(),[x,z])
}
data.south=[F,F2].map(f=>b.doors.slice(2).map(d=>({id:d.id,minimum:dist(f,d.target),toward:chain(city,f,d.path[0],down)})))
const pts=[[1120,-2436],[1245,-2469],[1240,-2465],[1220,-2462],[1170,-2501],[1120,-2436]]
data.visit=pts.slice(1).map((b,i)=>chain(publicOnly,pts[i],b,down))
data.walking=[...publicOnly.values()]
data.case=seq(20,j=>boxHits(local(2.4,-3.58-j*.048),1.22+3.36,bay.angle,1.31,.82,.57,0))
data.approach=ends.map((a,i)=>scan([a,prior.upper[i?6:1].grid.end],3,up))
data.slots=seq(121,j=>{
 const shift=(j-60)/10
 const q=[axis.world(0,shift),axis.world(length(link),shift)]
 let deck=true,other=new Set(),exclude=new Set()
 for(let i=0;i<=63;i++){
   const u=i*length(link)/63
   if(![-1.49,0,1.49].every(v=>Math.abs((s.foot(...axis.world(u,v+shift),up)??-999)-up)<.15))deck=false
   for(let name of boxHits(axis.world(u,shift),up,aa,.21,3,7,.085))
      (/upper-0(-second)?\/side-/.test(name)?exclude:other).add(name)
 }
 return {shift,q,deck,other:[...other],exclude:[...exclude]}
})
data.sill=scan([b.doors[0].target,[1119.72106,-2435.93067],pts[0]])
data.caseSide=seq(31,j=>boxHits(local(4.68,-3.8+j*.1),1.22+3.36,bay.angle,.38,.095,.58,0))
data.wall=scan([[1247.6,-2478],[1266,-2478]])
data.terrace=scan([[1241,-2471],[1248,-2478],[1266,-2478]])
data.shut=scan([[1240,-2465],local(2.4,-4.03)])
data.queueCross=scan([[1245,-2469],[1244,-2466],[1240,-2465]])
data.work=R('S015').study.fittings
// Distinguish the grade surface from deeper surfaces at the ramp foot.
data.profiles=b.doors.map(d=>{
 let ang=angle(d.target,d.outside),ax=p.axes(...d.target,ang)
 return seq(111,j=>[-1.49,0,1.49].map(t=>{
   let [x,z]=ax.world(j*.2,t),h=s.sc.tree.raycastFirst(new T.Ray(new T.Vector3(x,2.17,z),new T.Vector3(0,-1,0)),T.DoubleSide,0,2)
   return h?[h.point.y,list[s.sc.lookup[h.faceIndex]].id]:null
 }))
})
const cart=[[1241,-2471],[1244,-2464],[1244,-2460]]
const closeCart=v=>cart.slice(1).some((q,i)=>{let a=cart[i],delta=angle(a,q),u=Math.max(0,Math.min(dist(a,q),(v[0]-a[0])*Math.cos(delta)+(v[1]-a[1])*Math.sin(delta)));return dist(v,p.axes(...a,delta).world(u,0))<2.7})
let clearGrid=new Map([...publicOnly].filter(([k,v])=>!closeCart(v)))
const quiet=[[1120,-2436],[1248,-2469],[1240,-2465],[1220,-2462],[1170,-2501],[1120,-2436]]
data.protected=quiet.slice(1).map((b,i)=>chain(clearGrid,quiet[i],b,down))
data.familyTry=scan([[1173,-2499],[1173,-2501],[1170,-2501]],3,down)
data.caseSideSweep=seq(17,j=>boxHits(local(3.88+j*.1,-2.30),1.22+3.36,bay.angle,1.31,.82,.57,0))
data.returnVisit=scan([[1170,-2501],[1168,-2499],[1167,-2498]],3,down)
data.directWest=scan([[1137,-2443],[1137,-2436],[1119.72106,-2435.93],b.doors[0].target])
data.stepTurn=data.stairs.map((v,i)=>{
 const t=r.stairs[i].tread,arr=t[55],pt=C(arr),ax=p.axes(...pt,v.ang)
 return [0,.6].map(extra=>{
 let to=ax.world(-extra/2,0),from=prior.upper[i?6:1].grid.end
 let a=angle(from,to),w=p.axes(...from,a)
 return seq(31,j=>{
   const u=dist(from,to)*j/30,c=w.world(u,0),world=p.axes(...pt,v.ang)
   let support=seq(31,k=>{
     const q=w.world(u,(k-15)*.1),x=q[0]-pt[0],z=q[1]-pt[1],r=x*Math.cos(v.ang)+z*Math.sin(v.ang),s1=-x*Math.sin(v.ang)+z*Math.cos(v.ang)
     return (r>=-1.2-extra&&r<=1.2&&Math.abs(s1)<=1.9)||Math.abs((s.foot(...q,up)??-99)-up)<.08
   })
   return {u,c,edges:support.filter(v=>!v).length,blocked:boxHits(c,up,a,.12,3,7,.085)}
 })
 })
})
// Keep bodies on adjoining pavement outside the six rectangles.
data.shoulder=[]
for(let x=1260;x<=1278;x+=.5)for(let z=-2486;z<=-2461;z+=.5){
 let ray=new T.Ray(new T.Vector3(x,3.65,z),new T.Vector3(0,-1,0)),h=s.sc.tree.raycastFirst(ray,T.DoubleSide,0,.8)
 if(!h||Math.abs(h.point.y-3.223)>.025||s.block(x,z,h.point.y,1.85,7,1.85))continue
 if(![-.92,.92].every(i=>[-.92,.92].every(j=>Math.abs((s.foot(x+i,z+j,3.22)??-99)-3.223)<.03)))continue
 data.shoulder.push([x,z,list[s.sc.lookup[h.faceIndex]].id])
}
data.along=[]
for(let x=1261;x<1276;x+=.5)for(let z=-2484;z<=-2470;z+=.5){
 let q=seq(4,i=>[x,z+3*i])
 if(!q.every(v=>data.shoulder.some(r=>v[0]==r[0]&&v[1]==r[1])))continue
 for(let dx of [-2.55,2.55]){
   let w=scan([[x+dx,z],[x+dx,z+9]],3,3.223)
   if(!w.breaks.length)data.along.push({q,w,dx})
 }
}
data.limit=data.south.map(row=>row.map(d=>d.toward.first))
data.f2below=scan([[1137,-2432],[1137,-2426],[1133,-2408]])
data.connected=data.upper.map(h=>({point:h.origin,observations:h.check.breaks.slice(0,3)}))
data.southLaunch=data.south.map((row,i)=>row.map((d,j)=>{
 const q=d.toward.q,stop=q.at(-2),target=b.doors[j+2].path[0]
 return {stop,target,missing:dist(stop,target),test:scan([stop,target],3,1.215).breaks.slice(0,3)}
}))
data.eveningStudy=data.along.find(a=>a.dx===2.55&&a.q[0][0]===1263&&a.q[0][1]===-2476.5)
const event=data.eveningStudy
event.surfaces=[]
for(let i=0;i<=18;i++)for(let x of [1262.08,1263,1263.92,1264.05,1265.55,1267.05]){
 const z=-2476.5+i*.5
 const h=s.sc.tree.raycastFirst(new T.Ray(new T.Vector3(x,3.65,z),new T.Vector3(0,-1,0)),T.DoubleSide,0,.8)
 event.surfaces.push([x,z,h?.point.y,h&&list[s.sc.lookup[h.faceIndex]].id])
}
const remoteApproach=chain(low,[1137,-2443],[1256,-2478],down)
data.remote.ground=remoteApproach
data.t42=data.stairs.map((a,i)=>a.runs[42].bands.filter(b=>b[1].some(k=>k.startsWith('S-04 / ceiling'))).map(b=>b[0]))
data.benchTest=scan([[1173,-2499],[1173,-2501],[1170,-2501],[1168,-2499]],3,1.215)
save();s.dispose()
