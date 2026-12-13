const {stations, chains, disk, polygonBox, insidePath} = require('../articulation-source/plan.cjs');
const {stroke} = require('../articulation-campus/layout.cjs');

function terracePlatforms(ctx) {
  const {f,m,emit} = ctx;
  const fields = m.surfaces.filter(s=>s.category==='open performance terrace');
  const groups = [...new Set(fields.map(s=>s.source.slice(0,s.source.lastIndexOf('/'))))];
  const evidence=[];
  for (const field of groups) {
    const parts=fields.filter(s=>s.source.startsWith(field+'/'));
    const seats=parts.filter(s=>!s.source.endsWith('performance platforms')).sort((a,b)=>a.level-b.level);
    const stage=parts.find(s=>s.source.endsWith('performance platforms'));
    const tiers=[], used=[];
    // Work downwards so nested upper contours cannot count as exposed lower platforms.
    // The upper group includes the narrow crown treads and the wider walkable bench beneath.
    const starts=[0,2,4,Math.max(5,seats.length-4)];
    const historicWalk=f.join(m.routeCandidates.filter(r=>r.source.startsWith(field+'/') && r.name.includes('ascent'))
      .map(r=>stroke(f,[r.points.map(p=>[p[0],p[2]])],4.6)));
    const support=f.join(parts.map(s=>f.rings(s.rings)));
    const highest=seats.at(-1).level+.86;
    const reserved=f.join([historicWalk,ctx.obstacles(highest-4,10)]);
    const safe=f.cut(support,reserved);
    const walkable=f.inset(safe,-2.6);
    let spine=[], longest=0;
    // Prefer a simple full-width course through the garden. Use the segmented search
    // below when the source tapers too tightly for a direct longitudinal route.
    for(const island of f.inset(safe,-2.75).decompose().map(f.own).filter(p=>p.area()>16)){
      const rings=f.contours(island),rows=stations(rings,2).flat();
      if(rows.length<2)continue;
      let line;
      try{line=insidePath(rings,rows[0].point(.5),rows.at(-1).point(.5));}catch{continue;}
      const len=line.slice(1).reduce((s,p,i)=>s+Math.hypot(p[0]-line[i][0],p[1]-line[i][1]),0);
      if(len>longest && f.cut(stroke(f,[line],5),support).area()<.01){longest=len;spine=line;}
    }
    const hasDirectCourse=longest>=65;
    for (const island of walkable.decompose().map(f.own).filter(p=>p.area()>16)) {
      if(hasDirectCourse)break;
      const rings=f.contours(island), candidates=stations(rings,2).flat().map(s=>s.point(.5));
      if(candidates.length<2) continue;
      const lines=chains(stations(rings,1),.25,1).map(run=>run.map(s=>s.point(.5)));
      try {lines.push(insidePath(rings,candidates[0],candidates.at(-1)));} catch {}
      for(const line of lines){
        // A small unattached tip may fail the full-width test. Keep each continuous
        // supported run on either side of it, including narrow tapering fields.
        let run=[],len=0;
        for(const point of line){
          if(run.length){
            const prior=run.at(-1), gap=Math.hypot(point[0]-prior[0],point[1]-prior[1]);
            if(gap<.03)continue;
            if(f.cut(stroke(f,[[prior,point]],5),safe).area()>.015){run=[];len=0;}else len+=gap;
          }
          run.push(point);
          if(len>longest){longest=len;spine=run.slice();}
        }
      }
    }
    const promenade=spine.length?stroke(f,[spine],5):f.join([]);
    const mainRec={id:m.name[0]+'-'+field.split('/')[1]+'-T4',source:field,sector:'landscape'};
    const flightPlans=[], topWalk=[];
    if(spine.length){
      const {boundary}=require('../articulation-height-review.cjs');
      const sources=seats.map(s=>({level:s.level,domain:boundary(s.rings)}));
      const cutDepth = Math.min(15,longest*.22);
      const ends=[spine[0],spine.at(-1)].map(p=>Math.max(seats[0].level,...sources.filter(s=>s.domain.inside(...p)).map(s=>s.level)));
      let progress=0;
      for(let j=1;j<spine.length;j++){
        const a=spine[j-1],b=spine[j],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
        const count=Math.ceil(len/.95);
        for(let k=0;k<count;k++){
          const start=[a[0]+dx*k/count,a[1]+dz*k/count],end=[a[0]+dx*(k+1)/count,a[1]+dz*(k+1)/count];
          const t=progress+len*(k+.5)/count;
          const rise=(at,base)=>Math.min(highest,base+.48*Math.ceil((highest-base)*at/cutDepth/.48));
          const top=Math.min(rise(t,ends[0]),rise(longest-t,ends[1]));
          const plan=f.clip(promenade,stroke(f,[[start,end]],5));
          if(top<highest-.02) {
            flightPlans.push(plan);ctx.excavate(plan,top+.035,8,mainRec.id);
          } else topWalk.push(start,end);
          emit(mainRec,'continuous promenade and terminal stair '+j+'-'+k,'walk',plan,
            seats[0].level-.04,top-seats[0].level+.04,'reconstructed');
          if(top>=highest-.02 && k%3===0) {
            const side=[-dz/len*2.35,dx/len*2.35];
            for(const dir of [-1,1]){
              const edge=[start,end].map(p=>p.map((v,i)=>v+dir*side[i]));
              if(!k || k+3>=count)emit(mainRec,'guard post '+j+'-'+k+'-'+dir,'guard',disk(f,edge[0],.12),top,3.5);
            }
          }
        }
        progress+=len;
      }
      for(let j=1;j<spine.length;j++) {
        const a=spine[j-1],b=spine[j],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
        for(const dir of [-1,1]){
          const edge=[a,b].map(p=>[p[0]-dir*dz/len*2.35,p[1]+dir*dx/len*2.35]);
          const rail=f.cut(stroke(f,[edge],.12),f.join(flightPlans));
          emit(mainRec,'promenade guard '+j+'-'+dir,'guard',rail,highest+3.36,.14);
        }
      }
    }
    for(let i=3;i>=0;i--) {
      const group=seats.slice(starts[i],starts[i+1]??seats.length);
      const level=group.at(-1).level, higher=f.join(used);
      const partsWithPlans=group.map(s=>({s,p:f.rings(s.rings)}));
      if(i===0 && stage) partsWithPlans.push({s:stage,p:f.rings(stage.rings)});
      const gross=f.join(partsWithPlans.map(a=>a.p)), visible=f.cut(gross,higher);
      used.push(gross);
      const platform=f.cut(visible,f.join([historicWalk,promenade]));
      const runs=chains(stations(f.contours(platform),1.5),3.6,1.5);
      const path=i===3 && topWalk.length?topWalk:(runs[0]?.map(s=>s.point(.5))??[]);
      const lane=path.length?f.clip(platform,stroke(f,[path],i===3?5:4)):f.join([]);
      const rec={id:m.name[0]+'-'+field.split('/')[1]+'-T'+(i+1),source:group.map(s=>s.source).join(' + '),
        title:['Seating garden','Garden rooms and gathering','Overlook garden','Upper promenade'][i],
        level,sector:'landscape',beds:[],cameras:[]};
      const soilBase=i===3?f.join([]):f.cut(f.inset(platform,-.85),f.join([f.inset(lane,.8),ctx.obstacles(level,7)]));
      // Retain large polygonal garden islands. The performance platform is a separate surveyed outline.
      let bed=f.join([]);
      if(!soilBase.isEmpty()) {
        let desired;
        if(i===0 && stage) desired=f.clip(soilBase,f.rings(stage.rings));
        else desired=f.inset(soilBase,-.68);
        if(desired.area()<20) desired=f.inset(soilBase,-.36);
        bed=f.join(desired.decompose().map(f.own).filter(p=>p.area()>=14));
      }
      for(const {s,p} of partsWithPlans){
        const piece=f.clip(platform,p), fill=level-s.level;
        if(fill>.008) emit(rec,'bearing infill '+s.source,'wall',piece,s.level-.015,fill+.015);
      }
      const soil=f.inset(bed,-.24);
      // A raised structural topping creates a recessed bed without cutting the saved supporting platform.
      const terraceTop=level+.86;
      emit(rec,'waterproof structural topping','floor',f.cut(platform,bed),level-.025,.885);
      emit(rec,'bed lining and root barrier','membrane',bed,level-.02,.08);
      emit(rec,'drained growing medium','soil',soil,level+.12,.55);
      emit(rec,'perforated drainage course','clay',soil,level+.06,.065);
      emit(rec,'integrated retaining edge','wall',f.cut(bed,soil),level+.04,.82);
      emit(rec,'low planting','groundcover',f.inset(soil,-.12),level+.67,.21);
      emit(rec,'pedestrian paving','walk',lane,terraceTop,.035);
      for(const [j,part] of soil.decompose().map(f.own).entries()) {
        const rows=stations(f.contours(part),2).flat().sort((a,b)=>b.w-a.w);
        const row=rows[0]; if(!row)continue;
        const point=row.point(.5);
        if(part.area()>24)emit(rec,'shrubs '+j,'groundcover',f.clip(part,disk(f,point,Math.min(row.w*.3,2.7))),level+.79,1.45);
        if(part.area()>55 && row.w>3.4) {
          const height=Math.min(9.2,4.6+Math.sqrt(part.area())*.13);
          emit(rec,'canopy trunk '+j,'timber',disk(f,point,.28),level+.75,height);
          for(let k=0;k<3;k++) {
            const r=[2.1,2.85,1.95][k], base=level+height-.65+k*.72;
            emit(rec,'canopy '+j+'-'+k,'groundcover',disk(f,point,r,10),base,.76);
          }
        }
        rec.beds.push({area:part.area(),rings:f.contours(part),substrateFeet:.55});
      }
      const seatsDrawn=[];
      for(const [j,run] of runs.slice(0,3).entries()){
        for(let k=2;k<run.length-2;k+=13){
          const s=run[k], p=s.point(.83);
          const seat=f.cut(f.clip(platform,polygonBox(f,s.ax,s.u,s.lo+s.w*.83,4.5,1.5)),f.join([lane,bed]));
          if(seat.area()<2.4) continue;
          emit(rec,'bench base '+j+'-'+k,'clay',f.inset(seat,-.16),terraceTop,.98);
          emit(rec,'timber seat '+j+'-'+k,'ash',seat,terraceTop+.98,.33);
          seatsDrawn.push(f.contours(seat));
        }
      }
      if(path.length>1) {
        const eye=path[Math.floor(path.length*.25)], target=path[Math.min(path.length-1,Math.floor(path.length*.25)+6)];
        rec.cameras.push({eye:[eye[0],terraceTop+5.2,eye[1]],at:[target[0],terraceTop+4,target[1]]});
      }
      ctx.gardens.push(rec);
      const topLane=i===3 && topWalk.length?f.cut(promenade,f.join(flightPlans)):lane;
      const drawn=i===3?f.join([platform,topLane]):platform;
      tiers.unshift({id:rec.id,title:rec.title,level:terraceTop,source:rec.source,rings:f.contours(drawn),area:drawn.area(),
        beds:rec.beds,paving:f.contours(topLane),walk:path,seats:seatsDrawn,
        existingStairs:f.contours(f.join([f.clip(visible,historicWalk),...(i===3?flightPlans:[])]))});
    }
    evidence.push({field,tiers,centralPlatform:stage?.rings??[]});
  }
  return evidence;
}
module.exports={terracePlatforms};
