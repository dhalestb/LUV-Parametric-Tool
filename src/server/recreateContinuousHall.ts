import {randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';
import {continuousHallDefaults, continuousHallPoses} from '../components/continuousHallStudy10';
import {continuousHallRevision, readContinuousHallSettings} from '../components/continuousHallSettings';
import type {AmphitheaterRequest, AmphitheaterResult} from '../components/amphitheaterInteractiveTypes';

const execute = promisify(execFile);

export async function recreateContinuousHall(id: string, sourceId: string = randomUUID(), parentStudyId?: string, snapshot?: unknown, signal?: AbortSignal) {
  const settings = readContinuousHallSettings(snapshot) ?? continuousHallDefaults();
  const source = continuousHallPoses(settings);
  const provenance = {architectureRevision:continuousHallRevision, proofStudyId:'1765eba0-d4e5-4549-8f16-c648d47116df',
    proofArchitectureId:'d8dd7d39-3992-45f1-8fe8-8ecda105f299', ...(parentStudyId && {parentStudyId})};
  const request: AmphitheaterRequest & {proof:'lobby';lobbyTypology:string;engineRevision:string} = {
    proof:'lobby', typologyName:'Continuous Hall Lobby', generator:'source-preserving', organization:'proximity',
    articulationElevation:'feature', articulation:0.75, field:settings.field, preferredFeet:settings.preferredFeet,
    population:source.length, sourceId, sourceName:'Continuous Hall Lobby · '+source.length+' letters', source,
    lobbyTypology:'continuous-hall-lobby',engineRevision:'bf7fc3c',
    sourceSnapshot:{operation:'generate-continuous-hall', lobbyTypology:'continuous-hall-lobby',basePlane:'floor-xy',
      activeLetters:settings.activeLetters, continuousHallSettings:settings, ...provenance},
  };
  const dir=await mkdtemp(path.join(tmpdir(),'luv-continuous-hall-'));
  try {
    const file=path.join(dir,'request.json');
    await writeFile(file,JSON.stringify(request));
    await execute(process.execPath,[path.join(process.cwd(),'scripts/amphitheater-interactive-worker.cjs'),file,dir],
      {windowsHide:true,timeout:120000,maxBuffer:4000000,signal});
    const result: AmphitheaterResult=JSON.parse(await readFile(path.join(dir,'result.json'),'utf8'));
    if(!result.validation.passed || result.sourceCount!==source.length)throw Error('Continuous Hall failed mesh validation.');
    if(Math.abs(result.bounds.min[2])>1e-5)throw Error('Continuous Hall does not meet the bottom XY plane.');
    if(Math.abs(result.bounds.max[2]-settings.field.height)>1e-5)throw Error('Continuous Hall roof does not reach the top of the field.');
    return {...result,id,provenance};
  } finally {
    await rm(dir,{recursive:true,force:true});
  }
}
