require('./ts-test-register.cjs');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const survey=require('../public/architectural-articulation/survey.json');
const {shortlist,profiles,distribution,priority,evidence,validStudy,band}=require('../src/components/articulation/investigation.ts');
const {sectionLines}=require('../src/components/articulation/sectionGeometry.ts');
const all=survey.clusters.flatMap(c=>c.regions.map(r=>({c,r})));
test('profiles reproduce the client matrix independently of survey results',()=>{
 assert.deepEqual(profiles.map(p=>p.values),[[2,2,3,2,2],[2,3,3,2,5],[4,5,5,5,4],[5,4,4,2,2],[4,5,4,4,3]]);
});
test('floor survey retains separate revisions, measured centers and nonduplicated samples',()=>{
 assert.deepEqual(survey.clusters.map(c=>c.id.slice(0,8)),['5012c4a1','9071c4ff']);
 assert.deepEqual(survey.clusters.map(c=>c.hash),['9261389bb96df5ccb45d76ff88b9b442274f3cea67d17c37174a1a62f2392879','7816cfebc04ae3494febee4c5819cced550d135fd5cc8ed7f09b658a8bebc02a']);
 for(const c of survey.clusters){const seen=new Set();
  for(const r of c.regions){assert.equal(r.area,r.cells.length*25);assert.ok(r.sources.length);if(!r.letters.length)assert.deepEqual(r.sources,['linear-edge-gallery/intermediate/site terrace']);assert.ok(r.minHead===null||r.minHead>=7);
   assert.ok(r.cells.some(([x,z])=>5*x===r.center[0]&&5*z===r.center[2]));
   for(const [x,z] of r.cells){const key=[x,z,Math.round(r.center[1]*10)].join('/');assert.ok(!seen.has(key));seen.add(key);}
   for(let i=1;i<r.walk.length;i++)assert.equal(Math.hypot(r.walk[i][0]-r.walk[i-1][0],r.walk[i][2]-r.walk[i-1][2]),5);
  }
  assert.equal(c.placement.parcelOutside,0);assert.equal(c.placement.zoneOutside,0);
 }
 assert.deepEqual(survey.clusters.map(c=>c.regions.filter(r=>r.covered).reduce((n,r)=>n+r.area,0)),[15975,11150]);
});
test('candidate shortlist is evidence-limited and the bay-edge ranking uses site distance',()=>{
 const candidates=shortlist(all);
 for(const cond of ['Corner','Edge','Internal']){const group=candidates.filter(f=>f.r.condition===cond);assert.ok(group.length>0&&group.length<=3);
  for(const [i,{r}] of group.entries()){assert.ok(r.nearby.length>=2);assert.ok(r.neighbours.reduce((s,n)=>s+n.area,0)>=300);
   for(const {r:b} of group.slice(i+1))assert.ok(Math.hypot(r.center[0]-b.center[0],r.center[2]-b.center[2])>=40);}
 }
 assert.ok(candidates.find(f=>f.r.condition==='Edge').r.waterFt<120);
 assert.deepEqual(shortlist([]),[]);
});
test('all five sectors receive distinct test fits and area is conserved',()=>{
 const map=distribution(all);assert.equal(map.size,all.length);
 const uses=[...new Set(map.values())].sort();assert.deepEqual(uses,[0,1,2,3,4,5,6]);
 for(let i=0;i<5;i++){const result=priority(all,[i],false);assert.ok(evidence(result[0].r,i,result[0].c.datum).total>=evidence(result.at(-1).r,i,result.at(-1).c.datum).total);}
 assert.equal(band(all.find(f=>f.r.id==='N005').r,survey.clusters[0].datum),2);
});
test('world-space cuts use the placed mesh, signed direction and offset',()=>{
 const model={offset:[100,10,-30],parts:[{mesh:{positions:[-1,0,0,1,0,0,0,2,2],indices:[0,1,2]}}]};
 const cut={center:[100,10,-30],angle:0,clip:0,reverse:false};
 const line=sectionLines([model],cut),back=sectionLines([model],{...cut,reverse:true});
 assert.equal(line.length,4);assert.deepEqual([line[1],line[3]].sort(),[10,12]);assert.equal(back[2],-line[2]);
 assert.deepEqual(sectionLines([model],{...cut,clip:2}),[]);
 assert.deepEqual(sectionLines([model],{...cut,center:[0,0,0]}),[]);
});
test('unreadable section alternatives cannot masquerade as usable stored geometry',()=>{
 assert.equal(validStudy(null),false);assert.equal(validStudy({center:[1,null,3]}),false);
 const s={id:'s',title:'A',candidate:'N005',source:'s1',hash:'g',center:[1215,10.65,-1885],angle:40,clip:0,reverse:true,isolate:true,plan:false};
 assert.ok(validStudy(s));assert.equal(validStudy({...s,contextSources:'broken'}),false);
});

