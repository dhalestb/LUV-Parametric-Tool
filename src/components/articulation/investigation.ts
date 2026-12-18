export type Point3 = [number, number, number];
export type Condition = 'Corner' | 'Edge' | 'Internal';
export type Region = {
  id:string;typology:string;condition:Condition;basis:'inferred'|'named';walk:Point3[];waterFt:number;covered:boolean;center:Point3;angle:number;area:number;
  minHead:number|null;meanSight:number;nearby:string[];nearbyForms:string[];neighbours:{id:string;area:number}[];sectionTarget?:string;sources:string[];letters:string[];cells:[number,number][];
};
export type Cluster = {
  id:string;name:string;zoneId:string;hash:string;orientationHash:string;datum:number;scale:number;polygon:[number,number][];
  bands:{role:string;capFeet:number;builtFeet:number}[];typologies:{id:string;name:string;share:number}[];
  triangles:number;components:number;outside:number;placement:{samples:number;parcelOutside:number;zoneOutside:number;excluded:number};regions:Region[];
};
export const descriptors=['Open Volume','Visually Connected','Circulation Activated','Vertically Integrated','Centralized'];
export const globalPriorities=[4,5,5,5,4];
export const profiles=[
  {name:'Biotechnology & healthcare',short:'Biotech',color:'#62c6b2',values:[2,2,3,2,2],forms:['linear-edge-gallery','room-within-volume'],level:2,goal:1000,program:'Modular laboratories and controlled research suites',gate:'Separate clean and public access. Establish exhaust, waste and a dedicated service riser.'},
  {name:'Finance & fintech',short:'Finance',color:'#ad9ae0',values:[2,3,3,2,5],forms:['room-within-volume','void-field'],level:3,goal:800,program:'Secure offices, private meetings and international business suites',gate:'Verify an enclosed suite, acoustic separation and a controlled approach to shared meetings.'},
  {name:'Technology & software',short:'Technology',color:'#70b8e8',values:[4,5,5,5,4],forms:['vertical-walls','void-field'],level:4,goal:1000,program:'Flexible software workplaces and presentation terraces',gate:'Connect terraces to accessible work floors. Check shading, cooling and network distribution.'},
  {name:'Manufacturing & robotics',short:'Fabrication',color:'#eaaa68',values:[5,4,4,2,2],forms:['flat-deep-plan-plate','linear-edge-gallery'],level:1,goal:2000,program:'Fabrication, robotics testing and adaptable production bays',gate:'Verify loading access, vibration isolation, clear spans and floor load capacity.'},
  {name:'Architecture, construction & real estate',short:'Design studios',color:'#d386ae',values:[4,5,4,4,3],forms:['void-field','vertical-walls'],level:3,goal:800,program:'Design studios, material galleries and collaborative project rooms',gate:'Provide daylight control, pin-up walls, material storage and a route for moving models.'},
];
export const sections=['Client & Descriptor Profiles','Client Suitability','Program Distribution','Occupiable Geometry','Structure & Envelope','Circulation & Cores','Corner, Edge & Internal Clusters','Architectural Drawings & Exports'];
export const modes=['Original architecture','Original typologies','Individual suitability','Combined suitability','Program distribution','Recoverable floors','Existing and potential circulation','Candidate clusters','Section planes','Inherited height regions','Development potential','Required modifications'] as const;
export type Mode=typeof modes[number];
export const typeNames:Record<string,string>={'vertical-walls':'Stepped Amphitheater','linear-edge-gallery':'Linear Edge Gallery','flat-deep-plan-plate':'Flat-Deep Plan Plate','room-within-volume':'Room Within Volume','vertical-void-lobby':'Vertical Void Lobby','compressed-sequential-lobby':'Compressed Sequential Lobby','linear-gallery-lobby':'Linear Gallery Lobby','void-field':'Void Field'};
export const typeColors:Record<string,string>={'vertical-walls':'#b691d0','linear-edge-gallery':'#699fb3','flat-deep-plan-plate':'#d4a26f','room-within-volume':'#68b5a5','vertical-void-lobby':'#db938c','compressed-sequential-lobby':'#8fa6df','linear-gallery-lobby':'#b4ba76'};
export const band=(r:Region,datum:number)=>1+Math.max(0,Math.round((r.center[1]-datum)/15));
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
export function evidence(r:Region,sector:number,datum:number) {
  const p=profiles[sector], preference=p.forms.indexOf(r.typology);
  // Only area and local sight radius have direct observations. The remaining three descriptors
  // require verified circulation, inter-floor or whole-building graph evidence.
  const area=clamp(.75*r.area/p.goal), sight=clamp(r.meanSight/45);
  const physical=(area*p.values[0]+sight*p.values[1])/(p.values[0]+p.values[1]);
  const affinity=preference===0?1:preference===1?.75:r.nearby.some(t=>p.forms.includes(t))?.4:0;
  const level=Math.max(0,1-Math.abs(band(r,datum)-p.level)*.35);
  const total=.4*physical+.25*affinity+.15*level+.2*(r.covered?1:0);
  return {total,area,sight,affinity,level};
}
export type Field={r:Region;c:Cluster};
export const order=(v:Field[],fn:(v:Field)=>number)=>v.slice().sort((a,b)=>fn(b)-fn(a)||a.r.id.localeCompare(b.r.id));
export function combinedFit({r,c}:Field,sectors:number[],whole:boolean){
    const fit=sectors.reduce((s,i)=>s+evidence(r,i,c.datum).total,0)/Math.max(1,sectors.length);
    if(!whole)return fit;
    const shared=(globalPriorities[0]*clamp(r.area/2000)+globalPriorities[1]*clamp(r.meanSight/45))/(globalPriorities[0]+globalPriorities[1]);
    return .5*fit+.3*shared+.2*clamp((r.nearby.length-1)/2);
}
export function priority(fields:Field[],sectors:number[],whole:boolean){
  return order(fields,f=>combinedFit(f,sectors,whole));
}
export function forumValue({r,c}:Field){
  return .35*clamp(r.area/2000)+.25*clamp((r.nearby.length-1)/2)+.15*clamp(r.meanSight/45)+.15*Number(band(r,c.datum)===1)+.1*Number(r.covered);
}
export function shortlist(fields:Field[]){
  const out:Field[]=[];
  for(const condition of ['Corner','Edge','Internal']){
    const subset=fields.filter(({r})=>r.condition===condition&&r.neighbours.reduce((sum,n)=>sum+n.area,0)>=300&&r.nearby.length>=2);
    const ranked=order(subset,f=>condition==='Edge'?.35*forumValue(f)+.65*clamp(1-f.r.waterFt/300):forumValue(f));
    const accepted:Field[]=[];
    for(const item of ranked){
      if(accepted.every(v=>Math.hypot(v.r.center[0]-item.r.center[0],v.r.center[2]-item.r.center[2])>=40))accepted.push(item);
      if(accepted.length===3)break;
    }
    out.push(...accepted);
  }
  return out;
}
export function distribution(fields:Field[]){
  const use=new Map<string,number>();
  // Reserve one credible ground gathering field per aggregation, then find a distinct
  // provisional test fit for each sector before allocating other eligible fields.
  for(const c of new Set(fields.map(f=>f.c))){
    const best=order(fields.filter(f=>f.c===c&&band(f.r,c.datum)===1&&f.r.area>=800&&f.r.nearby.length>=2),forumValue)[0];
    if(best)use.set(best.r.id,5);
  }
  for(const i of [3,0,1,2,4]){
    const options=fields.filter(f=>!use.has(f.r.id)&&f.r.covered&&f.r.area*.8>=300);
    const best=priority(options,[i],false)[0];
    if(best&&evidence(best.r,i,best.c.datum).total>=.42)use.set(best.r.id,i);
  }
  for(const f of fields){
    if(use.has(f.r.id))continue;
    if(!f.r.covered||f.r.area*.8<300){use.set(f.r.id,f.r.covered?6:5);continue;}
    const ranked=profiles.map((_,i)=>evidence(f.r,i,f.c.datum).total);
    use.set(f.r.id,Math.max(...ranked)>=.42?ranked.indexOf(Math.max(...ranked)):6);
  }
  return use;
}
export type PlaneStudy={id:string;title:string;candidate:string;source:string;hash:string;aggregation?:string;contextSources?:{id:string;hash:string}[];originalFrame?:boolean;center:Point3;angle:number;clip:number;reverse:boolean;isolate:boolean;plan:boolean};
export const studyKey='architectural-articulation/production-1/sections/v1';
export function validStudy(s:unknown):s is PlaneStudy{
  if(!s||typeof s!=='object')return false;
  const v=s as PlaneStudy;
  return [v.id,v.title,v.candidate,v.source,v.hash].every(x=>typeof x==='string')&&Array.isArray(v.center)&&v.center.length===3&&v.center.every(Number.isFinite)&&Number.isFinite(v.angle)&&Number.isFinite(v.clip)&&[v.reverse,v.isolate,v.plan].every(x=>typeof x==='boolean')&&(v.aggregation===undefined||typeof v.aggregation==='string')&&(v.contextSources===undefined||(Array.isArray(v.contextSources)&&v.contextSources.every(k=>k&&typeof k.id==='string'&&typeof k.hash==='string')));
}
export function translated(p:Point3,offset:Point3):Point3{return [p[0]+offset[0],p[1]+offset[1],p[2]+offset[2]];}
export function normal(angle:number,reverse=false):Point3{const a=angle*Math.PI/180,k=reverse?-1:1;return [Math.cos(a)*k,0,Math.sin(a)*k];}

