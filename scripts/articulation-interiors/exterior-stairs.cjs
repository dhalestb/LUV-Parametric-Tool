const {insidePath}=require('../articulation-source/plan.cjs');
const {stroke}=require('../articulation-campus/layout.cjs');
const {boundary}=require('../articulation-height-review.cjs');
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function plan(f,m,deckData){
  const garden=m.surfaces.filter(s=>s.category==='open performance terrace');
  const field=f.join(garden.map(s=>f.rings(s.rings)));
  const deck=f.rings(deckData.deck);
  const pad=f.inset(deck,-2.4),full=f.join([field,deck]);
  const gardenCore=f.inset(field,-2.45), rings=f.contours(gardenCore),domain=boundary(rings);
  const cap=f.join(m.bands.filter(b=>m.datum+b.cap>deckData.deckLevel+4).map(b=>f.rings(b.contours)));
  const exits=[];
  for(const contour of f.contours(pad))for(let i=0;i<contour.length;i++){
    const a=contour[i],b=contour[(i+1)%contour.length],len=dist(a,b),count=Math.ceil(len/5);
    for(let j=0;j<count;j++){
      const d=a.map((v,k)=>v+(b[k]-v)*j/count);
      for(let k=0;k<12;k++){
        const angle=Math.PI*k/6,dir=[Math.cos(angle),Math.sin(angle)],g=d.map((v,k)=>v+dir[k]*7);
        if(!domain.inside(...g))continue;
        const landing=stroke(f,[[g,d]],4.35);
        if(f.cut(landing,full).area()>16 || f.cut(landing,cap).area()>.01)continue;
        exits.push({g,d});break;
      }
    }
  }
  const result=[];
  const {read,out}=require('./project.cjs'),path=require('node:path');
  const surveyed=read(path.join(out,'../v1'),m.name+'-measure').routes;
  const gardenRoutes=surveyed.filter(r=>r.complete && (r.name.endsWith('garden ascent')||r.name.startsWith('E ·')));
  const historic=gardenRoutes.flatMap(r=>r.points);
  for(const ascent of m.routeCandidates.filter(r=>r.name.includes('garden ascent'))){
    const options=[];
    const bearing=gardenRoutes.find(r=>r.name===ascent.name)?.points??ascent.points;
    for(const end of bearing.filter((p,i)=>i===0 || i===bearing.length-1 || i%Math.max(1,Math.floor(bearing.length/10))===0)) {
      const s=[end[0],end[2]],endHeight=deckData.deckLevel,h=end[1]-5.2;
      const required=(endHeight-h)*1.95+18;
      for(const e of exits.map(e=>({...e,span:dist(s,e.g)})).filter(e=>e.span>required*.75 && e.span<200)
          .sort((a,b)=>Math.abs(a.span-required)-Math.abs(b.span-required)).slice(0,25)){
        let xy;
        try{xy=insidePath(rings,s,e.g);}catch{continue;}
        const length=xy.slice(1).reduce((sum,p,i)=>sum+dist(p,xy[i]),0);
        if(length<required || length>260)continue;
        const bearing=stroke(f,[xy],4.35);
        if(f.cut(bearing,field).area()>2)continue;
        const last=xy.at(-1);
        // The last approach is level before crossing above the original lower facade.
        const at=d=>{let sum=0;for(let i=1;i<xy.length;i++){const l=dist(xy[i-1],xy[i]);if(sum+l>=d)return xy[i].map((v,k)=>xy[i-1][k]+(v-xy[i-1][k])*(d-sum)/Math.max(.001,l));sum+=l;}return last;};
        const risers=Math.ceil((endHeight-h)/.5), levels=[[s[0],h+5.2,s[1]]];
        let cursor=4.5;
        const run=(length-18.5)/risers;
        for(let i=0;i<=risers;i++){
          const step=h+(endHeight-h)*i/risers,p=at(cursor);
          levels.push([p[0],step+5.2,p[1]]);
          if(i===Math.round(risers/3)||i===Math.round(2*risers/3)){cursor+=5;const l=at(cursor);levels.push([l[0],step+5.2,l[1]]);}
          cursor+=run;
        }
        levels.push([last[0],endHeight+5.2,last[1]],[e.d[0],endHeight+5.2,e.d[1]]);
        const upper=levels.filter(p=>p[1]-5.2+4>m.datum+20);
        if(upper.length>1&&f.cut(stroke(f,[upper.map(p=>[p[0],p[2]])],4.35),cap).area()>.1)continue;
        const conflicts=levels.reduce((sum,p)=>sum+Number(historic.some(q=>p[1]>q[1]+.59&&p[1]<q[1]+8&&Math.hypot(p[0]-q[0],p[2]-q[2])<4.1)),0);
        options.push({source:ascent.source,space:'vertical-walls',name:ascent.name+' · exterior gallery stair',kind:'walk',
          points:levels, risers, width:4.35, length,landings:2,conflicts});
      }
    }
    const best=options.sort((a,b)=>a.conflicts-b.conflicts || a.length-b.length)[0];
    if(best)result.push(best);
  }
  return result;
}
module.exports={plan};
