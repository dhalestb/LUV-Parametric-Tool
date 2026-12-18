const T=require('three');
const {verifyRoutes}=require('../articulation-campus/validation.cjs');

// Join sampled positions on two existing, verified walks using only walkable triangles
// from the final export. The graph may approach a stair from either side of the garden.
function joinWalks(mesh,from,to,route) {
  const samples=paths=>paths.flatMap(r=>r.points.filter((p,i)=>i===0||i===r.points.length-1||i%4===0));
  const starts=samples(from),ends=samples(to);
  if(!starts.length||!ends.length)return null;
  const margin=26, points=[...starts,...ends], pitch=1.25;
  const x0=Math.min(...points.map(p=>p[0]))-margin,z0=Math.min(...points.map(p=>p[2]))-margin;
  const w=Math.ceil((Math.max(...points.map(p=>p[0]))+margin-x0)/pitch),h=Math.ceil((Math.max(...points.map(p=>p[2]))+margin-z0)/pitch);
  const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0)),body=new T.Box3();
  const head=5.2, field=new Map(),dest=new Map(),prev=new Map(),queue=[];
  function clear(a,b){
    const y=Math.max(a[1],b[1])-head;
    body.min.set(Math.min(a[0],b[0])-.74,y+.695,Math.min(a[2],b[2])-.74);
    body.max.set(Math.max(a[0],b[0])+.74,y+6.615,Math.max(a[2],b[2])+.74);
    return !mesh.tree.shapecast({intersectsBounds:b=>body.intersectsBox(b),intersectsTriangle:t=>body.intersectsTriangle(t)});
  }
  function nodes(i,j){
    if(i<0||j<0||i>w||j>h)return [];
    const key=i+','+j;
    if(field.has(key))return field.get(key);
    const x=x0+i*pitch,z=z0+j*pitch;
    ray.origin.set(x,42,z);
    const hits=mesh.tree.raycast(ray,T.DoubleSide,0,43),list=[];
    for(const hit of hits) {
      const p=[x,hit.point.y+head,z];
      if(Math.abs(hit.face.normal.y)<.78||list.some(n=>Math.abs(n.p[1]-p[1])<.18)||!clear(p,p))continue;
      list.push({p,i,j,key:key+'/'+Math.round(p[1]*8)});
    }
    field.set(key,list);
    return list;
  }
  const dist=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]));
  function endpoint(p,cb){
    const i=Math.round((p[0]-x0)/pitch),j=Math.round((p[2]-z0)/pitch);
    for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++)for(const n of nodes(i+di,j+dj)){
      if(dist(n.p,p)<1.65 && Math.abs(n.p[1]-p[1])<.64 && clear(n.p,p))cb(n);
    }
  }
  for(const e of ends)endpoint(e,n=>dest.set(n.key,e));
  for(const a of starts)endpoint(a,n=>{if(!prev.has(n.key)){prev.set(n.key,{p:a});queue.push(n);}});
  for(let k=0;k<queue.length;k++){
    const n=queue[k],end=dest.get(n.key);
    if(end){
      const path=[end];for(let cur=n;cur;cur=prev.get(cur.key))path.push(cur.p);
      const result=verifyRoutes(mesh.items,[{...route,points:path.reverse()}],true)[0];
      if(result.complete && result.length>2)return {...result,joinedOnVerifiedRoutes:true};
    }
    for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]])
      for(const next of nodes(n.i+di,n.j+dj)){
        if(prev.has(next.key)||Math.abs(next.p[1]-n.p[1])>.65||!clear(n.p,next.p))continue;
        prev.set(next.key,n);queue.push(next);
      }
  }
  return null;
}
module.exports={joinWalks};
