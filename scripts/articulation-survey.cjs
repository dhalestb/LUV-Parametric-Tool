/* Measure approved architecture, never invoke a form generator. Coordinates stay Y-up, in feet. */
require('./ts-test-register.cjs');
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const THREE = require('three');
const { MeshBVH } = require('three-mesh-bvh');
const { largestContinuousField } = require('../src/components/evaluations-v50e47fa/v4/continuousField.ts');
const parcel=require('../src/components/siteDevelopment/miamiParcel.json');
const { CHEST_HEIGHT_FEET } = require('../src/components/evaluations-v50e47fa/v4/circulation.ts');
const root = path.join(__dirname, '..');
const step = 5;
const round = n => Math.round(n * 100) / 100;
const directions = Array.from({length:8}, (_,i) => new THREE.Vector3(Math.cos(i*Math.PI/4),0,Math.sin(i*Math.PI/4)));
const up = new THREE.Vector3(0,1,0);
const ray = new THREE.Ray();
// Read the Miami Water layer in the same glTF X/Z plane used by Site Development.
function waterTriangles(){
  const file=fs.readFileSync(path.join(root,'public/samples/miami-waterfront.glb'));
  const length=file.readUInt32LE(12),g=JSON.parse(file.subarray(20,20+length)),bin=28+length;
  const triangles=[];
  function read(i){
    const a=g.accessors[i],v=g.bufferViews[a.bufferView],width=a.type==='VEC3'?3:1;
    const bytes=a.componentType===5123?2:4, stride=v.byteStride??bytes*width;
    return (n,k=0)=>{const at=bin+(v.byteOffset??0)+(a.byteOffset??0)+n*stride+k*bytes;
      return a.componentType===5126?file.readFloatLE(at):bytes===2?file.readUInt16LE(at):file.readUInt32LE(at);};
  }
  function visit(i,parent,water){
    const n=g.nodes[i],local=new THREE.Matrix4();
    if(n.matrix)local.fromArray(n.matrix);
    else local.compose(new THREE.Vector3(...(n.translation??[0,0,0])),new THREE.Quaternion(...(n.rotation??[0,0,0,1])),new THREE.Vector3(...(n.scale??[1,1,1])));
    const matrix=parent.clone().multiply(local),use=water||n.name==='Water';
    if(use&&n.mesh!==undefined)for(const p of g.meshes[n.mesh].primitives){
      const pos=read(p.attributes.POSITION),ix=read(p.indices);
      for(let k=0;k<g.accessors[p.indices].count;k+=3){
        const points=[0,1,2].map(j=>{const n=ix(k+j),v=new THREE.Vector3(pos(n),pos(n,1),pos(n,2)).applyMatrix4(matrix);return new THREE.Vector3(v.x,0,v.z);});
        triangles.push(new THREE.Triangle(...points));
      }
    }
    for(const child of n.children??[])visit(child,matrix,use);
  }
  for(const node of g.scenes[g.scene??0].nodes)visit(node,new THREE.Matrix4(),false);
  if(!triangles.length)throw Error('Miami water reference missing');
  return triangles;
}
const water=waterTriangles();
function boundaryPosition(x,z,ring) {
  let distance = Infinity, corner = Infinity;
  for (let i=0;i<ring.length;i++) {
    const [ax,az]=ring[i], [bx,bz]=ring[(i+1)%ring.length], [px,pz]=ring[(i+ring.length-1)%ring.length];
    const dx=bx-ax, dz=bz-az, length=Math.hypot(dx,dz);
    if (!length) continue;
    const t=Math.min(1,Math.max(0,((x-ax)*dx+(z-az)*dz)/(length*length)));
    distance=Math.min(distance,Math.hypot(x-ax-t*dx,z-az-t*dz));
    const cosine=((ax-px)*dx+(az-pz)*dz)/(Math.hypot(ax-px,az-pz)*length);
    if (cosine<Math.cos(40*Math.PI/180)) corner=Math.min(corner,Math.hypot(x-ax,z-az));
  }
  return corner<30?'Corner':distance<30?'Edge':'Internal';
}
function sample(b) {
  const o=b.orientation,a=b.design.architecture, zone=o.site.zones.find(s=>s.id===o.zoneId);
  const component=a.components, names=component.map(c=>c.id);
  const end=[], bounds=[], candidates=new Map();
  const vertexCount=component.reduce((n,c)=>n+c.mesh.positions.length,0);
  const indexCount=component.reduce((n,c)=>n+c.mesh.indices.length,0);
  const vertices=new Float32Array(vertexCount), indices=new Uint32Array(indexCount);
  let vertex=0,index=0;
  component.forEach(({id,mesh},ci)=>{
    const {positions:p,indices:ix}=mesh;
    vertices.set(p,vertex);
    for(let i=0;i<ix.length;i++) indices[index+i]=ix[i]+vertex/3;
    vertex+=p.length; index+=ix.length; end.push(index/3);
    const box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
    for(let i=0;i<p.length;i++) {const k=i%3;box[k]=Math.min(box[k],p[i]);box[3+k]=Math.max(box[3+k],p[i]);}
    bounds.push(box);
    const inferred=/rule-envelope$|polygonal enclosure$/.test(id);
    if(!inferred&&!/(?:floor|site terrace|seating terrace \d+|performance platform\w*|boundary-\d+-(?:ground|mezzanine))$/i.test(id))return;
    // Keep the highest horizontal face of this named floor at each sample.
    for(let i=0;i<ix.length;i+=3){
      const u=3*ix[i],v=3*ix[i+1],w=3*ix[i+2];
      if(Math.max(p[u+1],p[v+1],p[w+1])-Math.min(p[u+1],p[v+1],p[w+1])>0.05)continue;
      const x=p[u],z=p[u+2],dx=p[v]-x,dz=p[v+2]-z,ex=p[w]-x,ez=p[w+2]-z;
      const det=dx*ez-ex*dz;if(Math.abs(det)<1e-6)continue;
      for(let gx=Math.ceil(Math.min(x,x+dx,x+ex)/step);gx<=Math.floor(Math.max(x,x+dx,x+ex)/step);gx++)
        for(let gz=Math.ceil(Math.min(z,z+dz,z+ez)/step);gz<=Math.floor(Math.max(z,z+dz,z+ez)/step);gz++){
          const rx=gx*step-x,rz=gz*step-z,s=(rx*ez-rz*ex)/det,t=(rz*dx-rx*dz)/det;
          if(s<0||t<0||s+t>1)continue;
          const y=p[u+1]+s*(p[v+1]-p[u+1])+t*(p[w+1]-p[u+1]);
          const key=[gx,gz,ci,inferred?Math.round(y*10):'top'].join('/');
          if(y>(candidates.get(key)?.y??-Infinity))candidates.set(key,{gx,gz,y,ci,inferred});
        }
    }
  });
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(vertices,3));geometry.setIndex(new THREE.BufferAttribute(indices,1));
  const tree=new MeshBVH(geometry,{indirect:true});
  function componentAt(face){let lo=0,hi=end.length-1;while(lo<hi){const m=(lo+hi)>>1;if(end[m]<=face)lo=m+1;else hi=m;}return lo;}
  function first(x,y,z,dir,limit){ray.origin.set(x,y,z);ray.direction.copy(dir);return tree.raycastFirst(ray,THREE.DoubleSide,.01,limit)?.distance??limit;}
  const fields=new Map(),seen=new Set(), stats={candidate:0,blocked:0,narrow:0,open:0,small:0};
  for(const item of [...candidates.values()].sort((a,b)=>Number(a.inferred)-Number(b.inferred))){
    const {gx,gz,y,ci}=item,x=gx*step,z=gz*step;
    const key=[gx,gz,Math.round(y*10)].join('/');
    if(seen.has(key))continue;
    stats.candidate++;
    ray.origin.set(x,y+.04,z);ray.direction.copy(up);
    const hits=tree.raycast(ray,THREE.DoubleSide,.001,Infinity).sort((a,b)=>a.distance-b.distance);
    const spans=new Map();
    for(const hit of hits){const owner=componentAt(hit.faceIndex),list=spans.get(owner)??[];
      if(!list.length||Math.abs(list.at(-1)-hit.distance)>.015)list.push(hit.distance);
      spans.set(owner,list);
    }
    const head=hits.length?hits[0].distance+.04:null;
    if(item.inferred&&head===null)continue;
    if((head!==null&&head<7)||[...spans.values()].some(s=>s.length%2)){stats.blocked++;continue;}
    const sight=directions.map(dir=>first(x,y+5,z,dir,60));
    if(Math.min(...sight)<5){stats.narrow++;continue;}
    seen.add(key);
    if(head===null)stats.open++;
    const type=names[ci].startsWith('boundary-')?'flat-deep-plan-plate':names[ci].split('/')[0];
    const condition=boundaryPosition(x,z,zone.polygon);
    const group=[type,condition,head===null?'open':'covered',item.inferred?'inferred':'named'].join('|');
    const patch=fields.get(group)??[];
    patch.push({id:seen.size,ix:gx,iy:gz,position:[x,z,y],area:step*step,clearance:head,ci,sight:sight.reduce((s,v)=>s+v,0)/8});
    fields.set(group,patch);
  }
  const regions=[];
  const grid={raycast:([x,z,y],[dx,dz,dy],limit)=>first(x,y,z,new THREE.Vector3(dx,dy,dz),limit)<limit};
  for(const [group,samples] of fields){
    const [typology,condition,cover,basis]=group.split('|');
    const connected=largestContinuousField(samples,grid,.4);
    for(const pocket of connected.pockets){
      const list=pocket.samples;
      if(list.length<4){stats.small+=list.length;continue;}
      const sum=k=>list.reduce((s,v)=>s+v.position[k],0)/list.length;
      const cx=sum(0),cz=sum(1);
      const center=list.reduce((p,v)=>Math.hypot(v.position[0]-cx,v.position[1]-cz)<Math.hypot(p.position[0]-cx,p.position[1]-cz)?v:p);
      const [x,z,y]=center.position;
      const atCell=new Map(list.map(s=>[[s.ix,s.iy].join('/'),s]));
      function traverse(start){
        const queue=[start],previous=new Map([[start,null]]);
        for(let i=0;i<queue.length;i++){
          const s=queue[i];
          for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
            const next=atCell.get([s.ix+dx,s.iy+dz].join('/'));
            if(!next||previous.has(next)||Math.abs(s.position[2]-next.position[2])>.4)continue;
            if(first(s.position[0],s.position[2]+CHEST_HEIGHT_FEET,s.position[1],new THREE.Vector3(dx,0,dz),step)<step)continue;
            previous.set(next,s);queue.push(next);
          }
        }
        return {last:queue.at(-1),previous};
      }
      const route=traverse(traverse(center).last),walk=[];
      for(let s=route.last;s;s=route.previous.get(s))walk.push([s.position[0],round(s.position[2]+.6),s.position[1]]);
      const sources=[...new Set(list.map(s=>s.ci))];
      const dist=box=>Math.hypot(Math.max(box[0]-x,0,x-box[3]),Math.max(box[1]-y,0,y-box[4]),Math.max(box[2]-z,0,z-box[5]));
      const origin=new THREE.Vector3(x,y,z),closest=new THREE.Vector3(),tri=new THREE.Triangle();
      const adjacent=new Map();
      for(let i=0;i<bounds.length;i++){
        if(dist(bounds[i])>20)continue;
        const type=names[i].startsWith('boundary-')?'flat-deep-plan-plate':names[i].split('/')[0];
        const forms=adjacent.get(type)??[];
        if(forms.length>=3)continue;
        const {positions,indices}=component[i].mesh;
        for(let k=0;k<indices.length;k+=3){
          tri.a.fromArray(positions,indices[k]*3);tri.b.fromArray(positions,indices[k+1]*3);tri.c.fromArray(positions,indices[k+2]*3);
          if(tri.closestPointToPoint(origin,closest).distanceToSquared(origin)<=400){
            forms.push(names[i]);adjacent.set(type,forms);break;
          }
        }
      }
      const nearby=[...adjacent.keys()];
      const xs=list.map(s=>s.position[0]),zs=list.map(s=>s.position[1]);
      // Cut across the longest axis of the field to reveal its floor and adjacent levels.
      const angle=Math.max(...xs)-Math.min(...xs)>=Math.max(...zs)-Math.min(...zs)?90:0;
      const scale=o.site.modelReference.scale,sitePoint=new THREE.Vector3(x/scale,0,z/scale),hit=new THREE.Vector3();
      const waterFt=round(Math.min(...water.map(tri=>tri.closestPointToPoint(sitePoint,hit).distanceTo(sitePoint)))*scale);
      regions.push({typology,condition,basis,waterFt,walk,nearbyForms:[...adjacent.values()].flat(),covered:cover==='covered',center:[x,round(y),z],angle,
        area:pocket.floorAreaFt2,minHead:cover==='covered'?round(Math.min(...list.map(s=>s.clearance))):null,
        meanSight:round(list.reduce((n,s)=>n+s.sight,0)/list.length),nearby,
        sources:sources.map(i=>names[i]),letters:[...new Set(sources.flatMap(i=>component[i].sources))],
        cells:list.map(s=>[s.ix,s.iy]),id:''});
    }
  }
  regions.sort((x,y)=>y.area-x.area||x.center[0]-y.center[0]||x.center[2]-y.center[2]);
  regions.forEach((r,i)=>r.id=(o.id.startsWith('5012')?'N':'S')+String(i+1).padStart(3,'0'));
  for(const r of regions){
    const [x,y,z]=r.center;
    r.neighbours=regions.map(other=>({id:other.id,area:25*other.cells.filter(([gx,gz])=>Math.hypot(gx*step-x,gz*step-z)<=45).length}))
      .filter(f=>f.area).sort((a,b)=>b.area-a.area);
    const next=r.neighbours.map(f=>regions.find(o=>o.id===f.id)).find(o=>o.id!==r.id&&o.typology!==r.typology&&Math.hypot(o.center[0]-x,o.center[2]-z)>3);
    if(next){r.angle=Math.round((Math.atan2(next.center[2]-z,next.center[0]-x)*180/Math.PI+270)%180);r.sectionTarget=next.id;}
  }
  // Screen placed architectural vertices against the repository gold-site footprint.
  const parcelRing=parcel.contour.map(([x,z])=>[x*o.site.modelReference.scale,z*o.site.modelReference.scale]);
  function inOrOn(x,z,ring){
    let inside=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [ax,az]=ring[j],[bx,bz]=ring[i],dx=bx-ax,dz=bz-az;
      const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
      if(Math.hypot(x-ax-t*dx,z-az-t*dz)<.02)return true;
      if((az>z)!==(bz>z)&&x<ax+(z-az)*dx/dz)inside=!inside;
    }
    return inside;
  }
  const placement={samples:0,parcelOutside:0,zoneOutside:0,excluded:0};
  const protectedRings=[...(zone.holes??[]),...o.site.exclusions.map(e=>e.polygon),...o.site.reservedAreas.map(e=>e.polygon)];
  for(const {mesh} of component){
    const p=mesh.positions,stride=3*Math.max(1,Math.ceil(p.length/36));
    for(let i=0;i<p.length;i+=stride){
      placement.samples++;
      if(!inOrOn(p[i],p[i+2],parcelRing))placement.parcelOutside++;
      if(!inOrOn(p[i],p[i+2],zone.polygon))placement.zoneOutside++;
      if(protectedRings.some(r=>inOrOn(p[i],p[i+2],r)))placement.excluded++;
    }
  }
  geometry.dispose();
  return {id:o.id,zoneId:o.zoneId,name:zone.name,hash:a.geometryHash,orientationHash:o.geometryHash,datum:o.parameters.datum,
    scale:o.site.modelReference.scale,polygon:zone.polygon,bands:a.provenance.heightRegions,typologies:a.provenance.members.map(m=>({id:m.typology,name:m.name,share:m.allocatedPercent})),
    triangles:a.validation.triangles,components:component.length,outside:a.validation.outsideArea,stats,placement,regions};
}
const survey=[];
for (const id of ['5012c4a1','9071c4ff']) {
  const file=path.join(root,'public','approved-miami-clusters',id+'.json.gz');
  survey.push(sample(JSON.parse(gunzipSync(fs.readFileSync(file)))));
}
const output=path.join(root,'public','architectural-articulation','survey.json');
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,JSON.stringify({version:1,step,clusters:survey}));
for(const c of survey)console.log(c.name,c.regions.length,'fields',c.regions.reduce((s,r)=>s+r.area,0),'sq ft',c.stats);

