require('./ts-test-register.cjs');
const dir='../src/components/evaluations-v50e47fa/v4/';
const {buildV4Context,V4_EVALUATORS}=require(dir+'evaluateV4.ts');
const {buildRefinementContext,refinementResults}=require(dir+'refinedEvaluations.ts');
const {createRefinedReview,refinedCentralizedResult}=require(dir+'refinedCentralized.ts');
const versions=require('../src/components/evaluations-v50e47fa/descriptorVersion.ts');
const ids=['openVolume','visuallyConnected','circulationActivated','verticallyIntegrated','centralized'];
const selectedLayers=/^(ref-ov-primary|ref-ov-other|ref-vc-blue|ref-vc-point|ref-vc-arrows|ref-ca-coverage|ref-ca-interface|ref-ca-route|ref-vi-air|ref-vi-floor|ce-gathering|ref-ce-proposals|ref-ce-potential|ce-proposed-approaches)$/;
function drawing(d){
 return d.evidence.layers.filter(l=>selectedLayers.test(l.id)).map(l=>{
 const t=Array.from(l.triangles??[]),triangles=[];
 // A display sample only. Full geometry and all rays feed the evaluation.
 const stride=Math.max(1,Math.ceil(t.length/(9*1200)));
 for(let i=0;i<t.length;i+=9*stride)triangles.push(...t.slice(i,i+9));
 return {id:l.id,label:l.label,color:l.color,triangles,lines:[...(l.polylines??[]),...(l.segments??[]).map(v=>[v.a,v.b]),...(l.arrows??[]).map(v=>[v.a,v.b])].slice(0,250),points:(l.points??[]).slice(0,100),stride};
 });
}
function evaluate(mesh,id){
 const faces=[];for(let i=0;i<mesh.indices.length;i+=3)faces.push({vertices:mesh.indices.slice(i,i+3)});
 const source={positions:mesh.positions,faces,unitScale:1,up:'y'};
 const ctx=buildV4Context(source,id,{includeTopDecks:true});
 const published=V4_EVALUATORS.filter(fn=>ids.includes(fn.name)).map(fn=>fn(ctx));
 const context=buildRefinementContext(source,id), refined=refinementResults(context,published);
 const review=createRefinedReview(context,{geometryHash:ctx.mesh.sourceHash,sourceId:id,filename:id,unit:'ft',up:'y'});
 const ce=refinedCentralizedResult(context,review),m=d=>d.evidence.measurements;
 const [ov,vc,ca,vi]=refined, area=m(published.find(d=>d.id==='openVolume'));
 const grades=list=>Object.fromEntries(list.filter(d=>d.id!=='centralized').map(d=>[d.id,d.available?d.absoluteScore:null]));
 return {published:{...grades(published),centralized:null},refined:{...grades(refined),centralized:null},
 graphDiagnostic:published.find(d=>d.id==='centralized')?.absoluteScore??null,settings:{unit:'ft',up:'y',includeTopDecks:true},
 versions:{published:[versions.OPEN_VOLUME_ALGORITHM_VERSION,...Array(3).fill(versions.DESCRIPTOR_ALGORITHM_VERSION),'centralized-area-v4.0.0'],refined:versions.REFINEMENT_VERSIONS},
 measures:{dominant:area.continuousFieldFloorFt2,combined:area.totalQualifyingFloorFt2,air:area.largestSampledClearFt3,doubleArea:m(vi).doubleHeightFt2,doubleAir:m(vi).doubleHeightFt3,verifiedFloor:m(ov).verifiedFloorFt2,
 sight:m(vc).clearRayPercent,walk:m(ca).connectedFloorFt2,approaches:m(ca).reachedGatheringFootprints,integrated:m(ca).integratedGatheringFootprints},
 drawings:Object.fromEntries([...refined,ce].map(d=>[d.id,drawing(d)])),
 floors:ce.floorResults.map(f=>({level:f.level,status:f.status,area:f.centralized?.verifiedFloorFt2,primaryProposal:f.centralized?.primaryProposal,
 candidates:(f.candidates??[]).map(v=>({region:v.region,area:v.area,percent:v.percent,levelArea:v.levelUsableArea,status:v.focalStatus})),approaches:[...(f.centralized?.verified??[]),...(f.centralized?.potential??[])],reachableConfirmed:null})),
 sourceHash:ctx.mesh.sourceHash};
}
module.exports={evaluate,ids};
