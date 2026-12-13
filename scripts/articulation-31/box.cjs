const T=require('three');function hits(s,x,z,angle,y,w,t,u){
 let a=Math.cos(angle),b=Math.sin(angle),r=new T.Vector3(x+a*(t+u)/2,y+3.62,z+b*(t+u)/2),rot=new T.Matrix4().makeRotationY(angle),box=new T.Box3().setFromCenterAndSize(r,new T.Vector3(Math.abs(u-t)+w,7,Math.abs(u-t)+w)),body=new T.Box3().setFromCenterAndSize(new T.Vector3(),new T.Vector3(Math.abs(u-t),7,w)),tri=new T.Triangle(),set=new Set();
 s.sc.tree.shapecast({intersectsBounds:b=>b.intersectsBox(box),intersectsTriangle:(v,i)=>{let e=s.sc.items[s.sc.lookup[i]];if(set.has(e))return false;tri.copy(v);for(let q of [tri.a,tri.b,tri.c])q.sub(r).applyMatrix4(rot);if(body.intersectsTriangle(tri))set.add(e);return false}});return [...set].map(e=>e.id);
}
module.exports=hits;
