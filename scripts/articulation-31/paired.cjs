// Supplemental comparison only. Use identical occupied coordinates and eye heights in both furnished scenes.
const p=require('./base.cjs'),results={};
function visible(s,a,b){
 const v=b.map((t,i)=>t-a[i]),d=Math.hypot(...v),dir=v.map(t=>t/d);
 let at=0;
 for(let j=0;j<24&&at<d;j++){
  const hit=s.view(a.map((t,i)=>t+dir[i]*at),dir,d-at);
  if(!hit)return true;
  if(s.items[s.lookup[hit.faceIndex]].material!=='glass')return false;
  at+=hit.distance+.012;
 }
 return at>=d
}
for (const n of ['Northern','Southern']){
 const a=p.surveyMesh(p.meshes(p.baseline,n+'.glb')),b=p.surveyMesh(p.meshes(p.out,n+'.glb'));
 const data=p.read(p.out,n+'-measure').comparisons;
 for(const [id,v] of Object.entries(data)){
  results[id]=v.furnished.map((m,i)=>{
   let prev=new Set(v.prior[i].evidence.clear.map(q=>q.join()));
   const common=m.evidence.clear.filter(q=>prev.has(q.join())).sort((u,v)=>u[0]-v[0]||u[1]-v[1]);
   let eyes=common.filter((u,j)=>j%Math.max(1,Math.ceil(common.length/96))===0).map(([x,z])=>[x,m.level+5.2,z]);
   let gained=0,lost=0,retained=0,tests=0,examples=[];
   for(let [j,start] of eyes.entries())for(const finish of eyes.slice(j+1)){
    if(Math.hypot(start[0]-finish[0],start[2]-finish[2])<6)continue;
    const before=visible(a,start,finish),after=visible(b,start,finish);
    tests++;
    if(before&&after)retained++;
    else if(before!==after){
     if(after)gained++;else lost++;
     examples.push({start,finish,after});
    }
   }
   return {level:m.level,eyes,tests,retained,gained,lost,priorPct:p.r3(100*(retained+lost)/tests),currentPct:p.r3(100*(retained+gained)/tests),examples};
  });
  console.log(id,results[id].map(r=>[r.tests,r.gained,r.lost,r.priorPct,r.currentPct]));
 }
 a.g.dispose();b.g.dispose();
}
p.save('Paired-sightlines',results);
