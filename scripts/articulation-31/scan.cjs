const p=require('./base.cjs'),T=require('three');
function scanner(items,m){
 const sc=p.surveyMesh(items),box=new T.Box3(),ray=new T.Ray(),poly=p.boundary([m.polygon]);
 const block=(x,z,y,w,h=7,d=w,allow=.085)=>{
  box.min.set(x-w/2,y+allow,z-d/2);box.max.set(x+w/2,y+h,z+d/2);
  let who;sc.tree.shapecast({intersectsBounds:b=>b.intersectsBox(box),intersectsTriangle:(t,i)=>{if(!box.intersectsTriangle(t))return false;who=items[sc.lookup[i]];return true}});
  return who;
 };
 const foot=(x,z,y=1.3)=>{
  ray.origin.set(x,y+.4,z);ray.direction.set(0,-1,0);
  const h=sc.tree.raycastFirst(ray,T.DoubleSide,0,.85);
  if(h&&Math.abs(h.face.normal.y)>.88)return h.point.y;
 };
 return {sc,foot,block,poly,dispose:()=>sc.g.dispose()};
}
module.exports={scanner};
