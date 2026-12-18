import {NextRequest,NextResponse} from 'next/server';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {LOBBY_ENGINES,LOBBY_GENERATORS,lobbyId,lobbyEngine,recordedLobbyEngine} from '@/components/lobbyEngineVersions';
import manifests from '@/server/lobbyEngineManifest.json';
import {recordedLobbySpacingRevision,hasFixedLobbySpacing,measureLobbySourceSpacing,measureLobbyMeshSpacing,assertLobbySpacing} from '@/components/lobbySpacingRules';
import {resolveLobbyPlacementRevision,measureContinuousStudy87Placement,assertContinuousStudy87Placement} from '@/components/lobbyPlacementRules';
import {listLobbyStudies,LobbyStorageError,parseLobbyStudy,readLobbyStudy,saveLobbyStudy,hasLobbyBlobStorage,validLobbyStudyId} from '@/server/lobbyStudyStorage';
import {lobbyStudyAccess,privateHeaders} from '@/server/lobbyStudyAccess';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=300;
const run=promisify(execFile);
const names:Record<string,string>={'vertical-void-lobby':'Vertical Void Lobby','compressed-sequential-lobby':'Compressed Sequential Lobby','continuous-hall-lobby':'Continuous Hall Lobby','topographic-ground-field-lobby':'Topographic Lobby','linear-gallery-lobby':'Linear Gallery Lobby'};
const state=globalThis as typeof globalThis&{lobbyPrivateRunning?:boolean};
export async function GET(req:NextRequest){
 const access=await lobbyStudyAccess(req);if(access instanceof Response)return access;
 const id=req.nextUrl.searchParams.get('id');
 try{
  if(id===null)return NextResponse.json({studies:await listLobbyStudies(access),visibility:access.kind},{headers:privateHeaders});
  if(!validLobbyStudyId(id))return NextResponse.json({error:'Invalid generated study ID'},{status:400,headers:privateHeaders});
  const raw=await readLobbyStudy(access,id);
  if(raw===null)return NextResponse.json({error:'Generated study not found'},{status:404,headers:privateHeaders});
  return new Response(raw,{headers:{...privateHeaders,'Content-Type':'application/json'}});
 }catch(e){
  if(e instanceof LobbyStorageError)return storageFailure(e);
  throw e;
 }
}
function storageFailure(error:LobbyStorageError){
 return NextResponse.json({error:error.message,code:'LOBBY_STORAGE_ERROR',geometryRejected:false,previousStudyRetained:true},{status:503,headers:privateHeaders});
}
export async function POST(req:NextRequest){
 const access=await lobbyStudyAccess(req);if(access instanceof Response)return access;
 if(state.lobbyPrivateRunning)return NextResponse.json({error:'Another Lobby mesh is being validated. Retry after it finishes.'},{status:409});
 let out:string|undefined;state.lobbyPrivateRunning=true;
 let stage:'request'|'geometry'|'worker'='request';
 try{
 hasLobbyBlobStorage();
 const body=await req.text();if(body.length>2_000_000)throw Error('Source request exceeds 2 MB.');
const r=JSON.parse(body),type=lobbyId(r.lobbyTypology);
let engine=r.engineRevision===undefined?LOBBY_GENERATORS[type].engine:lobbyEngine(r.engineRevision);
let parent;
if(r.operation==='regenerate'||r.parentStudyId!==undefined){
if(r.operation!=='regenerate'||typeof r.parentStudyId!=='string'||!validLobbyStudyId(r.parentStudyId))throw Error('Regeneration requires the saved parent study identity.');
const raw=await readLobbyStudy(access,r.parentStudyId);
if(raw===null)return NextResponse.json({error:'Saved parent unavailable. Approved references cannot be regenerated in place.',geometryRejected:false,previousStudyRetained:true},{status:404,headers:privateHeaders});
parent=parseLobbyStudy(r.parentStudyId,raw);
if(parent.request.sourceSnapshot?.lobbyTypology!==type)throw Error('Regeneration cannot change the parent Lobby typology.');
const recorded=recordedLobbyEngine(parent);
if(r.engineRevision!==undefined&&engine!==recorded)throw Error('Regeneration must use the saved engine revision '+recorded+'. Create a new design to use another revision.');
engine=recorded;}
else if(engine!==LOBBY_GENERATORS[type].engine)throw Error('New designs must use the verified engine for this Lobby typology. Historical revisions require a saved parent and Regenerate Architecture.');
const requestedSpacing=recordedLobbySpacingRevision({request:r});
const spacingRevision=parent?recordedLobbySpacingRevision(parent):requestedSpacing;
if(parent&&requestedSpacing!==undefined&&requestedSpacing!==spacingRevision)throw Error('Regeneration must retain the saved spacing revision. Create a new design to use updated spacing.');
if(spacingRevision&&!hasFixedLobbySpacing(type))throw Error('Fixed Lobby spacing is registered only for Continuous Hall and Linear Gallery.');
const spacingMode=parent&&(parent.provenance?.spacingMode==='edited-source'||JSON.stringify(parent.request.source)!==JSON.stringify(r.source))?'edited-source':'automatic';
const placementRevision=resolveLobbyPlacementRevision(type,r,parent);
const placementMode=parent&&(parent.provenance?.placementMode==='edited-source'||JSON.stringify(parent.request.source)!==JSON.stringify(r.source))?'edited-source':'automatic';
const version=LOBBY_ENGINES[engine],packageRoot=path.join(process.cwd(),'vendor',version.package);
stage='worker';
for(const f of manifests[engine])if(createHash('sha256').update(await readFile(path.join(packageRoot,f.file))).digest('hex')!==f.sha256)throw Error('Verified Lobby source integrity failed: '+f.file);
stage='request';
if(!names[r.lobbyTypology])throw Error('Choose one of the five registered Lobby typologies.');
 if(!r.field||!['width','depth','height'].every(k=>[20,40,60].includes(r.field[k])))throw Error('Field dimensions must be 20, 40 or 60 ft.');
 if(!(Number.isFinite(r.preferredFeet)&&r.preferredFeet>0))throw Error('Preferred letter size must be positive.');
 if(!Array.isArray(r.source)||r.source.length<2)throw Error('At least two source letters are required.');
 if(r.population!=='auto'&&r.population!==r.source.length)throw Error('Requested and actual source populations differ.');
 for(const p of r.source){if(!['L','U','V'].includes(p.letter)||!['x','y','z','rx','ry','rz','scale','scaleX','scaleY','scaleZ'].every(k=>Number.isFinite(p[k]))||[p.scale,p.scaleX,p.scaleY,p.scaleZ].some(v=>v<=0)||p.rotationOrder&&!['XYZ','ZYX'].includes(p.rotationOrder))throw Error('L/U/V source poses require finite coordinates, valid rotation order and positive scales.');}
 stage='geometry';
 if(spacingRevision&&spacingMode==='automatic')assertLobbySpacing(measureLobbySourceSpacing(type,r.source,engine));
 if(placementRevision&&placementMode==='automatic')assertContinuousStudy87Placement(r.source);
 const id=randomUUID();
 const request={...r,engineRevision:engine,proof:'lobby',typologyName:names[r.lobbyTypology],generator:'source-preserving',articulationElevation:'feature',sourceId:randomUUID(),sourceName:r.sourceName||names[r.lobbyTypology],sourceSnapshot:{...r.sourceSnapshot,...(spacingRevision?{spacingRuleRevision:spacingRevision}:{}),...(placementRevision?{placementRuleRevision:placementRevision}:{}),lobbyTypology:r.lobbyTypology,engineRevision:engine,engineSHA256:version.engineSHA256,sourceCommit:version.sourceCommit,adapter:'isolated-lobby-v2'}};
 stage='worker';
 out=await mkdtemp(path.join(tmpdir(),'luv-lobby-private-'));await writeFile(path.join(out,'request.json'),JSON.stringify(request));
 try{
  await run(process.execPath,[path.join(packageRoot,'scripts/amphitheater-interactive-worker.cjs'),path.join(out,'request.json'),out],{cwd:process.cwd(),windowsHide:true,timeout:180000,maxBuffer:4000000});
 }catch(e){
  const diagnostic=String((e as {stderr?:string}).stderr??'');
  if(diagnostic.includes('Exported geometry rejected:')&&diagnostic.includes('ERR_ASSERTION')){
   stage='geometry';throw Error('The exported Lobby mesh failed native geometric validation.');
  }
  const rejection=diagnostic.match(/^Error: (Letter \d+ extends outside the selected field[^\r\n]*|The lobby envelope has no solid[^\r\n]*|Lobby envelope export failed[^\r\n]*|A source lacks a visible contour surface[^\r\n]*)/m);
  if(rejection){stage='geometry';throw Error(rejection[1]);}
  throw e;
 }
 const result=JSON.parse(await readFile(path.join(out,'result.json'),'utf8'));
 stage='geometry';
 if(!result.validation?.passed||JSON.stringify(result.request.source)!==JSON.stringify(r.source)||(result.letters.length!==r.source.length||result.sourceCount!==r.source.length))throw Error('Validated result did not preserve the requested source configuration.');
 if(spacingRevision){result.sourceSpacingValidation={...measureLobbyMeshSpacing(type,r.source,result.letters),mode:spacingMode};if(spacingMode==='automatic')assertLobbySpacing(result.sourceSpacingValidation);}
 if(placementRevision)result.sourcePlacementValidation={...measureContinuousStudy87Placement(r.source),mode:placementMode};
 result.id=id;result.warnings=[...(result.warnings??[]),'Versioned Lobby engine '+engine+'. New derivative; approved references remain immutable.'];result.provenance={sourceCommit:version.sourceCommit,engineRevision:engine,engineSHA256:version.engineSHA256,packageManifestSHA256:createHash('sha256').update(JSON.stringify(manifests[engine])).digest('hex'),typology:r.lobbyTypology,adapter:'isolated-lobby-v2',approvedFinal:false,...(spacingRevision?{spacingRuleRevision:spacingRevision,spacingMode}:{}),...(placementRevision?{placementRuleRevision:placementRevision,placementMode}:{}),...(r.parentStudyId?{parentStudyId:r.parentStudyId}:{})};
 const raw=JSON.stringify(result);
 await saveLobbyStudy(access,id,raw);
 return new Response(raw,{status:201,headers:{...privateHeaders,'Content-Type':'application/json'}});
 }catch(e){
  if(e instanceof LobbyStorageError)return storageFailure(e);
  const error=stage==='worker'?'Lobby geometry processing could not complete.':e instanceof Error?e.message:String(e);
  return NextResponse.json({error,geometryRejected:stage==='geometry',previousStudyRetained:true},{status:stage==='worker'?500:stage==='geometry'?422:400,headers:privateHeaders});
 }
 finally{
  state.lobbyPrivateRunning=false;
  if(out&&path.dirname(out)===tmpdir()&&path.basename(out).startsWith('luv-lobby-private-'))
   await rm(out,{recursive:true,force:true}).catch(()=>console.warn('Temporary Lobby worker directory cleanup failed.'));
 }
}
