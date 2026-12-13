const p=require('./base.cjs');
module.exports=function release(c,main,r){
 const f=c.f,ax=p.axes(...r.target,r.rad),[u,y,v]=f.s.center,normal=[Math.cos(r.rad),0,Math.sin(r.rad)],side=[-normal[2],0,normal[0]],pos=[r.target[0]-u,r.y-y,r.target[1]-v];
 const pocket=f.prism(f.rings([p.box([.12,-2.35,7.5,2.35]).map(q=>ax.world(...q))]),r.y-.35,8.55);
 const [near,rest]=main.split(pocket);f.own(near);f.own(rest);
 let piece=near;
 const parts=[];
 for(let [dir,d] of [[[0,1,0],.012],[[0,-1,0],-7.66],[normal,1],[normal.map(x=>-x),-6.7],[side,-1.55],[side.map(x=>-x),-1.55]]){
   let [inside,outside]=piece.splitByPlane(dir,d+dir.reduce((s,v,i)=>s+v*pos[i],0));piece=f.own(inside);parts.push(f.own(outside));
 }
 const result=f.union([rest,f.own(f.union(parts).simplify(.001))]),delta=main.volume()-result.volume();
 console.log(r.id,'local release',delta,piece.volume());
 return {mesh:f.mesh(result),delta};
}
