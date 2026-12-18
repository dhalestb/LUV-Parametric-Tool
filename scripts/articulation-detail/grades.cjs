const {boundary,axes,xy,r3}=require('./project.cjs');
const {extrude,kit}=require('./kit.cjs');
const {stroke}=require('../articulation-campus/layout.cjs');
// A graded strip must lie entirely on the lower bench with its head on the adjacent bench.
// Search the common edge. Reject any scheme needing a bridge over a pocket or a bed.
function approaches(ctx,items,field,mask){
  const {f}=ctx,found=[];
  for(const i of [1,0]){
    const low=field.tiers[i],up=field.tiers[i+1],rise=up.level-low.level,len=rise*12.5;
    const zone=f.cut(f.rings(low.rings),mask),head=f.cut(f.rings(up.rings),mask);
    const inside=boundary(f.contours(zone)),upper=boundary(f.contours(head));
    scan:for(const ring of up.rings)for(let j=0;j<ring.length;j++){
      const a=ring[j],b=ring[(j+1)%ring.length],d=Math.hypot(a[0]-b[0],a[1]-b[1]);
      for(let k=.45;k<d;k+=1)for(let m=0;m<32;m++){
        const az=m===0?Math.atan2(a[0]-b[0],b[1]-a[1]):m===1?Math.atan2(b[0]-a[0],a[1]-b[1]):m*Math.PI/16,c=[a[0]+k/d*(b[0]-a[0]),a[1]+k/d*(b[1]-a[1])],ax=axes(...c,az);
        if(!inside.inside(...ax.world(-len/2,0))||!inside.inside(...ax.world(-len-1.7,0))||!upper.inside(...ax.world(2,0)))continue;
        const line=[ax.world(-len-1.6,0),ax.world(-1.8,0)];
        const stripe=(a,b)=>f.rings([[[a,-1.8],[a,1.8],[b,1.8],[b,-1.8]].map(p=>ax.world(...p))]);
        const bank=stripe(-len-2,-.28),rest=stripe(.28,2.7);
        if(f.cut(bank,zone).area()>.25||f.cut(rest,head).area()>.25)continue;
        const loop=[[-len,-1.8],[0,-1.8],[0,1.8],[-len,1.8]].map(p=>ax.world(...p));
        const mesh=extrude(loop,low.level-.04,rise+.04);
        for(let k=4;k<8;k++)mesh.positions[k*3+1]=up.level+Math.min(0,ax.local(mesh.positions[k*3],mesh.positions[k*3+2])[0]/12.5);
        items.push({id:low.id+' / graded bank',space:low.id,material:'limestone',role:'reconstructed',mesh});
        const {rod,post,box}=kit(items,low.id,c,az,low.level,'ramp');
        box('head bearing','limestone',.42,0,-.02,.92,3.6,rise+.02);
        for(const sign of [-1,1]){
          for(let j=0;j<=4;j++)post('rail post','steel',len*(j/4-1),sign*1.71,j*rise/4,.054,3);
          rod('grip','teak',[-len,sign*1.71,3],[0,sign*1.71,3+rise],.076);
        }
        const P=(u,y)=>{const [x,z]=ax.world(u,0);return [x,y+5.2,z];};
        const points=[P(-len-1.6,low.level),P(-len,low.level),P(0,up.level),P(1.8,up.level)];
        ctx.paths.push({points,kind:'walk',reconstructed:true,name:low.id+' graded approach'});
        found.push({points,run:r3(len),rise:r3(rise)});break scan;
      }
    }
  }
  return found;
}
module.exports={approaches};
