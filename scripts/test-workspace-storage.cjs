const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),Module=require('node:module');
const {randomUUID,createHash}=require('node:crypto');
const {NextRequest}=require('next/server');
require('./ts-test-register.cjs');

test('Workspace native generation, private persistence, ownership, recovery and saved parents',async t=>{
 const root=path.resolve(__dirname,'..'),cwd=process.cwd(),env={...process.env};
 const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'luv-workspace-storage-'));
 t.after(()=>{
  process.chdir(cwd);process.env=env;
  if(path.dirname(scratch)===os.tmpdir()&&path.basename(scratch).startsWith('luv-workspace-storage-'))
   fs.rmSync(scratch,{recursive:true,force:true});
 });
 for(const key of ['BLOB_READ_WRITE_TOKEN','BLOB_STORE_ID','VERCEL','VERCEL_ENV','LUV_SITE_REQUIRE_ACCESS'])delete process.env[key];
 const blobs=new Map(),writes=[];
 let fault,readFailure=false;
 const load=Module._load;
 t.mock.method(Module,'_load',function(name,...args){
  if(name==='@vercel/blob')return {
   async put(key,raw,options){
    assert.equal(options.access,'private');assert.equal(options.allowOverwrite,false);assert.equal(options.addRandomSuffix,false);
    assert.match(key,/^workspace\/v1\/production\/visitors\/[a-f0-9]{64}\/[a-f0-9-]{36}\/result.json$/);
    if(fault==='before')throw Error('Injected storage outage');
    if(blobs.has(key))throw Error('Record already exists');
    blobs.set(key,raw);writes.push(key);
    if(fault==='after')throw Error('Injected lost acknowledgment');
   },
   async get(key,options){
    assert.deepEqual(options,{access:'private',useCache:false});
    if(readFailure)throw Error('Injected read outage');
    return blobs.has(key)?{statusCode:200,stream:new Response(blobs.get(key)).body}:null;
   },
   async list({prefix,cursor}){
    if(fault==='list')throw Error('Injected listing outage');
    const names=[...blobs.keys()].filter(k=>k.startsWith(prefix)),start=Number(cursor||0);
    return {blobs:names.slice(start,start+2).map(pathname=>({pathname})),hasMore:start+2<names.length,cursor:String(start+2)};
   },
  };
  return load.call(this,name.startsWith('@/')?path.join(root,'src',name.slice(2)):name,...args);
 });
 process.chdir(scratch);
 const storage=require('../src/server/workspaceStudyStorage.ts');
 process.chdir(root);
 let route=require('../src/app/api/amphitheater/route.ts');
 const {WORKSPACE_DEFAULT_FIELDS,WORKSPACE_TYPOLOGIES}=require('../src/components/workspaceDualRulesets.ts');
 const {buildVoidEdgeGuides}=require('../src/components/workspace-rules/void-edge-plate.ts');
 let origin='http://localhost:3099',cookie;
 function request(query='',body,headers={}){
  return new NextRequest(origin+'/api/amphitheater'+query,{method:body===undefined?'GET':'POST',
   headers:{host:new URL(origin).host,origin,...(cookie?{cookie}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});
 }
 const get=id=>route.GET(request(id?'?id='+id:''));
 const post=r=>route.POST(request('',r));
 async function expect(response,code){const raw=await response.text();let data;try{data=JSON.parse(raw)}catch{}
  assert.equal(response.status,code,data?.error||raw);return data;}
 async function session(){
  const response=await route.GET(request('',undefined,{'x-luv-workspace-session':'initialize'}));
  assert.equal(response.status,204);const header=response.headers.get('set-cookie');
  assert(header.includes('HttpOnly'));assert(header.includes('SameSite=Lax'));
  if(origin.startsWith('https:')){assert(header.includes('__Host-'));assert(header.includes('; Secure'));}
  return header.split(';')[0];
 }
 const source=[
  {letter:'L',x:-4,y:0,z:0,rx:0,ry:0,rz:0,scale:3,scaleX:1,scaleY:1,scaleZ:1},
  {letter:'V',x:4,y:0,z:0,rx:0,ry:0,rz:0,scale:3,scaleX:1,scaleY:1,scaleZ:1},
  {letter:'L',x:0,y:4,z:0,rx:0,ry:0,rz:0,scale:2.5,scaleX:1,scaleY:1,scaleZ:1},
 ];
 const inputs=WORKSPACE_TYPOLOGIES.map(([type])=>{
  const field=WORKSPACE_DEFAULT_FIELDS[type],guides=['open-hall-workspace','flat-deep-plan-plate'].includes(type);
  return {generator:'workspace-ten-rule',envelopeVersion:'workspace-ten-rule',workspaceTypology:type,field,
   preferredFeet:type==='void-edge-workspace'?30:guides?5:13,population:guides?'auto':type==='void-edge-workspace'?2:source.length,
   source:guides?[]:type==='void-edge-workspace'?buildVoidEdgeGuides(field,30,20):source,
   sourceId:randomUUID(),sourceName:'Storage workflow test',...(guides?{guideSource:'ruleset'}:{})};
 });
 await expect(await post(inputs[0]),428);
 cookie=await session();
 const generated=[];
 for(const input of inputs){
  const response=await post(input),parent=await expect(response,201);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert(parent.validation.passed);assert.notEqual(parent.letterArrangementReport?.overall,'fail');
  assert.notEqual(parent.architecturalGenerationReport?.overall,'fail');
  const parentRaw=await (await get(parent.id)).text();
  assert.deepEqual(JSON.parse(parentRaw),parent);
  const regeneration={...parent.request,workspaceOperation:'regenerate',workspaceParentStudyId:parent.id};
  const child=await expect(await post(regeneration),201);
  assert.notEqual(child.id,parent.id);
  assert.equal(child.request.workspaceParentStudyId,parent.id);
  assert.equal(child.request.workspaceParentStudySHA256,createHash('sha256').update(parentRaw).digest('hex'));
  assert(child.validation.passed && child.volume>0);
  assert.equal(child.sourceCount,parent.sourceCount);
  const glyphs=r=>r.request.source.map(p=>JSON.stringify([p.letter,p.scale,p.scaleX,p.scaleY,p.scaleZ])).sort();
  assert.deepEqual(glyphs(child),glyphs(parent));
  assert.equal(child.request.rulesetVersion,parent.request.rulesetVersion);
  assert.equal(await (await get(parent.id)).text(),parentRaw);
  generated.push(parent);
  console.log('PASS native new/save/reload/regenerate',input.workspaceTypology,parent.request.rulesetVersion);
 }
 assert.equal((await expect(await get(),200)).studies.length,10);
 const localAccess={owner:createHash('sha256').update(cookie.split('=')[1]).digest('hex'),legacy:true};
 await assert.rejects(storage.saveWorkspaceStudy(localAccess,generated[0]),storage.WorkspaceStorageError);
 assert.equal((await expect(await get(),200)).studies.length,10);
 const legacyRoot=path.join(scratch,'.amphitheater-runs');
 const legacyId=randomUUID(),gatheringId=randomUUID(),orphanId=randomUUID();
 function legacy(id,data){
  fs.mkdirSync(path.join(legacyRoot,id),{recursive:true});const raw=JSON.stringify({...data,id});
  fs.writeFileSync(path.join(legacyRoot,id,'result.json'),raw);return raw;
 }
 process.env.LUV_SITE_REQUIRE_ACCESS='1';process.env.LUV_SITE_ORIGIN=origin;process.env.LUV_SITE_ACCESS_KEY='local-storage-regression-key-'.repeat(2);
 const localAdmin={'x-luv-site-key':process.env.LUV_SITE_ACCESS_KEY};
 const legacyRaw=legacy(legacyId,generated[0]);
 legacy(gatheringId,{...generated[0],request:{...generated[0].request,generator:'source-preserving'}});
 fs.mkdirSync(path.join(legacyRoot,orphanId),{recursive:true});
 await expect(await get(legacyId),404);
 assert.equal(await (await route.GET(request('?id='+legacyId,undefined,localAdmin))).text(),legacyRaw);
 await expect(await get(gatheringId),404);
 assert.equal((await expect(await route.GET(request('',undefined,localAdmin)),200)).studies.length,11);
 // Legacy result files remain discoverable even when summary.json was never written.
 const legacyChild=await expect(await route.POST(request('',{...generated[0].request,workspaceOperation:'regenerate',workspaceParentStudyId:legacyId},localAdmin)),201);
 assert.equal(legacyChild.request.workspaceParentStudyId,legacyId);
 assert.equal(fs.readFileSync(path.join(legacyRoot,legacyId,'result.json'),'utf8'),legacyRaw);

 Object.assign(process.env,{VERCEL:'1',VERCEL_ENV:'production',BLOB_STORE_ID:'mock-private-store'});
 origin='https://workspace.example';cookie=undefined;
 const first=await session();cookie=first;
 const proxySession=await route.GET(new NextRequest('https://internal.example/api/amphitheater',{
  headers:{host:'workspace.example',origin,'x-luv-workspace-session':'initialize'},
 }));
 assert.equal(proxySession.status,204);
 const parent=generated[0],privateId=randomUUID(),access={owner:createHash('sha256').update(first.split('=')[1]).digest('hex'),legacy:false};
 await storage.saveWorkspaceStudy(access,{...parent,id:privateId});
 const privateRaw=await (await get(privateId)).text();
 cookie=undefined;const second=await session();cookie=second;assert.notEqual(first,second);
 await expect(await get(privateId),404);await expect(await get(legacyId),404);
 await expect(await post({...parent.request,workspaceOperation:'regenerate',workspaceParentStudyId:privateId}),404);
 assert.equal((await expect(await get(),200)).studies.length,0);
 cookie=first;
 await expect(await route.POST(request('',inputs[0],{origin:'https://another.example'})),403);
 await expect(await route.GET(request('',undefined,{'x-luv-workspace-protection-check':'1'})),403);
 await expect(await post({...parent.request,workspaceOperation:'regenerate'}),400);
 await expect(await post({...parent.request,workspaceOperation:'new',workspaceParentStudyId:privateId}),400);
 await expect(await post({...parent.request,workspaceOperation:'regenerate',workspaceParentStudyId:privateId,workspaceTypology:'flat-deep-plan-plate'}),400);
 await expect(await post({...parent.request,workspaceOperation:'regenerate',workspaceParentStudyId:privateId,rulesetVersion:'forged'}),409);
 const oldId=randomUUID();
 await storage.saveWorkspaceStudy(access,{...parent,id:oldId,request:{...parent.request,rulesetVersion:'historical'}});
 await expect(await get(oldId),200);
 await expect(await post({...parent.request,workspaceOperation:'regenerate',workspaceParentStudyId:oldId}),409);
 await assert.rejects(storage.saveWorkspaceStudy(access,{...parent,id:privateId}),storage.WorkspaceStorageError);
 assert.equal(await (await get(privateId)).text(),privateRaw);
 for(const record of generated){
  const id=record===parent?privateId:randomUUID();
  if(record!==parent)await storage.saveWorkspaceStudy(access,{...record,id});
  const before=await (await get(id)).text();
  const saved=JSON.parse(before);
  const child=await expect(await post({...saved.request,workspaceOperation:'regenerate',workspaceParentStudyId:id}),201);
  assert(child.validation.passed);assert.equal(child.request.workspaceParentStudyId,id);
  assert.equal(await (await get(id)).text(),before);
  assert((await expect(await get(),200)).studies.some(s=>s.id===child.id));
  console.log('PASS private Blob workflow',record.request.workspaceTypology);
 }
 fault='before';
 let failure=await expect(await post(inputs[0]),503);assert.equal(failure.geometryRejected,false);assert(failure.recovery);
 const countBefore=blobs.size;
 fault='after';
 failure=await expect(await post(inputs[0]),503);assert.equal(failure.geometryRejected,false);
 fault=null;assert.equal(blobs.size,countBefore+1);
 await expect(await get(failure.id),200);
 assert((await expect(await get(),200)).studies.some(s=>s.id===failure.id));
 // Reload the route module to demonstrate persistence independent of its request state.
 const routeFile=require.resolve('../src/app/api/amphitheater/route.ts');delete require.cache[routeFile];route=require(routeFile);
 await expect(await get(privateId),200);
 fault='list';assert.equal((await expect(await get(),503)).code,'WORKSPACE_STORAGE_ERROR');fault=null;
 readFailure=true;await expect(await get(privateId),503);
 failure=await expect(await post({...parent.request,workspaceOperation:'regenerate',workspaceParentStudyId:privateId}),503);
 assert.equal(failure.geometryRejected,false);readFailure=false;
 const invalid=await expect(await post({...inputs[0],field:{width:20,depth:20,height:20},openHall:{mezzanineFaces:4}}),422);
 assert.equal(invalid.geometryRejected,true);
 const remoteLegacyId=randomUUID(),remoteRaw=JSON.stringify({...generated[0],id:remoteLegacyId});
 const legacyBlobKey='amphitheater/v1/'+remoteLegacyId+'/result.json';
 blobs.set(legacyBlobKey,remoteRaw);
 blobs.set('amphitheater/v1/'+gatheringId+'/result.json',JSON.stringify({id:gatheringId,request:{generator:'source-preserving'}}));
 await expect(await get(remoteLegacyId),404);
 process.env.LUV_SITE_ORIGIN=origin;process.env.LUV_SITE_ACCESS_KEY='temporary-test-key-'.repeat(3);
 const adminHeaders={'x-luv-site-key':process.env.LUV_SITE_ACCESS_KEY};
 assert.equal(await (await route.GET(request('?id='+remoteLegacyId,undefined,adminHeaders))).text(),remoteRaw);
 const adminList=await expect(await route.GET(request('',undefined,adminHeaders)),200);
 assert(adminList.studies.some(s=>s.id===remoteLegacyId));
 assert(!adminList.studies.some(s=>s.id===gatheringId));
 const legacyBlobChild=await expect(await route.POST(request('',{...generated[0].request,workspaceOperation:'regenerate',workspaceParentStudyId:remoteLegacyId},adminHeaders)),201);
 assert.equal(legacyBlobChild.request.workspaceParentStudyId,remoteLegacyId);
 assert.equal(blobs.get(legacyBlobKey),remoteRaw);
 delete process.env.LUV_SITE_ORIGIN;delete process.env.LUV_SITE_ACCESS_KEY;
 process.env.VERCEL_ENV='preview';process.env.VERCEL_URL='workspace.example';
 // Preview visitors receive the same ownership boundary as Production visitors.
 await expect(await get(remoteLegacyId),404);
 assert.equal((await expect(await get(),200)).studies.length,0);
 process.env.VERCEL_ENV='production';
 delete process.env.BLOB_STORE_ID;
 assert.equal((await expect(await post(inputs[0]),503)).geometryRejected,false);
 assert.equal(fs.readFileSync(path.join(legacyRoot,legacyId,'result.json'),'utf8'),legacyRaw);
 console.log('PASS ownership, cookies, CSRF, saved parents, immutable writes, pagination, legacy reads and lost-ack recovery');
});
