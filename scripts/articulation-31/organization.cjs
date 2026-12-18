const p=require('./base.cjs'),{r3}=p;
async function organize(n){
 const c=await p.context(n),{f}=c,m=p.read(p.out,n),a=p.meshes(p.out,m.file),s=p.surveyMesh(a),raw=c.raw.design.architecture,org=[],N=n==='Northern';
 const union=xs=>xs.length?f.join(xs):f.rings([]);
 const floor=id=>f.rings(raw.planLayers.find(t=>t.name===id).contours);
 const base=floor('street/lower-0/contour floor'),plate=N?floor('boundary-1-ground'):f.rings([]),mezz=N?floor('boundary-1-mezzanine'):f.rings([]);
 const upper=union(['upper-0','upper-0-second'].map(id=>f.clip(floor('street/'+id+'/contour floor'),floor('street/'+id+'/enclosed roof'))));
 const grossByLevel=[['Ground gallery',1.185,base],...(N?[['Ground plate',1.403,plate],['Mezzanine',10.653,mezz]]:[]),['Upper gallery',30.653,upper]];
 const stairs=m.paths.filter(t=>t.kind==='stair').filter((r,i,a)=>a.findIndex(t=>t.name===r.name)===i);
 const items=[],rows=[];
 for(let [use,level,domain] of grossByLevel){
  const rs=m.regions.filter(r=>Math.abs(r.level-level)<.04&&(!r.source.includes('lobby')&&!r.suspended));
  const plates=rs.map(r=>f.rings(r.footprint));
  const lifts=[...m.cores,...m.lift?[m.lift]:[]].filter(l=>l.rings&&l.levels.some(v=>Math.abs(v-level)<.05));
  const lift=union(lifts.map(r=>f.rings(r.rings)));
  const service=union(m.support.modules.filter(r=>r.level===level).map(r=>f.rings(r.rings)));
  const reserve=union(m.support.reserves.filter(r=>r.level===level).map(r=>f.rings(r.rings)));
  const flights=stairs.filter(t=>[t.points[0],t.points.at(-1)].some(pt=>Math.abs(pt[1]-5.2-level)<1.12));
  const flight=union(a.filter(e=>(use.includes('gallery')?e.space==='linear-edge-gallery':/^N0(72|08)$/.test(e.space))&&/tread|switchback landing|stair landing|top sill/.test(e.id)).map(e=>f.project(f.solid(e.mesh))));
  const core=f.clip(domain,f.join([flight,lift])),served=f.cut(f.clip(service,domain),core),un=f.join([core,served]);
  const extra=f.cut(f.clip(reserve,domain),un);
  const net=f.cut(f.clip(domain,union(plates)),un);
  const gross=domain.area(),point=poly=>f.contours(poly);
  let supported=0,clear=0,high=0;
  for(let r of rs){
    const d=p.boundary(r.footprint),pts=r.footprint.flat(),x=pts.map(t=>t[0]),z=pts.map(t=>t[1]);
    let fit=0,sky=0,low=0;
    const maxX=Math.max(...x),maxZ=Math.max(...z);
    for(let i=Math.floor(Math.min(...x));i<=maxX;i+=2)for(let j=Math.floor(Math.min(...z));j<=maxZ;j+=2){
     if(!d.inside(i,j))continue;
     const q=s.floor(i,j,level);if(q.foot==null)continue;
     supported+=4;if(!isFinite(q.height))sky+=4;else if(q.height>=7){fit+=4;clear+=4;if(q.height>=16)high+=4}else low+=4;
    }
    items.push({id:r.id,source:r.source,level,program:r.title,cut:r3(level+3.83),use:'enclosed work or gathering',clearSample:fit,sky,below7:low,modules:m.support.modules.filter(v=>v.space===r.id).map(u=>u.use)});
  }
  rows.push({use,level,gross:r3(gross),lift:r3(f.clip(lift,domain).area()),core:r3(core.area()),service:r3(served.area()),reserve:r3(extra.area()),net:r3(net.area()),shortfall:r3(Math.max(0,.2*gross-core.area())),pct:r3(100*core.area()/gross),rings:point(domain),coreRings:point(core),serviceRings:point(served),reserveRings:point(extra),supported,clear,high});
 }
 const area=f.rings([m.polygon]),features=[],scheduled=[];
 for(let member of raw.provenance.members){
  const t=member.typology;
  const layers=raw.planLayers.filter(q=>q.typology===t);
  let u=t==='linear-edge-gallery'?base:t==='flat-deep-plan-plate'?plate:union(layers.map(q=>f.rings(q.contours)));
  u=f.clip(u,area);scheduled.push(u);
  const caption={'vertical-walls':'Exterior gathering, planting and T4 crown walk','vertical-void-lobby':'Arrival, orientation, open stack field','compressed-sequential-lobby':'Sculpted threshold, no continuous walk assumed','room-within-volume':'Open floor beneath suspended rooms','linear-edge-gallery':'Enclosed work, services and internal stairs','linear-gallery-lobby':'Court axis, public lobby and thresholds','flat-deep-plan-plate':'Continuous studios and support'}[t];
  features.push({id:t,name:member.name,territory:member.territoryAreaFeet2,projected:r3(u.area()),rings:f.contours(u),use:caption});
 }
 const unclaimed=f.cut(area,union(scheduled));
 for(let r of m.regions.filter(r=>r.suspended||r.source.includes('lobby')))items.push({id:r.id,level:r.level,program:r.title,cut:r3(r.level+3.83),use:r.suspended?'Original suspended room only':'Fragmentary threshold, no continuous suite assumed'});
 if(m.arrival)items.push({id:'S-VV',program:'Shared arrival, orientation and bench gathering',level:m.arrival.level,area:m.arrival.area,cut:5.015,use:'Open vertical lobby at street grade'});
 let audit=p.read(p.out,n+'-audit');
 const seen=new Set(),status={};
 for(let t of audit.returns){
  if(seen.has(t.id))throw Error('duplicate '+t.id);seen.add(t.id);
  let use=t.status;
  if(use==='no bounded aperture')use='No paired bearing or insufficient depth. Original detail held for review';
  if(use==='obstructed or too narrow')use='Solid or narrower than infill minimum. No new incision';
  status[use]=(status[use]||0)+1;
 }
 const roof=raw.components.find(r=>r.id==='boundary-1-roof');
 const shell=f.solid(a[0].mesh),roofCheck=roof?{top:p.bounds(roof.mesh).hi[1],relative:p.bounds(roof.mesh).hi[1]-m.datum,missingFt3:f.cut(f.solid(roof.mesh),f.union([shell,...a.filter(e=>e.id.includes('replace missing portions')).map(e=>f.solid(e.mesh))])).volume()}:null;
 const review={status,returns:seen.size,priorPanes:audit.returns.reduce((s,r)=>s+r.existing,0),infill:audit.returns.reduce((s,r)=>s+(r.panes?.length||0),0),roofCheck,removedOverlays:audit.removed.filter(v=>v.includes('walking course')).length,raisedElements:a.filter(e=>/rooflight|clerestory|ceiling integrated/.test(e.id)).map(e=>({id:e.id,b:p.bounds(e.mesh)}))};
 p.save(n+'-organization',{features,items,floors:rows,review,unclaimed:r3(unclaimed.area()),unclaimedRings:f.contours(unclaimed),notes:'Projection includes overhead source geometry. Areas of clipped plan unions are floor-envelope estimates. Room, open garden, transition and irregular lobby fields lack reliable gross enclosure and are excluded. Stairs use projections of actual treads, stair landings and top sills within the measured envelope. Separate service rooms and candidate occupied-bay conversions are outside the core count. Clear samples use 2 ft grid spacing and covered headroom of 7 ft.'});
 console.log(n,rows.map(r=>[r.use,r.gross,r.core,r.pct,r.net,r.service]),features.map(v=>[v.id,v.projected]),review.roofCheck);
 c.dispose();
}
organize(process.argv[2]).catch(e=>{console.error(e.stack?.slice(0,580));process.exitCode=1});
