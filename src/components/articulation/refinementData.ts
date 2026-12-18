import type {Study,StudyMesh,StudyGeometry,ElementMesh} from './productionTwoData';
import type {ImportedObj} from '../lattice/types';
import {readVersion} from './productionTwoData';
export const root='/architectural-articulation/production-2a1/v1/';
export const descriptors={openVolume:'Open Volume',visuallyConnected:'Visually Connected',circulationActivated:'Circulation Activated',verticallyIntegrated:'Vertically Integrated',centralized:'Centralized'};
export type Code=keyof typeof descriptors;
export type RecordRef={file:string;sha256:string};
export type Entry=RecordRef&{study:Study;baseline:RecordRef&{root:string};recommended:string|null;scope:number[][][]};
type Solid=StudyMesh&{mergeFromVert?:number[];mergeToVert?:number[]};
type Point=[number,number,number];
type Layer={id:string;label:string;color:string;triangles:number[];points:Point[];lines:Point[][];stride:number};
export type State={published:Record<Code,number|null>;refined:Record<Code,number|null>;versions:{published:string[];refined:Record<string,string>};measures:Record<string,number>;drawings:Record<Code,Layer[]>;floors:{level:number;area:number;primaryProposal:number|null;candidates:{region:number;area:number;percent:number;status:string}[];approaches:Point[][][];reachableConfirmed:null}[]};
export type Form={id:string;notes:string[];floors:{level:number;gross:number;net:number;added:number;previousGross:number;previousNet:number}[];parts:{id:string;role:string;storey:number;mesh:string}[];retained:string;state:State;validation:{limits:number;air:{id:string;y:number;rings:number[][][];area:number;height:number;blocked:number}[];checks:{id:string;area:number;height:number;pass:boolean}[];treads:{pass:boolean}[]}};
export type Revision={schema:number;source:State;developed:State;forms:Form[];pool:Record<string,Solid>;ablations:{name:string;removed:string[];measures:Record<string,number>}[];pierIds:string[];recommended:string|null;ranking:string;sourceScope:number[][][];originalIs2A:boolean};
export function assemble(base:StudyGeometry,rev:Revision,form:Form):StudyGeometry{
 const mesh=(key:string)=>key==='retained'?(base.retained??base.original):/^b\d+$/.test(key)?base.parts[Number(key.slice(1))]:rev.pool[key];
 return {...base,retained:mesh(form.retained),parts:form.parts.map(p=>({...mesh(p.mesh),id:p.id,role:p.role,storey:p.storey}) as ElementMesh)};
}
export type ReviewTopology=Record<string,{refs:number[];extra:number[];indices:number[]}>;
export type GatheringProposals=Record<string,import('../evaluations-v50e47fa/v4/spatialVerification').SpatialVerification>;
export async function loadGathering(study:string,signal:AbortSignal){
 const refs=await readVersion<Record<string,RecordRef>>('gathering.json',signal,undefined,root);
 return readVersion<GatheringProposals>(refs[study].file,signal,refs[study].sha256,root);
}
export async function loadReviewTopology(study:string,signal:AbortSignal){
 const refs=await readVersion<Record<string,RecordRef>>('reviews.json',signal,undefined,root);
 return readVersion<ReviewTopology>(refs[study].file,signal,refs[study].sha256,root);
}
export function reviewMesh(geometry:StudyGeometry,s:Study,id:string,original:boolean,states:ReviewTopology):ImportedObj{
 let positions:Float32Array,indices:ArrayLike<number>;
 if(original){positions=new Float32Array(geometry.original.positions);indices=geometry.original.indices;}
 else{

  const topology=states[id.slice(id.lastIndexOf('-')+1)];if(!topology)throw Error('Missing reviewed geometry state.');
  const pool=[geometry.retained??geometry.original,...geometry.parts].flatMap(m=>m.positions);
  positions=new Float32Array(3*topology.refs.length);
  for(const [i,ref] of topology.refs.entries()){const a=ref<0?topology.extra:pool,j=3*(ref<0?-1-ref:ref);positions.set([a[j],a[j+1],a[j+2]],3*i);}
  indices=topology.indices;
 }
 const faces=[];for(let i=0;i<indices.length;i+=3)faces.push({vertices:[indices[i],indices[i+1],indices[i+2]],normals:null});
 return {id,filename:id+'.obj',positions,faces,normals:new Float32Array(),upAxis:'y',suggestedSlotId:null,groups:[{name:s.field,faceStart:0,faceCount:faces.length}]};
}
