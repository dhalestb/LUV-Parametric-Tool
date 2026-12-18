import init from 'manifold-3d';
import p from '../../articulation-31/base.cjs';
const api=await init();api.setup();
const C=api.CrossSection,shape=a=>!a.length?C.square([0,0]):new C(a,'EvenOdd'),join=a=>a.length?C.union(a):shape([]),area=s=>+s.area().toFixed(3);
const out='public/architectural-articulation/production-3.2/v1/b1',load=n=>p.read(p.out,n),access=p.read(out,'Access'),rows=[];
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),near=(a,g)=>Math.min(1000,...g.map(b=>distance(a,b)));
const rect=(x,z,w,h)=>[[x-w/2,z-h/2],[x+w/2,z-h/2],[x+w/2,z+h/2],[x-w/2,z+h/2]];
function ribbon(path){
 return join(path.slice(1).map(([x,z],i)=>{
  const [u,v]=path[i],a=Math.atan2(z-v,x-u);
  return C.square([Math.hypot(x-u,z-v)+.01,3],true).rotate(a*180/Math.PI).translate([(x+u)/2,(z+v)/2])
 }))
}
for(const name of ['Northern','Southern']){
 const m=load(name),a=access[name],sc=p.surveyMesh(p.meshes(p.out,m.file));
 const protectedFields=join((name==='Northern'?['N072','N008']:['S015']).flatMap(id=>load(id).study.field.map(r=>shape([r]))));
 const series=load(name+'-organization').floors.map((f,i)=>{
  let domain=shape(f.rings),core=shape(f.coreRings),support=shape(f.serviceRings);
  const rooms=m.regions.filter(r=>Math.abs(r.level-f.level)<.04&&!r.source.includes('lobby')&&!r.suspended);
  let free=domain.subtract(core).subtract(support);
  const pr=rooms.map(r=>{let poly=shape(r.footprint).intersect(free);free=free.subtract(poly);return {id:r.id,poly}});
  const program=join(pr.map(r=>r.poly)),samples=a.samples.filter(s=>rooms.some(q=>q.id===s.room));
  const paths=samples.map(t=>join((t.partials||t.options).map(x=>ribbon(x.path)))),flow=join(paths).intersect(domain).subtract(core).subtract(support);
  const circulation=flow.subtract(program),left=free.subtract(circulation);
  const row={name,code:name[0]+(i+1),...f,net:area(program),circulation:area(circulation),insideNet:area(flow.intersect(program)),remaining:area(left),flow:flow.toPolygons(),program:program.toPolygons(),options:{}};
  if(Math.abs(row.net+row.circulation+row.remaining+f.service+f.core-f.gross)>.05)throw Error('floor balance');
  rows.push(row);
  const orientation=name==='Southern'?-56:f.use.includes('gallery')?9:-14;
  return {row,domain,core,support,program,pr,samples,paths,flow,orientation}
 });
 for(const [lower,upper] of name==='Northern'?[[0,3],[1,2]]:[[0,1]]){
  const bot=series[lower],top=series[upper],pair=[bot,top];
  const stairs=a.stairs.filter(k=>k.level===top.row.level).flatMap(s=>[s.lower,s.upper]);
  for(const option of ['A','B']){
   const chosen=[];
   for(const tier of [top,bot]){
    const both=tier===top,levels=both?pair:[bot],need=tier.row.gross*.2-tier.row.core;
    let allowed=option==='B'?tier.domain.subtract(protectedFields):tier.domain;
    for(const t of levels)allowed=allowed.intersect(t.domain).subtract(t.core).subtract(t.support);
    let used=join(chosen.map(x=>x.poly));
    const [x,z]=allowed.bounds().min,[u,v]=allowed.bounds().max;
    const border=p.boundary(allowed.toPolygons());
    const gaps=pair.flatMap(t=>t.samples.filter(s=>!s.options.length||s.options[0].travel>100).map(s=>s.bay));
    const pool=[];
    for(let i=Math.ceil(x);i<u;i+=3)for(let j=Math.ceil(z);j<v;j+=3){
     if(!border.inside(i,j))continue;
     const c=[i,j];
     for(let ang of [tier.orientation,tier.orientation+90])for(let [w,h] of [[12,18],[10,14],[8,10]]){
      const poly=C.square([w,h],true).rotate(ang).translate(c);
      if(area(poly.subtract(allowed))>.001){poly.delete();continue}
      const impact=levels.reduce((a,t)=>a+area(poly.intersect(t.flow)),0);
      const loss=levels.reduce((a,t)=>a+area(poly.intersect(t.program)),0);
      const score=option==='A'?near(c,stairs)+impact*.9+loss*.025:near(c,gaps)*.5-near(c,stairs)*.4+impact*3+loss*.07;
      pool.push({c,w,h,ang,poly,score:score-.13*w*h});
     }
    }
    pool.sort((a,b)=>a.score-b.score);
    let count=0;
    for(let f of pool){
     if(area(used)>=need)break;
     if(area(f.poly.intersect(used))>.001)continue;
     if((area(used)+f.w*f.h+tier.row.core)/tier.row.gross>.30)continue;
     if(option==='B'&&chosen.some(v=>distance(f.c,v.c)<18)&&count<2)continue;
     chosen.push({...f,both});used=used.add(f.poly);count++;
    }
   }
   for(const t of pair){
    const f=t.row,pods=chosen.filter(o=>t===bot||o.both),extra=join(pods.map(k=>k.poly));
    let tall=0,sky=0,bearing=0,short=0;
    for(const k of pods){
     const a=k.ang*Math.PI/180;
     for(let i=1;i<k.w;i+=2)for(let j=1;j<k.h;j+=2){
      const [x,z]=p.axes(...k.c,a).world(i-k.w/2,j-k.h/2);
      const q=sc.floor(x,z,f.level);
      if(q.foot==null)continue;
      bearing+=4;if(q.height>=16)tall+=4;if(q.height<7)short+=4;
      if(q.height>=7&&[0,1,2,3].some(n=>!sc.view([x,q.foot+5,z],[Math.cos(n*Math.PI/2),.45,Math.sin(n*Math.PI/2)],35)))sky+=4;
     }
    }
    const affected=t.paths.map(g=>area(g.intersect(extra))>.01);
    f.options[option]={pods:pods.map(({poly,...k})=>({...k,ring:poly.toPolygons()[0]})),added:area(extra),pct:100*(area(extra)+f.core)/f.gross,netLost:area(extra.intersect(t.program)),byRoom:t.pr.map(q=>[q.id,area(q.poly.intersect(extra))]),flowLost:area(extra.intersect(t.flow)),routesTouched:affected.filter(Boolean).length,unaffectedPairs:t.samples.filter((s,i)=>!affected[i]&&s.pairs.some(v=>v.screen)).length,bearing,tall,sky,short};
    console.log(f.code,f.use,option,f.options[option].pct.toFixed(1),pods.length,f.options[option].netLost,f.options[option].routesTouched)
   }
  }
 }
 sc.g.dispose()
}
p.fs.writeFileSync(out+'/Floors.json',JSON.stringify(rows))
