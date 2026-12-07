import type {Point3} from './investigation';

export const versionRoot='/architectural-articulation/production-2a/v1/';
export type StudyMesh={positions:number[];indices:number[]};
export type ElementMesh=StudyMesh & {id:string;role:string;storey:number};
export type StudyGeometry={version:number;metrics:{id:string};parent:string;parentGeometry:string;parts:ElementMesh[];original:StudyMesh;retained:StudyMesh};
export type FloorResult={top:number;gross:number;priorClear:number;clear:number;reconstructed:number;added:number;net:number;circulation:number;service:number;withheld:number;outside:number;roofed:number};
export type Study={
 id:string;parent:string;hash:string;file:string;sha256:string;title:string;field:string;kind:string;objectives:string;program:string[];types:string[];
 center:Point3;angle:number;level:number;roof:number;datum:number;localBounds:{min:Point3;max:Point3};
 tracedArea:number;traceSources:string[];removedVolume:number;retainedVolume:number;addedSolidVolume:number;sourceCount:number;letterCount:number;
 ledger:FloorResult[];routeEnds?:[number,number][];caps:{role:string;cap:number;max:number|null;violations:number}[];
 probes:{id:string;width:number;height:number;length:number;volume:number;beforeObstruction:number;afterObstruction:number;unsupported:number;route:boolean;points:number[][][]}[];
 sight:{label:string;length:number;original:boolean;developed:boolean}[];
 stairs:{blocked:number;unsupported:number}[];
 reference:{name:string;form:string;scores:(number|null)[]}[];
};
export type Inventory={rows:number[][];classes:string[];counts:number[][];columns:number;uncertain:number};
export type Parent={id:string;name:string;hash:string;file:string;sha256:string;columns:number;uncertain:number;priorFields:number;sheltered:number;terrace:number;counts:number[][];classes:string[]};
export type Collection={version:number;clusters:Parent[];studies:Study[]};
export const inventoryColors=['#69c4a2','#e4c575','#e18369','#87bde0','#998cc5','#65c5ce','#ab9c84','#c3cf8e','#64737a'];
export const elementColors:Record<string,string>={floor:'#dfd4b9',circulation:'#90b9a8',stair:'#94bcad',structure:'#815f50',envelope:'#e2d8c2',partitions:'#c5b9ac',roof:'#efe4c9',glazing:'#9ed8df',services:'#c39170'};
export async function readVersion<T>(file:string,signal:AbortSignal,expected?:string,root=versionRoot):Promise<T>{
 const response=await fetch(root+file,{signal});
 if(!response.ok)throw Error('Could not load '+file+' ('+response.status+')');
 if(!expected)return response.json();
 const bytes=await response.arrayBuffer();
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
 if(digest!==expected)throw Error('Study file checksum mismatch: '+file);
 return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}
