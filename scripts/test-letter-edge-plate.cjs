const assert=require('node:assert/strict');require('./ts-test-register.cjs');
const {letterEdgePlate}=require('../src/components/polygonExperiment/letterEdgePlate.ts');
async function main(){const api=await require('manifold-3d/manifold.js').default();api.setup();const owned=[],own=s=>(owned.push(s),s);
try{
 // Opposing sloping wall faces at a skew joint. Check the full end, not just an overlap volume.
 const wall=(sign)=>own(api.Manifold.hull([-1,1].flatMap(side=>[4,8].flatMap(z=>[-.5,.5].map(t=>[sign*10+(z-6)*.2+side*.3+t,side*8,z])))));
 const a=wall(-1),b=wall(1),domain=own(api.CrossSection.square([40,30],true));
 const plate=letterEdgePlate(api,{at:[-10,0],body:a},{at:[10,0],body:b},5,5,5.75,domain,own);assert.ok(plate);
 for(const z of [5.01,5.2,5.5,5.74])for(const y of [-2.49,-1.4,0,1.7,2.49])for(const [wall,sign] of [[a,-1],[b,1]]){
  const ray=[[0,y,z],[sign*25,y,z]],hits=wall.rayCast(...ray),ends=plate.rayCast(...ray);
  const wallAt=hits[0].position[0],plateAt=ends[0].position[0];
  assert.ok(sign*(plateAt-wallAt)>=.08,'No free end or gap across plate width');
  assert.ok(sign*(plateAt-wallAt)<=.15,'Plate finishes inside wall thickness without protruding');
 }
 assert.equal(plate.status(),'NoError');
 const short=own(api.Manifold.cube([1,1,4]).translate([9.5,-.5,4]));
 assert.equal(letterEdgePlate(api,{at:[-10,0],body:a},{at:[10,0],body:short},5,5,5.75,domain,own),undefined,'Reject a point contact on a wall narrower than the plate');
 console.log('PASS full-width inclined plate joints: 40 end samples; no gaps, no projecting ends; narrow contact rejected');
}finally{owned.reverse().forEach(s=>s.delete());}}
main().catch(e=>{console.error(e);process.exitCode=1;});
