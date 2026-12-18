// Rebuild polygon placement assets with the same generator as the Lobby Proof preview.
require('./ts-test-register.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{gzipSync}=require('node:zlib');
const {siteAxes,project}=require('./build-allocated-studies.cjs');
const {recreateContinuousHall}=require('../src/server/recreateContinuousHall.ts');
const reference=require('../src/components/polygonExperiment/continuous-hall-reference.json');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');

async function main(){
  const api=await require('manifold-3d/manifold.js').default();api.setup();
  const type='continuous-hall-lobby',settings=reference.request.sourceSnapshot.continuousHallSettings;
  const output=path.join(__dirname,'../public/allocated-studies',type),hashes={};
  fs.mkdirSync(output,{recursive:true});
  for(let count=2;count<=reference.sourceCount;count++){
    const result=await recreateContinuousHall(reference.id,reference.request.sourceId,undefined,
      {continuousHallSettings:{...settings,population:count}});
    if(count===reference.sourceCount){
      assert.equal(hash(JSON.stringify(result.architecture)),reference.architectureHash);
      assert.equal(hash(JSON.stringify(result.letters)),reference.lettersHash);
    }
    const architecture=siteAxes(result.architecture);
    const letters=result.letters.map((l,i)=>({id:l.id,letter:result.request.source[i].letter,
      nominalSizeFeet:result.request.source[i].scale*.92,mesh:siteAxes(l.mesh)}));
    const components=result.components.map(c=>({...c,mesh:siteAxes(c.mesh)}));
    const footprint=project(api,architecture),pieces=letters.map(l=>project(api,l.mesh));
    const source=api.CrossSection.union(pieces),combined=source.add(footprint),hull=combined.hull();
    const data={type,datum:0,envelope:hull.toPolygons()[0],metrics:{sourceArea:source.area(),footprintArea:footprint.area()},
      architecture,letters,components,provenance:{lobbyStudyId:reference.lobbyStudyId,architectureStudyId:reference.id,
        studyNumber:reference.studyNumber,variant:reference.variant,architectureRevision:result.provenance.architectureRevision,
        population:count,selfIntersectionPairs:result.validation.selfIntersectionPairs}};
    for(const shape of [hull,combined,source,footprint,...pieces])shape.delete();
    const bytes=Buffer.from(JSON.stringify(data)),key=settings.field.height+'-'+count;
    fs.writeFileSync(path.join(output,key+'.json.gz'),gzipSync(bytes,{level:9}));
    hashes[key]=hash(bytes);
  }
  fs.writeFileSync(path.join(__dirname,'../src/components/polygonExperiment/continuous-hall-studies.json'),JSON.stringify(hashes,null,2)+'\n');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
