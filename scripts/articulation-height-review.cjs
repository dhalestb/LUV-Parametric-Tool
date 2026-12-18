// Read-only inspection of the saved Rule B mesh. Uses the same feet, local origin,
// Miami map and region intersection as Polygon-Driven Architecture.
require('./ts-test-register.cjs');
const fs = require('node:fs');
const path = require('node:path');
const {gunzipSync} = require('node:zlib');
const {createHash} = require('node:crypto');
const {siteHeightBands} = require('../src/components/polygonExperiment/compositionHeights.ts');
const map = require('../src/components/polygonExperiment/miami-height-regions.json');
const root = path.join(__dirname, '..');
const hash = value => createHash('sha256').update(value).digest('hex');
const planTolerance = 0.002, heightTolerance = 0.02, grid = 16;
const cross = (x,z,u,v) => x*v-z*u;
const cell = v => Math.floor(v/grid);

// Test vertices, triangle-edge / contour crossings, and contour vertices inside
// triangles. These are the possible extrema of the interpolated height inside
// any polygon fragment, including disconnected contours and holes.
function boundary(rings) {
  const rows=new Map(), tiles=new Map();
  function add(index,key,line){if(!index.has(key))index.set(key,[]);index.get(key).push(line);}
  for(const ring of rings)ring.forEach(([x,z],i)=>{
    const [u,v]=ring[(i+1)%ring.length],line={x,z,u,v};
    for(let k=cell(Math.min(z,v));k<=cell(Math.max(z,v));k++){
      add(rows,k,line);
      for(let j=cell(Math.min(x,u));j<=cell(Math.max(x,u));j++)add(tiles,j+','+k,line);
    }
  });
  return {
    inside(x,z){let inside=false;for(const e of rows.get(cell(z))??[]){
      if((e.z>z)!==(e.v>z)&&x<e.x+(z-e.z)*(e.u-e.x)/(e.v-e.z))inside=!inside;
    }return inside;},
    edges(x0,z0,x1,z1){let found;
      for(let j=cell(x0);j<=cell(x1);j++)for(let k=cell(z0);k<=cell(z1);k++){
        const es=tiles.get(j+','+k);if(es){found??=new Set();for(const e of es)found.add(e);}
      }return found;}
  };
}
function assess(mesh, domain, cap, datum) {
  const p=mesh.positions,ix=mesh.indices,inside=new Uint8Array(p.length/3);
  let max=-Infinity,at=null,vertexCount=0,highVertices=0,faces=0,highFaces=0;
  const violations=[];
  function top(x,y,z){const h=y-datum;if(h>max){max=h;at=[x,y,z];}}
  for(let i=0;i<p.length;i+=3)if(domain.inside(p[i],p[i+2])){
    inside[i/3]=1;vertexCount++;top(p[i],p[i+1],p[i+2]);if(p[i+1]-datum>cap+heightTolerance)highVertices++;
  }
  for(let i=0;i<ix.length;i+=3){
    const a=3*ix[i],b=3*ix[i+1],c=3*ix[i+2];
    const ax=p[a],az=p[a+2],bx=p[b],bz=p[b+2],cx=p[c],cz=p[c+2];
    const membership=inside[a/3]+inside[b/3]+inside[c/3];
    let high=-Infinity,witness;
    const hit=(x,y,z)=>{if(y>high){high=y;witness=[x,y,z];}};
    if(inside[a/3])hit(ax,p[a+1],az);if(inside[b/3])hit(bx,p[b+1],bz);if(inside[c/3])hit(cx,p[c+1],cz);
    // If all corners belong, no interpolated point can exceed their highest.
    if(membership!==3){
      const edges=domain.edges(Math.min(ax,bx,cx),Math.min(az,bz,cz),Math.max(ax,bx,cx),Math.max(az,bz,cz));
      const det=cross(bx-ax,bz-az,cx-ax,cz-az);
      if(edges)for(const e of edges){
        for(const [s,t] of [[a,b],[b,c],[c,a]]){
          const dx=p[t]-p[s],dz=p[t+2]-p[s+2],du=e.u-e.x,dv=e.v-e.z,den=cross(dx,dz,du,dv);
          if(Math.abs(den)<1e-12)continue;
          const u=cross(e.x-p[s],e.z-p[s+2],du,dv)/den,v=cross(e.x-p[s],e.z-p[s+2],dx,dz)/den;
          if(u>=0&&u<=1&&v>=0&&v<=1)hit(p[s]+u*dx,p[s+1]+u*(p[t+1]-p[s+1]),p[s+2]+u*dz);
        }
        if(Math.abs(det)>1e-12){const u=cross(e.x-ax,e.z-az,cx-ax,cz-az)/det,v=cross(bx-ax,bz-az,e.x-ax,e.z-az)/det;
          if(u>=0&&v>=0&&u+v<=1)hit(e.x,p[a+1]+u*(p[b+1]-p[a+1])+v*(p[c+1]-p[a+1]),e.z);}
      }
    }
    if(witness){faces++;top(...witness);if(high-datum>cap+heightTolerance){highFaces++;
      violations.push({face:i/3,point:witness});}}
  }
  return {vertices:vertexCount,faces,max:Number.isFinite(max)?max:null,at,allowance:Number.isFinite(cap)&&at?cap-max:null,highVertices,highFaces,violations};
}
async function run(){
  const api=await require('manifold-3d/manifold.js').default();api.setup();
  const results=[];
  for(const short of ['5012c4a1','9071c4ff']){
    const raw=fs.readFileSync(path.join(root,'public/approved-miami-clusters',short+'.json.gz'));
    const {orientation:o,design:{architecture:a}}=JSON.parse(gunzipSync(raw));
    const s=o.site,z=s.zones.find(v=>v.id===o.zoneId), controls=JSON.parse(o.provenance.territorySignature).controls;
    if(o.provenance.heightPolicy!=='Miami road and water surfaces'||[...z.holes,...s.exclusions,...s.reservedAreas,...s.corridors,...controls.reserved].length)throw Error('Unsupported saved source configuration');
    const owned=[],own=v=>(owned.push(v),v);
    try{
      const mid=axis=>(Math.min(...z.polygon.map(v=>v[axis]))+Math.max(...z.polygon.map(v=>v[axis])))/2;
      const origin=[mid(0),mid(1)],local=z.polygon.map(([x,y])=>[x-origin[0],y-origin[1]]);
      const signed=local.reduce((t,p,i)=>t+cross(...p,...local[(i+1)%local.length]),0);
      const permitted=own(new api.CrossSection([signed<0?local.reverse():local],'NonZero'));
      const env=siteHeightBands(api,s,z,null,permitted,origin,own);
      if(Math.abs(env.base-o.parameters.datum)>1e-8)throw Error('Source datum mismatch');
      const world=rings=>rings.map(r=>r.map(([x,y])=>[x+origin[0],y+origin[1]]));
      const bands=env.bands.map(b=>{
        const archived=a.provenance.heightRegions.find(h=>h.role===b.role);
        const area=b.section.area(),delta=area-archived.areaFeet2;
        if(Math.abs(delta)>.001||archived.capFeet!==b.cap)throw Error('Archived region mismatch '+b.role+' '+delta);
        const contours=world(b.section.toPolygons());
        const domain=boundary(world(own(b.section.offset(-planTolerance,'Miter',2)).toPolygons()));
        return {role:b.role,cap:b.cap,area,delta,archivedMax:archived.builtFeet,contours,...assess(a.architecture,domain,b.cap,env.base)};
      });
      const outer=own(api.CrossSection.square([20000,20000],true));
      const parcel=map.parcel.map(([x,y])=>[x*s.modelReference.scale-origin[0],y*s.modelReference.scale-origin[1]]);
      // Points on a height transition may belong to both closed contours. A
      // vertical step on their shared line is permitted to reach the taller cap.
      const zones=env.bands.map(b=>({cap:b.cap,test:boundary(world(own(b.section.offset(planTolerance,'Miter',2)).toPolygons()))}));
      const allVertices={mapped:0,unmapped:0,exceeding:0};
      const positions=a.architecture.positions;
      for(let i=0;i<positions.length;i+=3){
        const caps=zones.filter(b=>b.test.inside(positions[i],positions[i+2])).map(b=>b.cap);
        if(!caps.length)allVertices.unmapped++;
        else{allVertices.mapped++;if(positions[i+1]-env.base>Math.max(...caps)+heightTolerance)allVertices.exceeding++;}
      }
      const coverage={};
      for(const [name,shape] of [['polygon',permitted],['parcel',own(new api.CrossSection([parcel],'EvenOdd'))]]){
        const outside=own(outer.subtract(own(shape.offset(planTolerance,'Miter',2))));
        const result=assess(a.architecture,boundary(world(outside.toPolygons())),Infinity,env.base);
        coverage[name]={outsideVertices:result.vertices,outsideFaces:result.faces,at:result.at};
      }
      const members=a.provenance.members.map(({typology,name,territory,allocatedPercent,achievedPercent,sourceCount,sourceEntry,sourceCheckpoint,territoryAreaFeet2})=>
        ({typology,name,territory,allocatedPercent,achievedPercent,sourceCount,sourceEntry,sourceCheckpoint,territoryAreaFeet2}));
      results.push({id:o.id,zoneId:z.id,zoneOrder:s.zones.indexOf(z)+1,name:z.name,polygon:z.polygon,siteRevision:s.revision,siteFingerprint:s.fingerprint,model:s.modelReference,coordinates:s.coordinates,datum:env.base,reference:env.reference,heightMapHash:hash(JSON.stringify(map)),geometryHash:a.geometryHash,archiveSha256:hash(raw),run:o.provenance.runId,vertices:a.architecture.positions.length/3,faces:a.architecture.indices.length/3,sourceArea:z.areaFeet2,allVertices,coverage,bands,members});
      console.log(short,bands.map(b=>[b.role,b.contours.length,b.max,b.highFaces]),coverage,Math.round(process.memoryUsage().rss/1048576)+' MiB');
    }finally{owned.reverse().forEach(v=>v.delete());}
  }
  const sourceSections=results.map(s=>new api.CrossSection([s.polygon],'EvenOdd'));
  const shared=sourceSections[0].intersect(sourceSections[1]),overlapFeet2=shared.area();
  shared.delete();sourceSections.forEach(s=>s.delete());
  if(overlapFeet2>.001)throw Error('Source polygons overlap; a combined height decision is required');
  const combined={overlapFeet2,vertices:results.reduce((sum,c)=>sum+c.vertices,0),faces:results.reduce((sum,c)=>sum+c.faces,0),highFaces:results.flatMap(c=>c.bands).reduce((sum,b)=>sum+b.highFaces,0)};
  fs.writeFileSync(path.join(root,'public/architectural-articulation/inherited-heights.json'),JSON.stringify({planTolerance,heightTolerance,combined,clusters:results}));
}
module.exports={assess,boundary};
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
