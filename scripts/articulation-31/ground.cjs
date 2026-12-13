// Cross-check every nominally empty point against the finished grade geometry.
const p=require('./base.cjs'),T=require('three');
for (const n of ['Northern','Southern']){
 const m=p.read(p.out,n),o=p.read(p.out,n+'-organization'),items=p.meshes(p.out,m.file),scene=p.surveyMesh(items);
 const outline=p.boundary([m.polygon]),domain=p.boundary(o.unclaimedRings),ray=new T.Ray();
 const groups={},at=(x,z,use)=>(groups[use]??=[]).push([x,z]);
 const coords=m.polygon,xx=coords.map(v=>v[0]),zz=coords.map(v=>v[1]);
 for(let x=Math.floor(Math.min(...xx));x<Math.max(...xx);x+=2)for(let z=Math.floor(Math.min(...zz));z<Math.max(...zz);z+=2){
   if(!outline.inside(x,z)||!domain.inside(x,z))continue;
   ray.origin.set(x,2.5,z);ray.direction.set(0,-1,0);
   const f=scene.tree.raycastFirst(ray,T.DoubleSide,0,2.13);
   if(!f||Math.abs(f.face.normal.y)<.88){at(x,z,'no grade support');continue}
   const y=f.point.y;ray.origin.set(x,y+.04,z);ray.direction.set(0,1,0);
   const h=scene.tree.raycastFirst(ray,T.DoubleSide,0,65);
   if(!h){at(x,z,'exposed bearing');continue}
   at(x,z,h.point.y-y<7?'restricted clearance':'covered bearing');
 }
 const sliceLengths=[['lower',2.62],['gallery',5.015],['5.45',5.45]].map(([id,y])=>{
   const groups=p.read(p.out,n+'-'+id),lengths={};
   for(const [k,s] of Object.entries(groups)){
    let total=0;for(let j=0;j<s.length;j+=4)total+=Math.hypot(s[j]-s[j+2],s[j+1]-s[j+3]);lengths[k]=p.r3(total);
   }
   return {y,lengths};
 });
 const estimated=Object.fromEntries(Object.entries(groups).map(([k,a])=>[k,4*a.length]));
 const seating=items.filter(e=>/\/ (timber|terrace) seat /.test(e.id)&&(/-T[1-4]$/.test(e.space)||e.space==='vertical-walls')).map(e=>{
   const b=p.bounds(e.mesh);return {id:e.id,center:b.lo.map((t,j)=>p.r3((b.hi[j]+t)*.5))};
 });
 p.save(n+'-grade',{seating,pitch:2,estimated,groups,sliceLengths,method:'Point samples in the plan-layer remainder. First nearly horizontal bearing from Y 2.50 to 0.37. Vertical headroom only. No enclosure, occupancy or route credit.'});
 console.log(n,o.unclaimed,estimated);scene.g.dispose()
}
