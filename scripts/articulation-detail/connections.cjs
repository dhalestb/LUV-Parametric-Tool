const {kit}=require('./kit.cjs');
const {bounds,r3,xy,boundary}=require('./project.cjs');
const {stations}=require('../articulation-source/plan.cjs');
const {joinWalks}=require('../articulation-interiors/garden-access.cjs');
const {verifyRoutes}=require('../articulation-campus/validation.cjs');
const mean=(v,i)=>v.reduce((s,p)=>s+p[i],0)/v.length;
function detail({t,paths},items){
  for(const a of t.gallery.returns)for(const pane of a.panes){
    const pts=pane.rings.flat(),ax=stations(pane.rings,.15).flat()[0];
    if(!ax)continue;
    const center=[mean(pts,0),mean(pts,1)],xs=pts.map(p=>ax.ax.local(...p)[0]);
    const w=Math.max(...xs)-Math.min(...xs),h=pane.top-pane.bottom;
    if(w<.13||h<.19)continue;
    const {box}=kit(items,a.id,center,ax.angle,pane.bottom,'return frame');
    for(const i of [-1,1]){
      box('jamb','graphite',i*(w/2-.034),0,0,.068,.13,h);
      box('transom','steel',0,0,i===1?h-.076:0,w,.14,.076);
    }
  }
  for(const scope of t.gallery.scopes){
    const treads=items.filter(e=>e.id.startsWith(scope.floorId+' / switchback tread')).map(e=>{
      const {lo,hi}=bounds(e.mesh);return [(lo[0]+hi[0])/2,(lo[2]+hi[2])/2,hi[1]];
    }).sort((a,b)=>a[2]-b[2]);
    let prev;
    for(let i=0;i<treads.length;i++){
      const a=treads[i],b=treads[i+1]??treads[i-1];
      const d=Math.hypot(a[0]-b[0],a[1]-b[1]);
      if(d>1.8||d<.1){prev=null;continue;}
      const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
      const {box,post,rod}=kit(items,scope.floorId,xy([a[0],0,a[1]]),angle,a[2],'stair fittings');
      box('anti-slip strip','brass',-.33,0,0,.089,3.12,.013);
      if(i===treads.length-1)continue;
      for(const s of [-1,1]){
        const offset=1.69*s;
        // Stop at the arrival opening where the route turns across a side of the flight.
        const point=[a[0]-Math.sin(angle)*offset,a[1]+Math.cos(angle)*offset];
        if(a[2]>scope.floorLevel-3.6&&paths.some(r=>r.points.some(v=>v[1]>scope.floorLevel+4.6&&Math.hypot(v[0]-point[0],v[2]-point[1])<2.45)))continue;
        if(!prev||i%3===0||i===treads.length-2){
          box('base plate','steel',0,offset,0,.26,.19,.054);
          post('baluster','graphite',0,offset,0,.058,3.03);
        }
        for(const h of [1.55,3.02])rod('rail',h>2?'teak':'steel',[0,offset,h],[d,offset,h+b[2]-a[2]],h>2?.075:.036);
      }
      prev=a;
    }
  }
}
function inspect({m,t,q,name},scene,routes){
  const stairs=t.gallery.scopes.map(scope=>{
    const route=routes.find(a=>a.name.includes('Lower gallery stair')&&a.name.endsWith(scope.floorId.split('/')[2]));
    const orig=q.routes.find(a=>a.name===route.name),up=orig.points.at(-1),lo=orig.points[0];
    const lower=m.regions.find(r=>r.source.includes('lower-0')&&boundary(r.footprint).inside(...xy(lo)));
    const lift=m.cores.find(c=>c.source===scope.floorId&&c.area)||m.lift;
    const upper=boundary(scope.inside);
    return {route:route.name,complete:route.complete,origin:lower?.id,inside:upper.inside(...xy(up)),start:lo,end:up,
      rise:r3(scope.floorLevel-lower.level),steps:scene.items.filter(e=>e.id.startsWith(scope.floorId+' / switchback tread')).length,
      landing:scene.items.some(e=>e.id.startsWith(scope.floorId+' / switchback landing')),
      liftFt2:r3(lift.area),shaft:lift.rings};
  });
  let entrance=null;
  if(name==='Northern'){
    const request=q.routes.find(a=>a.entranceReview),{oldStart,newStart,blockedSamples}=request.entranceReview;
    const direct=verifyRoutes(scene.items,[{name:'Previous approach',points:request.originalRequest}],true)[0];
    const exterior=[oldStart];
    const lower=boundary([m.polygon]);
    // Probe supported, uncovered exterior positions along the restored frontage.
    for(let z=-1980;z<=-1860;z+=3)for(let x=1080;x<=1140;x+=3){
      const {foot,height}=scene.floor(x,z,1.18);
      if(foot!=null&&!isFinite(height)&&lower.inside(x,z))exterior.push([x,foot+5.2,z]);
    }
    const alternate=joinWalks(scene,exterior.map(p=>({points:[p]})),[{points:[newStart]}],{name:'Northern exterior to gallery',building:name,kind:'walk'});
    const linked=alternate&&verifyRoutes(scene.items,[{...alternate,points:alternate.points.concat(request.points.slice(1))}],true)[0];
    if(linked?.complete)routes.push(linked);
    const id=scene.view(oldStart,newStart.map((v,i)=>v-oldStart[i]),20);
    entrance={oldStart,newStart,blockedSamples,hit:id?.point.toArray(),wall:id?scene.items[scene.lookup[id.faceIndex]].id:null,
      outsideCandidates:exterior.length,direct:direct.complete,alternative:!!linked?.complete,decision:'pending'};
  }
  return {stairs,entrance};
}
module.exports={detail,inspect};
