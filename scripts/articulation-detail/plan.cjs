const {profile}=require('../articulation-campus/layout.cjs');
const {stations}=require('../articulation-source/plan.cjs');
const {axes,keepPaths,boundary,surveyMesh,r3}=require('./project.cjs');
const {furniture}=require('./kit.cjs');
const T=require('three');
const {scan,chooseCamera}=require('../articulation-interiors/survey.cjs');
const key={technology:'tech',manufacturing:'shop',biotech:'bio'};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mean=a=>a.reduce((x,y)=>x+y,0)/Math.max(1,a.length);
// Compare physical checks only. These are independent of the registered grades.
function probe(scene,r,focus){
  const pitch=r.scheduledFt2<160?1:2, grid=new Map(),cells=[],dirs=[[1,0],[-1,0],[0,1],[0,-1]];
  const domain=boundary(r.footprint),pts=r.footprint.flat(), xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]);
  const hi=Math.max(...xs),end=Math.max(...zs),z0=Math.ceil(Math.min(...zs))+.27;
  const body=new T.Box3();
  for(let x=Math.ceil(Math.min(...xs))+.19;x<hi;x+=pitch)for(let z=z0;z<end;z+=pitch){
    if(!domain.inside(x,z))continue;
    const {foot,height}=scene.floor(x,z,r.level);if(foot==null||height<6.7)continue;
    body.min.set(x-.77,foot+.24,z-.77);body.max.set(x+.77,foot+6.65,z+.77);
    if(scene.tree.shapecast({intersectsBounds:b=>body.intersectsBox(b),intersectsTriangle:t=>body.intersectsTriangle(t)}))continue;
    const cell={x,z,eye:[x,foot+5.2,z],height};
    grid.set(Math.round(x)+','+Math.round(z),cell);cells.push(cell);
  }
  const lookup=(c,i,j)=>grid.get(Math.round(c.x+i*pitch)+','+Math.round(c.z+j*pitch));
  for(const c of cells){
    c.adj=dirs.map(([i,j])=>lookup(c,i,j)).filter(Boolean);
    c.broad=c.height>=7.5;
    outer:for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)if((lookup(c,i,j)?.height??0)<7.5){c.broad=false;break outer;}
  }
  function largest(valid){
    const seen=new Set();let best=[];
    for(const c of cells){
      if(!valid(c)||seen.has(c))continue;
      const run=[c];seen.add(c);
      for(const a of run)for(const b of a.adj)if(valid(b)&&!seen.has(b)){seen.add(b);run.push(b);}
      if(run.length>best.length)best=run;
    }
    return best;
  }
  const group=largest(()=>true),wide=largest(c=>c.broad);
  const sights=group.filter((_,i)=>i%Math.max(1,Math.ceil(group.length/96))===0).flatMap(c=>Array.from({length:8},(_,j)=>{
    const a=j*Math.PI/4;return scene.view(c.eye,[Math.cos(a),0,Math.sin(a)],50)?.distance??50;
  }));
  const area=pitch*pitch;
  return {pitch,clearFt2:cells.length*area,continuousFt2:group.length*area,
    broadCoreFt2:wide.length*area,openCoreFt3:r3(wide.reduce((s,c)=>s+Math.min(c.height,60)*area,0)),
    meanSightFt:r3(mean(sights)),highFt2:cells.filter(c=>c.height>=16&&isFinite(c.height)).length*area,
    skyFt2:cells.filter(c=>!isFinite(c.height)).length*area,
    nearHubFt2:group.filter(c=>dist([c.x,c.z],focus)<12).length*area};
}
function alternatives(ctx,shell,r){
  const {f,reservations,m,t}=ctx, priorities=profile[key[r.sector]??r.sector];
  const full=f.rings(r.footprint);
  const scope=t.gallery.scopes.find(a=>a.floorId===r.source);
  const mask=f.join([keepPaths(f,reservations,r.level,8,4.3),...m.cores.filter(c=>c.area).map(c=>f.inset(f.rings(c.rings),2.3)),
    ...(m.lift?[f.rings(m.lift.landing),f.rings(m.lift.rings)]:[])]);
  const work=f.cut(f.inset(scope?f.clip(full,f.rings(scope.inside)):full,-.19),mask);
  const rows=stations(r.footprint,2).flat(),a=rows[0]?.angle??0;
  const pts=r.footprint.flat(),center=[0,1].map(i=>mean(pts.map(p=>p[i])));
  const focus=rows.sort((x,y)=>dist(x.point(.5),center)-dist(y.point(.5),center))[0]?.point(.5)??center;
  const baseline=probe(shell,r,focus);
  const layouts=['perimeter','alternating','gathering'].map((rule,j)=>{
    const angle=a+(j===1?Math.PI/2:0),axis=axes(...center,angle);
    const range=pts.map(p=>axis.local(...p)),us=range.map(p=>p[0]),vs=range.map(p=>p[1]);
    const candidates=[],box=new T.Box3();
    const inside=boundary(f.contours(work));
    const larger=['biotech','finance'].includes(r.sector);
    const dims=larger?[10.4,10.8]:[9.6,8.3];
    const test=(u,v,w,d)=>{
      const corners=[],samples=[];
      for(const i of [-1,0,1])for(const k of [-1,0,1]){
        const p=axis.world(u+i*w/2,v+k*d/2);
        if(!inside.inside(...p))return false;
        if(i&&k)corners.push(p);samples.push(p);
      }
      const ring=[corners[0],corners[1],corners[3],corners[2]];
      if(f.cut(f.rings([ring]),work).area()>.001)return false;
      for(const [x,z] of samples){
        const s=shell.floor(x,z,r.level);if(s.foot==null||s.height<Math.min(r.clearHeight-.15,7.1))return false;
      }
      box.min.set(Math.min(...corners.map(p=>p[0])),r.level+.16,Math.min(...corners.map(p=>p[1])));
      box.max.set(Math.max(...corners.map(p=>p[0])),r.level+Math.min(7.6,r.clearHeight-.25),Math.max(...corners.map(p=>p[1])));
      const obb=new T.Box3(new T.Vector3(-w/2,box.min.y,-d/2),new T.Vector3(w/2,box.max.y,d/2));
      const mat=new T.Matrix4().makeRotationY(-angle).setPosition(...[axis.world(u,v)[0],0,axis.world(u,v)[1]]);
      return !shell.tree.intersectsBox(obb,mat);
    };
    for(const [w,d,small] of [[...dims,false],[4,3.65,true]]){
      if(small&&candidates.length>0)break;
      const step=small?1.15:2.5;
      for(let u=Math.min(...us)+w/2+.22+j*.15;u<Math.max(...us)-w/2;u+=step)
        for(let v=Math.min(...vs)+d/2+.24;v<Math.max(...vs)-d/2;v+=step){
          if(!test(u,v,w,d))continue;
          const point=axis.world(u,v),distHub=dist(point,focus);
          candidates.push({point,u,v,w,d,angle:angle+(v<0?Math.PI:0),kind:small?'perch':'studio',priority:j===2?-distHub:j===0?Math.abs(v):Math.abs(u)+.25*Math.abs(v)});
        }
    }
    const bays=[];
    for(const b of candidates.sort((a,b)=>b.priority-a.priority)){
      const gap=1.8+.49*priorities[2]+(j===0?.6:0);
      if(bays.some(c=>Math.abs(b.u-c.u)<b.w+gap&&Math.abs(b.v-c.v)<b.d+gap))continue;
      if(!bays.length&&j===2&&b.kind!=='perch'&&candidates.length>10)b.kind='forum';
      bays.push(b);
      if(bays.length>=Math.max(1,Math.round(r.scheduledFt2/(178+priorities[0]*37))))break;
    }
    const pieces=[]; bays.forEach((b,i)=>furniture(pieces,r,b,i));
    const sample=pieces.length?surveyMesh([...ctx.local,...pieces]):null;
    const physical=sample?probe(sample,r,focus):baseline;sample?.g.dispose();
    const ratio=(v,b)=>b?Math.min(1,v/b):0;
    const factors=[ratio(physical.openCoreFt3,baseline.openCoreFt3),ratio(physical.meanSightFt,baseline.meanSightFt),
      ratio(physical.continuousFt2,baseline.continuousFt2),ratio(physical.highFt2,baseline.highFt2),
      ratio(physical.nearHubFt2,baseline.nearHubFt2)];
    return {rule,physical,factors,points:r3(mean(factors.map((v,k)=>priorities[k]*v))),bays,pieces};
  });
  const max=Math.max(...layouts.map(l=>l.bays.length));
  const chosen=layouts.filter(l=>l.bays.length>=max*.72).sort((a,b)=>b.points-a.points||b.bays.length-a.bays.length)[0];
  return {pieces:chosen.pieces,record:{id:r.id,sector:r.sector,source:r.source,priorities,focus,baseline,
    layouts:layouts.map(({pieces,...l})=>l),selected:chosen.rule,bays:chosen.bays,centralized:'pending'}};
}
function develop(ctx,items){
  const {m}=ctx,plans=[],pieceList=[];
  const indexed=items.map(e=>[e,new T.Box3().setFromArray(e.mesh.positions)]);
  for(const r of m.regions){
    const box=new T.Box3().setFromPoints(r.footprint.flat().map(([x,z])=>new T.Vector3(x,r.level,z))).expandByScalar(62);
    ctx.local=indexed.filter(([,b])=>b.intersectsBox(box)).map(([e])=>e);
    const shell=surveyMesh(ctx.local),{pieces,record}=alternatives(ctx,shell,r);shell.g.dispose();
    plans.push(record);pieceList.push(...pieces);
    console.log(r.id,record.selected,record.bays.length,record.bays[0]?.kind,record.baseline.clearFt2);
  }
  return {plans,pieceList};
}
function measure(scene,r,plan){
  const {stats,spots}=scan(scene,r,r.suspended?.5:2);
  const eye=chooseCamera(scene,r,spots);
  let camera=eye,best=-Infinity;
  for(const b of plan.bays){
    for(const c of spots){
      const d=dist([c[0],c[2]],b.point);if(d<3.5||d>21)continue;
      const at=[b.point[0],r.level+2.85,b.point[1]],dir=c.map((v,i)=>at[i]-v);
      const v=scene.view(c,dir,d);
      if(v&&v.distance<d-2.6)continue;
      const clear=Math.min(...[0,1,2,3].map(j=>scene.view(c,[Math.cos(j*Math.PI/2),0,Math.sin(j*Math.PI/2)],2)?.distance??2));
      const score=clear-Math.abs(d-10)*.22;
      if(clear>.85&&score>best){best=score;camera={eye:c,at};}
    }
  }
  return {...r,bays:plan.bays.length,cameras:undefined,measured:stats,camera,furnished:probe(scene,r,plan.focus)};
}
module.exports={develop,measure};
