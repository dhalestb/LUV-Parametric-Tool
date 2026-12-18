// World-space column survey. Resolve crossings per saved component: unrelated
// overlapping bodies cannot cancel one another by an aggregate parity test.
const THREE = require('three');
const {MeshBVH} = require('three-mesh-bvh');
const {boundary} = require('./articulation-height-review.cjs');
const classes = ['Previously sampled sheltered floor','Potential interior recovery','Selective solid subtraction','Floor addition or reconstruction','Retain architectural void','Circulation or core opportunity','Structural or service allowance','Exterior terrace','Unresolved or insufficient evidence'];
const step = 5;
function inventory(components, survey, limits) {
  const positions = new Float32Array(components.reduce((n,c)=>n+c.mesh.positions.length,0));
  const indices = new Uint32Array(components.reduce((n,c)=>n+c.mesh.indices.length,0));
  const ends = [], owners = new Map(), prior = new Map();
  let p=0,t=0;
  for(const c of components){
    const m=c.mesh;positions.set(m.positions,p);
    for(const i of m.indices)indices[t++]=i+p/3;
    p+=m.positions.length;ends.push(t/3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geometry.setIndex(new THREE.BufferAttribute(indices,1));
  const dirs=[[1,0],[-1,0],[0,1],[0,-1]].map(([u,v])=>new THREE.Vector3(u,0,v));
  const bvh=new MeshBVH(geometry,{indirect:true}), ray=new THREE.Ray();
  function owner(face){
    let l=0,r=ends.length-1;
    while(l<r){const mid=(l+r)>>1;if(ends[mid]<=face)l=mid+1;else r=mid;}
    return l;
  }
  for(const field of survey.regions)for(const [x,z] of field.cells){
    const key=x+','+z;if(!prior.has(key))prior.set(key,[]);
    prior.get(key).push([field.center[1],field.covered]);
  }
  const parcel=boundary([limits.polygon]),bands=limits.bands.map(b=>boundary(b.contours));
  const xz=limits.polygon,rows=[], counts=limits.bands.map(()=>classes.map(()=>0)),types=[];
  const allX=xz.map(v=>v[0]),allZ=xz.map(v=>v[1]);let columns=0,uncertain=0;
  for(let x=Math.ceil(Math.min(...allX)/step)*step;x<=Math.max(...allX);x+=step)
  for(let z=Math.ceil(Math.min(...allZ)/step)*step;z<=Math.max(...allZ);z+=step){
    if(!parcel.inside(x,z))continue;
    const band=bands.findIndex(b=>b.inside(x,z));if(band<0)continue;
    columns++;
    ray.origin.set(x+.003,limits.datum-2,z+.002);ray.direction.set(0,1,0);
    const hits=bvh.raycast(ray,THREE.DoubleSide).sort((a,b)=>a.distance-b.distance);
    const spans=new Map(), surfaces=[];
    for(const h of hits){const i=owner(h.faceIndex), y=h.point.y, a=spans.get(i)??[];
      if(!a.length||y-a.at(-1)>.012)a.push(y);
      spans.set(i,a);surfaces.push({y,i,flat:Math.abs(h.face.normal.y)>.94});}
    const ambiguous=[...spans.values()].some(a=>a.length%2);if(ambiguous)uncertain++;
    const previous=prior.get(x/step+','+z/step)??[];
    for(let level=0;level<limits.bands[band].cap;level+=10){
      const y=limits.datum+level, hi=y+7.5;
      const near=surfaces.filter(h=>h.y>=y-2&&h.y<=hi+10).sort((a,b)=>Math.abs(a.y-y)-Math.abs(b.y-y))[0];
      const solid=[...spans.values()].some(a=>a.length%2===0&&a.some((lo,j)=>j%2===0&&Math.min(hi,a[j+1])-Math.max(y+1.5,lo)>.7));
      const floor=surfaces.some(h=>h.flat&&Math.abs(h.y-y)<2.2), above=surfaces.some(h=>h.y>hi);
      const priorFloor=previous.find(([h])=>Math.abs(h-y)<2.2);
      const name=near?components[near.i].id:'',typology=name.startsWith('boundary-')?'flat-deep-plan-plate':name.split('/')[0];
      // Horizontal probes distinguish a wide multi-level room from an empty
      // column outside the form. Neither a bounding box nor a name suffices.
      ray.origin.set(x+.003,y+5,z+.002);
      const sides=dirs.map(d=>{ray.direction.copy(d);return bvh.raycastFirst(ray,THREE.DoubleSide,.035,35)?.distance??35;});
      const enclosed=sides.filter(n=>n<35).length>=2;
      const adjacentFloor=previous.some(([h,covered])=>covered&&h<y-5&&h>y-35);
      const head=surfaces.find(h=>h.y>y+1.5)?.y??Infinity;
      const formerShelf=surfaces.some(h=>h.flat&&h.y<y-5&&h.y>y-32);
      const tallVoid=!solid&&enclosed&&head>hi&&(adjacentFloor||(/vertical-void-lobby/.test(typology)&&formerShelf));
      const support=surfaces.some(h=>Math.abs(h.y-y)<9&&/pier-|support|base-wall/.test(components[h.i].id));
      const aisle=floor&&above&&!solid&&Math.max(Math.min(sides[0],sides[1]),Math.min(sides[2],sides[3]))>=10&&Math.min(sides[0]+sides[1],sides[2]+sides[3])<19;
      const voidEdge=/void|atrium|canyon/i.test(name)&&/edge|lining|reveal|atrium/i.test(name);
      let status=8;
      if(priorFloor)status=priorFloor[1]?0:7;
      else if(tallVoid||(voidEdge&&!solid&&above))status=4;
      else if(support&&enclosed&&solid)status=6;
      else if(aisle)status=5;
      else if(ambiguous&&!near)status=8;
      else if(solid&&near)status=2;
      else if(floor&&above)status=/stair|landing|passage|circulation/i.test(name)?5:1;
      else if(floor&&near&&!above)status=7;
      else if(near&&above&&!floor)status=3;
      else if(near&&/support|column|core|beam/i.test(name))status=6;
      if(!owners.has(typology)){owners.set(typology,types.length);types.push(typology);}
      counts[band][status]++;rows.push([x,level,z,status,band,owners.get(typology),ambiguous?1:0]);
    }
  }
  geometry.dispose();
  return {step,layerStep:10,columns,uncertain,counts,types,classes,rows};
}
module.exports={inventory,classes};
