const p=require('./base.cjs'),{grid,dist,close}=require('./measure.cjs'),{verifyRoutes}=require('../articulation-campus/validation.cjs');
const review=p.read(p.out,'Review'),all=[];
for(const name of ['Northern','Southern']){
 const items=p.meshes(p.out,name+'.glb'),scene=p.surveyMesh(items);
 for(const v of p.zones.filter(v=>v.n===name)){
   const t=p.read(p.out,v.id).study;
   const test=[];
   for(const [i,y] of v.levels.entries()){
     const g=grid(scene,y,v.rect,()=>true,true);
     const goal=t.stair.points.at(i?-1:0),start=close(g.sites,p.xy(goal));
     const q=[start],parent=new Map([[start,null]]);
     for(const a of q)for(const b of a.next)if(!parent.has(b)){q.push(b);parent.set(b,a)}
     const choices=t.fittings.filter(e=>e.level===y).map(e=>{
       const b=close(q,e.bay.point),path=[];
       for(let a=b;a;a=parent.get(a))path.push(a.eye);
       return {path,reach:dist(b.p,e.bay.point),title:e.title};
     });
     for(const c of choices){
       if(c.reach>12||c.path.length<8)continue;
       const points=[...c.path];
       const bridge=dist(points.at(-1),goal);if(bridge<2.4)points.push(goal);
       if(i)points.reverse();
       test.push({name:v.id+' · '+c.title+' / '+(i?'upper':'lower')+' approach',building:name,kind:'pedestrian',points,bridge,reach:c.reach});
     }
     console.log(v.id,i,choices.map(c=>[c.title,c.reach.toFixed(1),c.path.length]));
   }
   const traces=verifyRoutes(items,test,true);
   if(v.id==='S015'){
     const blocked=traces.findIndex(t=>!t.complete);
     if(blocked>=0){
       const probe=test[blocked],last=probe.points.at(-1),prev=probe.points.at(-2),variants=[];
       for(let i=-15;i<=8;i++)for(let j=-5;j<=13;j++){
         const via=[last[0]+.15*i,prev[1],last[2]+.15*j];
         variants.push({...probe,points:[probe.points.at(-3),prev,via,last,...t.stair.points.slice(1,5)]});
       }
       const pass=verifyRoutes(items,variants,true).findIndex(v=>v.complete);
       if(pass>=0){
         for(const tr of test.filter(t=>t.name.includes('lower approach')))tr.points.splice(-1,0,variants[pass].points[2]);
         traces.splice(0,traces.length,...verifyRoutes(items,test,true));
       }
     }
   }
   const partial=traces.filter(r=>!r.complete&&r.length>=12).map(r=>({...r,name:r.name+' (partial)',originalBlocked:r.blocked,originalFailures:r.failures}));
   const passing=traces.filter(e=>e.complete).concat(verifyRoutes(items,partial,true).filter(r=>r.complete)).sort((a,b)=>b.length-a.length);
   console.log('partial',partial.map(r=>[r.name,r.originalBlocked,r.originalFailures[0],r.points[0],r.points.at(-1)]));
   console.log(passing.map(r=>[r.name,r.length]));
   all.push(...passing);
 }
 scene.g.dispose();
}
review.series=review.series.filter(r=>!('reach' in r)).concat(all);
p.save('Review',review);
p.save('Cameras',{units:'world feet Y up',tracks:review.series.concat(review.landscapeRoutes),frames:p.zones.map(v=>[v.id,p.read(p.out,v.id+'-cuts').cameras])});
