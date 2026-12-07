import {pointInPolygon} from '../siteDevelopment/geometry';
import type {Point3} from './investigation';

export type PlanPoint=[number,number];
export type RegionalLimit={role:string;cap:number;contours:PlanPoint[][];area:number;delta:number;archivedMax:number;
  max:number;allowance:number;vertices:number;faces:number;highVertices:number;highFaces:number;violations:{face:number;point:Point3}[]};
export type Inheritance={id:string;zoneId:string;zoneOrder:number;name:string;polygon:PlanPoint[];datum:number;
  siteRevision:string;siteFingerprint:string;geometryHash:string;archiveSha256:string;run:string;model:{id:string;scale:number};
  coverage:Record<string,{outsideVertices:number;outsideFaces:number}>;bands:RegionalLimit[];faces:number;vertices:number};
export const heightColors:Record<string,string>={street:'#c48c69',intermediate:'#e5c879',water:'#62babb'};
let pending:Promise<{clusters:Inheritance[]}>|undefined;
export function inheritedSiteConstraints(){
  return pending??=fetch('/architectural-articulation/inherited-heights.json').then(r=>{
    if(!r.ok)throw Error('The saved height-region register could not be opened.');
    return r.json() as Promise<{clusters:Inheritance[]}>;
  }).catch(e=>{pending=undefined;throw e;});
}
export function limitsAt(source:Inheritance,x:number,z:number){
  const p:PlanPoint=[x,z];
  return source.bands.filter(b=>b.contours.reduce((inside,r)=>pointInPolygon(p,r)?!inside:inside,false)||
    b.contours.some(r=>r.some(([a,c],i)=>{
      const [u,v]=r[(i+1)%r.length],dx=u-a,dz=v-c,t=Math.min(1,Math.max(0,((x-a)*dx+(z-c)*dz)/(dx*dx+dz*dz||1)));
      return Math.hypot(x-a-t*dx,z-c-t*dz)<=.002;
    })));
}
