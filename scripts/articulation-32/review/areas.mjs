// Run from the articulation worktree. All areas in square feet.
import init from 'manifold-3d';
import fs from 'node:fs';
const api=await init(); api.setup();
const C=api.CrossSection, base='public/architectural-articulation/',dest=base+'production-3.2/v1/review/';
const read=p=>JSON.parse(fs.readFileSync(p+'.json'));
const rules=read(dest+'Rules'),land=read(base+'production-3.2/v1/Landscape'),s=read(dest+'Surfaces');
const shape=r=>r?.length?new C(r,'EvenOdd'):C.square([0,0]),union=a=>a.length?C.union(a):shape([]),area=a=>+a.area().toFixed(3);
const result={},polys=[],sealed=[],outdoors=[];
for(const name of ['Northern','Southern']){
 const get=s=>read(base+'production-3.1/v1/'+name+s),m=get(''),o=get('-organization'),alloc=shape([m.polygon]);
 polys.push(alloc);
 const beds=union(m.landscape.beds.map(b=>shape(b.rings))),amp=shape(o.features.find(v=>v.id==='vertical-walls').rings);
 const envelope=union(o.features.filter(f=>f.id!=='vertical-walls').map(f=>shape(f.rings)));
 sealed.push(envelope);outdoors.push(amp);
 const zone=result[name]={allocation:area(alloc),projected:area(envelope),garden:area(beds),ampGarden:area(beds.intersect(amp)),exterior:area(amp),floors:[],types:[],program:{},regions:[],returns:get('-audit').summary};
 const add=(k,value)=>zone.program[k]=+(value+(zone.program[k]||0)).toFixed(3);
 for(const f of o.floors){
   const {use,level,gross,core,pct,service,reserve,net,shortfall}=f;
   const plate=shape(f.rings),taken=union([shape(f.coreRings),shape(f.serviceRings)]);
   let available=plate.subtract(taken);
   const row={use,level,gross,net,core,pct,shortfall,service,reserve,other:+(gross-core-service-net).toFixed(3)};
   let sum=0;
   for(const r of m.regions.filter(r=>Math.abs(r.level-level)<.04&&!r.suspended&&!r.source.includes('lobby'))){
    const q=shape(r.footprint).intersect(available),v=area(q);
    add(r.sector,v);sum+=v;available=available.subtract(q);
    zone.regions.push({id:r.id,title:r.title,sector:r.sector,level,net:v});
   }
   if(Math.abs(net-sum)>.1)throw Error(name+' '+use+' '+sum+' vs '+net);
   zone.floors.push(row);
 }
 for(const f of o.features){
   const a=rules[name].rules[f.id],rs=m.regions.filter(v=>v.typology===f.id),fl=zone.floors.filter(v=>v.use.includes('gallery')?f.id==='linear-edge-gallery':f.id==='flat-deep-plan-plate');
   const total=k=>rs.reduce((s,r)=>s+r.measured[k],0);
   zone.types.push({id:f.id,title:f.name,territory:+f.territory.toFixed(2),percent:+(100*f.territory/alloc.area()).toFixed(2),original:a.source.footprintAreaFeet2,projection:f.projected,letters:a.population,levels:[...new Set(rs.map(r=>r.level))],gross:fl.reduce((s,r)=>s+r.gross,0),net:fl.reduce((s,r)=>s+r.net,0),enclosedSample:total('enclosed'),coveredOtherSample:total('covered')-total('enclosed'),skySample:total('sky'),use:f.use});
 }
 console.log(name,zone.allocation,zone.projected,zone.garden,zone.program);
}
const strip=shape(land.strip.outline),roads=shape(land.vehicle.outline),rain=union(land.court.rainGardens.map(p=>shape([p]))),buildings=union(sealed);
const surface=key=>s['Stage A / '+key];
const ramps=surface('ramp lane south')+surface('ramp lane north'),banks=Object.values(land.strip.areasFt2).reduce((a,b)=>a+b);
const dry=union([...outdoors,strip,rain]).subtract(roads).subtract(buildings);
result.site={registered:246390,acres:246390/43560,allocated:area(union(polys)),projected:area(buildings),projectionCoverage:100*area(buildings)/246390,outsideProjection:246390-area(buildings),landscapeExcludingPaving:area(dry),roads:area(roads),rain:area(rain),strip:land.strip.areaFt2,banks,ramps,residual:land.strip.areaFt2-banks-ramps,stripRoadOverlap:area(strip.intersect(roads)),crossings:land.vehicle.crossings.map(a=>area(shape([a.ring]))),courtPaving:surface('shared court ground')};
console.log(result.site);
fs.writeFileSync(dest+'Areas.json',JSON.stringify(result,null,2));
