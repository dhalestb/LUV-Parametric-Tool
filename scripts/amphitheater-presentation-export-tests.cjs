const fs=require('fs'),path=require('path'),assert=require('assert/strict');
require('../proof/rule-amphitheater.cjs');
const {studyOBJ,pngWithDpi}=require('../src/components/amphitheaterPresentationExport.ts');
const result=require('./envelope-fixture.cjs').fixtureStudy('presentation-export-base');
const output=path.resolve('proof/interactive-check/presentation-export');
fs.mkdirSync(output,{recursive:true});
(async()=>{
 const rows=[];
 for(const kind of ['letters','form']){
  const original=kind==='letters'?result.letters.map(l=>l.mesh):[result.architecture];
  const text=studyOBJ(result,kind),vertices=[],faces=[],names=[];
  for(const line of text.split('\n')){
   if(line.startsWith('v '))vertices.push(line.slice(2).split(' ').map(Number));
   if(line.startsWith('f '))faces.push(line.slice(2).split(' ').map(n=>Number(n.split('/')[0])));
   if(line.startsWith('o '))names.push(line.slice(2));
  }
  assert.equal(vertices.length,original.reduce((sum,m)=>sum+m.positions.length/3,0));
  assert.equal(faces.length,original.reduce((sum,m)=>sum+m.indices.length/3,0));
  assert(faces.flat().every(n=>Number.isSafeInteger(n)&&n>=1&&n<=vertices.length));
  assert.deepEqual(names,kind==='letters'?result.letters.map(l=>l.id):['architecture']);
  const expected=original.flatMap(m=>m.positions);
  vertices.flat().forEach((value,i)=>assert(Math.abs(value-expected[i])<1e-5));
  fs.writeFileSync(path.join(output,kind+'.obj'),text);
  rows.push({kind,vertices:vertices.length,faces:faces.length,objects:names});
 }
 // Use distinguishable triangles to check OBJ object ordering and global face offsets.
 const triangle=x=>({positions:[x,0,0,x+1,0,0,x,1,0],indices:[0,1,2]});
 const base=triangle(0),walls=triangle(2),core=triangle(4);
 function checkForm(request,extra,expected){
  const saved={...result,generator:'workspace-ten-rule',request:{...result.request,...request},architecture:base,components:[],...extra};
  const lines=studyOBJ(saved,'form').split('\n');
  assert.deepEqual(lines.filter(l=>l.startsWith('o ')),expected.map(([id])=>'o '+id));
  assert.deepEqual(lines.filter(l=>l.startsWith('v ')).flatMap(l=>l.slice(2).split(' ').map(Number)),expected.flatMap(([,mesh])=>mesh.positions));
  assert.deepEqual(lines.filter(l=>l.startsWith('f ')),expected.map((_,i)=>'f '+[1,2,3].map(n=>n+3*i).join(' ')));
 }
 const main=['architecture',base],perimeter=['perimeter-walls',walls];
 for(const [workspaceTypology,settings] of [
  ['open-hall-workspace',joinWalls=>({openHall:{joinWalls,perimeterWalls:false}})],
  ['flat-deep-plan-plate',joinWalls=>({flatPlate:{joinWalls,showWalls:false}})],
  ['cascaded-terraced-plates',joinWalls=>({cascadeJoinWalls:joinWalls,cascadeShowWalls:false})],
 ]){
  const legacyWalls=[{id:'workspace-walls',mesh:walls}];
  checkForm({workspaceTypology,...settings(false)},{perimeterWalls:walls,components:legacyWalls},[main,perimeter]);
  checkForm({workspaceTypology},{components:legacyWalls},[main,perimeter]);
  checkForm({workspaceTypology,...settings(true)},{perimeterWalls:walls,components:legacyWalls},[main]);
 }
 const workspaceTypology='void-edge-workspace';
 const workspaceLayers=[{role:'ground',id:'floor',mesh:base},{role:'support',id:'core',mesh:core},
  {role:'column',id:'column',mesh:base},{role:'wall',id:'outer-wall',mesh:walls}];
 checkForm({workspaceTypology,voidEdgeJoinShell:false},{workspaceLayers},[main,['core',core],['outer-wall',walls]]);
 checkForm({workspaceTypology,voidEdgeJoinShell:true},{workspaceLayers},[main]);
 checkForm({workspaceTypology},{workspaceLayers},[main]); // Pre-split records already contain the shell.
 checkForm({workspaceTypology:'folded-undulating-work-surface'},{workspaceLayers,perimeterWalls:walls},[main]);
 const sharp=require('sharp');
 const png=await sharp({create:{width:4,height:4,channels:4,background:'#71BEDA'}}).png().toBuffer();
 const updated=Buffer.from(await (await pngWithDpi(new Blob([png]))).arrayBuffer());
 const metadata=await sharp(updated).metadata();
 assert.equal(metadata.density,300);
 const decoded=await sharp(updated).raw().toBuffer();
 assert.deepEqual([...decoded.slice(0,4)],[113,190,218,255]);
 assert.throws(()=>studyOBJ({...result,architecture:{positions:[0,0,0],indices:[0,1,2]}},'form'),/invalid/);
 fs.writeFileSync(path.join(output,'validation.json'),JSON.stringify({passed:true,rows,dpi:metadata.density},null,2));
 console.log('PASS source/form OBJ groups, global indices, coordinates, geometry rejection and lossless 300 ppi PNG metadata.');
})().catch(e=>{console.error(e);process.exitCode=1});
