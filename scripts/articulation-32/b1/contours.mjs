import init from 'manifold-3d';
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
const m=await init();m.setup();const C=m.CrossSection;
const dir='public/architectural-articulation/production-3.2/v1/',land=JSON.parse(fs.readFileSync(dir+'Landscape.json'));
const doc={guide:new C(land.vehicle.outline,'EvenOdd').offset(2,'Round').toPolygons()};
for(const [name,id] of [['Northern','5012c4a1'],['Southern','9071c4ff']]){
 const x=JSON.parse(gunzipSync(fs.readFileSync('public/approved-miami-clusters/'+id+'.json.gz')));
 doc[name]=x.orientation.components.filter(k=>k.id.startsWith('vertical-walls/')).map(k=>{
  const {positions:p,indices:t}=k.mesh,tr=[];
  for(let i=0;i<t.length;i+=3){
   const pts=t.slice(i,i+3).map(j=>[p[j*3],p[j*3+2]]);
   tr.push(new C([pts],'EvenOdd'))
  }
  return {id:k.id,rings:C.union(tr).toPolygons()}
 });
 if(doc[name].length!==(name==='Northern'?14:8))throw Error(name)
}
fs.writeFileSync(dir+'b1/Contours.json',JSON.stringify(doc))
