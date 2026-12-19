import type {CrossSection,ManifoldToplevel} from 'manifold-3d';
import type {OfficePlan,OfficePlate,Pt} from '../workspace-rules/contracts';
import type {IntersectionPlacement as Pose} from '../architecturalConnections';
import {openHallMezzanineBand,nudgePlacementIntoField,openHallFilledLPocketPolygon,openHallPillarRoofGuideSize,MEZZANINE_MIN_WIDTH,OPEN_HALL_OPENING_TARGET,OPEN_HALL_COLUMN_GRID_SPACINGS,OPEN_HALL_ENTRY_WIDTH,OPEN_HALL_OPENING_MIN,OPEN_HALL_OPENING_MAX} from '../workspace-rules/open-hall-workspace';
import {hallDefaults} from './protoWorkspace';
import {letterBounds} from '../workspace-rules/folded-undulating-guide-rules';

class HallFitError extends Error {}

// A curving frontage is often sampled as dozens of short survey edges. Rank its
// walkable length, and carry the same opening station across each constituent edge.
function entryFacade(loop:Pt[],lengths:number[],siteEdges:Pt[][]){
 const n=loop.length;
 const headings=loop.map((p,i)=>Math.atan2(loop[(i+1)%n][1]-p[1],loop[(i+1)%n][0]-p[0]));
 const turn=(a:number,b:number)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
 function nearSite(p:Pt){
  return siteEdges.some(r=>r.some((a,j)=>{
   const b=r[(j+1)%r.length],dx=b[0]-a[0],dy=b[1]-a[1];
   const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
   return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)<4;
  }));
 }
 const exposed=loop.map((p,i)=>nearSite([(p[0]+loop[(i+1)%n][0])/2,(p[1]+loop[(i+1)%n][1])/2]));
 const runs:{edges:number[];length:number;exposed:boolean}[]=[];
 for(let start=0;start<n;start++){
  const edges=[start];let length=lengths[start],bend=0;
  for(let j=1;j<n;j++){
   const i=(start+j)%n,delta=turn(headings[(i+n-1)%n],headings[i]);
   if(delta>Math.PI/5||bend+delta>Math.PI/2||exposed[i]!==exposed[start])break;
   edges.push(i);length+=lengths[i];bend+=delta;
  }
  runs.push({edges,length,exposed:exposed[start]});
 }
 const ordered=runs.filter(r=>r.length>=OPEN_HALL_ENTRY_WIDTH+2).sort((a,b)=>b.length-a.length);
 if(!ordered.length)throw new HallFitError('No facade is long enough for the hall entry and its jambs.');
 return ordered.find(r=>r.exposed&&r.length>=ordered[0].length*.65)??ordered[0];
}

const normal=(a:Pt,b:Pt):Pt=>{const d=Math.hypot(b[0]-a[0],b[1]-a[1]);return [(b[0]-a[0])/d,(b[1]-a[1])/d];};

// A unit L fits at any heading inside this inset. Use it only for the
// guide centre when the ordinary edge and bisector seats fail.
export function boundarySeat(domain:CrossSection){
 const {min,max}=letterBounds();
 const radius=Math.hypot(Math.max(-min.x,max.x),Math.max(-min.y,max.y))+.001;
 let seats:Pt[][]|undefined;
 return (p:Pt):Pt=>{
  if(!seats){
   const inset=domain.offset(-radius,'Round',2,72);
   try{seats=inset.toPolygons();}finally{inset.delete();}
  }
  let nearest=p,best=Infinity;
  for(const ring of seats)for(let i=0;i<ring.length;i++){
   const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dy=b[1]-a[1];
   const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
   const q:Pt=[a[0]+t*dx,a[1]+t*dy],dist=Math.hypot(q[0]-p[0],q[1]-p[1]);
   if(dist<best){nearest=q;best=dist;}
  }
  return nearest;
 };
}

// Seat each L inside the site while keeping its measured corner on the survey.
export function traceBoundaryLs(loop:Pt[],guideSize:number,make:(p:Pt,angle:number,size:number)=>Pose,guideFits?:(poses:Pose[])=>boolean,nearestSeat?:(p:Pt)=>Pt){
 const tip=(p:Pose):Pt=>{const a=p.rz*Math.PI/180;return [p.x+p.scale*(-.42*Math.cos(a)+.45*Math.sin(a)),p.y+p.scale*(-.42*Math.sin(a)-.45*Math.cos(a))];};
 return loop.map((p,i)=>{const u=normal(p,loop[(i+1)%loop.length]),size=Math.min(guideSize,Math.max(1,Math.hypot(loop[(i+1)%loop.length][0]-p[0],loop[(i+1)%loop.length][1]-p[1])/3));
  const g=make(p,Math.atan2(u[1],u[0])*180/Math.PI,size);
  const incoming=normal(loop[(i+loop.length-1)%loop.length],p);
  const nx=-incoming[1]-u[1],ny=incoming[0]+u[0],norm=Math.hypot(nx,ny)||1;
  const initial=g.rz;
  for(const scale of [size,Math.min(2,size),Math.min(1,size)])for(const yaw of [0,15,30,45,60,75,90,-15,-30,-45,-60,-75,-90,135,180]){
   g.scale=scale;g.rz=initial+yaw;g.x=p[0];g.y=p[1];
   const t=tip(g);g.x+=p[0]-t[0];g.y+=p[1]-t[1];
   if(!guideFits||guideFits([g]))return tip(g);
   // The bevel can project past a sharp survey vertex. Seat the guide along
   // its edge and set the corner out from that measured guide displacement.
   const dx=g.x,dy=g.y;
   for(const seat of [.05,.15,.5,1,2,4,6]){
    g.x=dx+seat*nx/norm;g.y=dy+seat*ny/norm;
    if(guideFits([g])){const anchor=tip(g);return [anchor[0]-seat*nx/norm,anchor[1]-seat*ny/norm] as Pt;}
   }
  }
  if(nearestSeat&&guideFits){
   g.rz=initial;g.x=0;g.y=0;
   const [u,v]=tip(g),[x,y]=nearestSeat(p);
   const dx=x-(p[0]-u),dy=y-(p[1]-v);
   g.x=x;g.y=y;
   if(guideFits([g])){
    const anchor=tip(g);
    return [anchor[0]-dx,anchor[1]-dy] as Pt;
   }
  }
  throw new HallFitError('A perimeter guide cannot seat at the boundary corner.');});
}

// Prefer the native two-face mezzanine. Keep the enclosed ring for sites
// whose frontage and adjacent return cannot seat the open corner.
export function openHallBoundary(api:ManifoldToplevel,ground:CrossSection,height:number,pitch:number=hallDefaults.columnGridSpacing, guideFits?:(poses:Pose[])=>boolean,siteEdges:Pt[][]=[],retrySeats=false){
 const owned:CrossSection[]=[];const own=(s:CrossSection)=>{owned.push(s);return s;};
 const placements:Pose[]=[],plates:OfficePlate[]=[],voids:OfficePlan['voids']=[];
 const base=-height/2,roof=height/2-.05,slab=hallDefaults.slabThickness;
 const section=(loop:Pt[])=>own(new api.CrossSection([loop]));
 const box=(x:number,y:number,a:number,b:number):Pt[]=>[[x-a,y-b],[x+a,y-b],[x+a,y+b],[x-a,y+b]];
 function guide(role:Pose['openHallRole'],x:number,y:number,z:number,rz:number,size:number,vertical=false){
  const p:Pose={letter:'L',openHallRole:role,x,y,z,rx:vertical?90:0,ry:0,rz,rotationOrder:vertical?'ZYX':'XYZ',scale:size,scaleX:1,scaleY:1,scaleZ:1};
  placements.push(p);return p;
 }
 const nearestSeat=boundarySeat(ground);
 function trace(loop:Pt[],role:'floor'|'mezzanine',z:number){
  return traceBoundaryLs(loop,hallDefaults.floorMezzGuideSize,(p,angle,size)=>guide(role,p[0],p[1],z,angle,size),guideFits,nearestSeat);
 }
 try{
  const loops=ground.toPolygons();if(loops.length!==1)throw new HallFitError('Open Hall needs one continuous hall perimeter without an internal site exclusion.');
  const outer=trace(loops[0],'floor',base+slab/2);
  const lengths=outer.map((p,i)=>Math.hypot(p[0]-outer[(i+1)%outer.length][0],p[1]-outer[(i+1)%outer.length][1]));
  const entry=entryFacade(outer,lengths,siteEdges);
  const front=entry.edges[0],adjacent=(front+outer.length-1)%outer.length;
  // Face the two open sides toward the chosen site frontage and its return.
  // Keep the full surveyed outline on the occupied sides, including jogs.
  function twoFace(){
   if(hallDefaults.mezzanineFaces!==2)return;
   const a=outer[front],u=normal(a,outer[(front+1)%outer.length]);
   const local=outer.map(([x,y]):Pt=>[(x-a[0])*u[0]+(y-a[1])*u[1],(y-a[1])*u[0]-(x-a[0])*u[1]]);
   const length=Math.max(...local.map(p=>p[0])),depth=Math.max(...local.map(p=>p[1]));
   const band=openHallMezzanineBand(length,depth,2);
   if(band<MEZZANINE_MIN_WIDTH)return;
   const x=length-band,y=depth-band;
   // Both jambs must land on their surveyed facades, with room for each gallery.
   if(local[adjacent][1]<=0)return;
   const run=y*lengths[adjacent]/local[adjacent][1];
   if(x<entry.length/3||Math.min(x,run)<OPEN_HALL_ENTRY_WIDTH||Math.min(lengths[front]-x,lengths[adjacent]-run)<MEZZANINE_MIN_WIDTH-1e-6)return;
   const v=normal(a,outer[adjacent]);
   const corners:Pt[]=[
    [a[0]+run*v[0],a[1]+run*v[1]],
    [a[0]+x*u[0]-y*u[1],a[1]+x*u[1]+y*u[0]],
    [a[0]+x*u[0],a[1]+x*u[1]],
   ];
   const loop=[...outer.slice(0,front),...corners,...outer.slice(front+1)];
   const platform=section(loop),open=own(ground.subtract(platform));
   const share=open.area()/ground.area();
   if(share<OPEN_HALL_OPENING_MIN||share>OPEN_HALL_OPENING_MAX||open.toPolygons().length!==1||
     platform.toPolygons().length!==1||own(platform.subtract(ground)).area()>1e-6)return;
   const before=placements.length;
   try{return {polygon:trace(loop,'mezzanine',-slab/2),share,band,x,run};}
   catch(error){
    if(!(error instanceof HallFitError))throw error;
    placements.length=before;
   }
  }
  function ring(){
   // A polygonal arc is inscribed in the ideal round offset. Allow for its
   // chord error so the built gallery clears the minimum even at concave corners.
   const arcSegments=36;
   const inset=(depth:number)=>own(ground.offset(-depth,'Round',2,arcSegments));
   let left=MEZZANINE_MIN_WIDTH/Math.cos(Math.PI/arcSegments),right=left;
   // A gallery requires one clear opening. Ignore isolated inset pockets when sizing it.
   const openingAt=(depth:number)=>inset(depth).decompose().map(own).sort((a,b)=>b.area()-a.area())[0];
   const openingArea=(depth:number)=>openingAt(depth)?.area()??0;
   const target=ground.area()*OPEN_HALL_OPENING_TARGET;
   if(openingArea(left)<ground.area()*OPEN_HALL_OPENING_MIN)throw new HallFitError('Open Hall cannot fit a 10 ft ring and a 20% hall opening.');
   while(openingArea(right)>target)right*=1.5;
   for(let i=0;i<26;i++){const mid=(left+right)/2;if(openingArea(mid)>target)left=mid;else right=mid;}
   // A pinched gallery can split at the final bisection. Check the last
   // connected offset too, under the same opening and gallery limits.
   if(retrySeats&&openingArea(right)<ground.area()*OPEN_HALL_OPENING_MIN)right=left;
   const inner=openingAt(right)?.toPolygons()??[];
   if(inner.length!==1)throw new HallFitError('The central hall opening splits at the required gallery width.');
   const polygon=trace(loops[0],'mezzanine',-slab/2),opening=trace(inner[0],'mezzanine',-slab/2);
   voids.push({id:'central-hall',polygon:opening,roles:['mezzanine'],cut:true});
   return {polygon,share:section(opening).area()/ground.area(),band:right};
  }
  const channel=twoFace(),mezz=channel??ring();
  plates.push({id:'hall-ground',role:'ground',polygon:outer,zTop:base+slab,thickness:slab},
    {id:channel?'hall-two-face':'hall-ring',role:'mezzanine',polygon:mezz.polygon,zTop:0,thickness:slab},
    {id:'hall-roof',role:'roof',polygon:outer,zTop:roof,thickness:slab});
  if(mezz.share<OPEN_HALL_OPENING_MIN||mezz.share>OPEN_HALL_OPENING_MAX)throw new HallFitError('The measured Open Hall opening must occupy 20–40%.');
  const {min,max}=ground.bounds();
  const inside=(loop:Pt[])=>own(section(loop).subtract(ground)).area()<1e-7;
  const piers:Pt[][]=[],bays:Pt[]=[],nodes=new Set<string>();
  const center:Pt=[(min[0]+max[0])/2,(min[1]+max[1])/2];
  for(let i=Math.ceil((min[0]-center[0])/pitch);i<=(max[0]-center[0])/pitch;i++){
   for(let j=Math.ceil((min[1]-center[1])/pitch);j<=(max[1]-center[1])/pitch;j++){
    const x=center[0]+i*pitch,y=center[1]+j*pitch;
    if(inside(box(x,y,.7*hallDefaults.columnSize,.7*hallDefaults.columnSize))){
     nodes.add(i+','+j);
     const g=guide('column',x,y,base+slab+hallDefaults.columnSize*.15,((i+j)%4)*90,hallDefaults.columnSize);
     const polygon=openHallFilledLPocketPolygon([g.x,g.y],g.scale,g.rz);piers.push(polygon);
     plates.push({id:'pier-'+piers.length,role:'support',polygon,zTop:.05,thickness:.05-base-.2});
    }
    
   }
  }
  // Native Open Hall places one roof L at the centre of every complete column bay.
  for(const key of nodes){
   const [i,j]=key.split(',').map(Number);
   if(!nodes.has((i+1)+','+j)||!nodes.has(i+','+(j+1))||!nodes.has((i+1)+','+(j+1)))continue;
   const x=center[0]+(i+.5)*pitch,y=center[1]+(j+.5)*pitch;
   if(inside(box(x,y,pitch/2,pitch/2)))bays.push([x,y]);
  }
  if(!bays.length)throw new HallFitError('Open Hall requires at least one complete roof bay.');
  const roofSize=hallDefaults.roofSizing==='pillar'
    ?openHallPillarRoofGuideSize(pitch,pitch,hallDefaults.columnSize,hallDefaults.roofInset)
    :hallDefaults.roofGuideSize;
  for(const [i,p] of bays.entries()){
   const g=guide('roof',p[0],p[1],roof-slab/2,(i%4)*90,roofSize);
   voids.push({id:'roof-cut-'+(i+1),cut:true,roles:['roof'],polygon:openHallFilledLPocketPolygon([g.x,g.y],g.scale,g.rz)});
  }
  const entryWidth=channel?.x??Math.max(OPEN_HALL_ENTRY_WIDTH,entry.length/3);
  const openingStart=(entry.length-entryWidth)/2,openingEnd=openingStart+entryWidth;
  const starts=new Map<number,number>();
  let station=0;
  for(const i of entry.edges){starts.set(i,station);station+=lengths[i];}
  outer.forEach((a,i)=>{
   const u=normal(a,outer[(i+1)%outer.length]),len=lengths[i],distance=starts.get(i);
   const runs=channel
    ?i===front?[[channel.x,len]]:i===adjacent?[[0,len-channel.run]]:[[0,len]]
    :distance===undefined?[[0,len]]:[[0,Math.min(len,openingStart-distance)],[Math.max(0,openingEnd-distance),len]];
   for(const [lo,hi] of runs){
    if(hi-lo<.1)continue;
    const start:Pt=[a[0]+u[0]*lo,a[1]+u[1]*lo],end:Pt=[a[0]+u[0]*hi,a[1]+u[1]*hi];
    const heading=Math.atan2(u[1],u[0])*180/Math.PI;
    // Place the outer bottom and top corners of each vertical L on its jamb.
    const corner=(p:Pt,z:number,direction:number,up:number)=>{
     const g=guide('wall',p[0],p[1],z,heading+(direction<0?180:0),Math.min(hallDefaults.wallGuideSize,(hi-lo)/3,(roof-base-2*slab)/2),true);
     g.rx=up*90;
     const originalSize=g.scale;
     for(const size of new Set([originalSize,Math.min(1,originalSize)])){
      g.scale=size;g.z=z+up*.45*size;
      // Seat the vertical L on its own wall run, clear of the bevel at a sharp
      // junction. Its heading and surveyed end distance define the wall end.
      for(const advance of [.25,.5,1,2,4,8,16]){
       const endDistance=direction*(.42*size+Math.min(advance,(hi-lo)/3));
       const bearing=.15*size;
       g.x=p[0]+endDistance*u[0]-bearing*u[1];g.y=p[1]+endDistance*u[1]+bearing*u[0];
       if(!guideFits||guideFits([g]))return [g.x-endDistance*u[0]+bearing*u[1],g.y-endDistance*u[1]-bearing*u[0],g.z-up*.45*size];
      }
     }
     throw new HallFitError('A vertical L cannot seat inside its wall run.');
    };
    const a0=corner(start,base+slab,1,1),a1=corner(end,base+slab,-1,1),a2=corner(end,roof-slab,-1,-1);corner(start,roof-slab,1,-1);
    const strip:Pt[]=[[a0[0],a0[1]],[a1[0],a1[1]],[a1[0]-hallDefaults.wallThickness*u[1],a1[1]+hallDefaults.wallThickness*u[0]],[a0[0]-hallDefaults.wallThickness*u[1],a0[1]+hallDefaults.wallThickness*u[0]]];
    for(const polygon of own(section(strip).intersect(ground)).toPolygons())plates.push({id:'perimeter-'+plates.length,role:'wall',polygon,zTop:a2[2],thickness:a2[2]-a0[2]});
   }
  });
  const officePlan:OfficePlan={typology:'open-hall-workspace',rotation:0,plates,voids,slots:[],links:[],checks:[
   {label:channel?'Two-face mezzanine':'Continuous hall ring',status:'pass',detail:`Opening ${(mezz.share*100).toFixed(2)}%, gallery band ${mezz.band.toFixed(2)} ft.`},
   {label:'Entry and bay layout',status:'pass',detail:`${entryWidth.toFixed(2)} ft clear entry on a ${entry.length.toFixed(2)} ft wall, ${piers.length} piers on a ${pitch} ft grid, ${bays.length} skylight bays.`},
  ],operations:[channel?'Two-sided gallery with adjacent open facades.':'Boundary ring with an open entry.','Equal grid and one roof cut per complete bay.']};
  // Keep the surveyed XY tips. Seat the full depth of horizontal Ls inside
  // the local floor and roof planes using Proto-Form's field check.
  const field={width:max[0]-min[0],depth:max[1]-min[1],height};
  for(const p of placements){
   if(p.rx!==0)continue;
   const seated=nudgePlacementIntoField({...p,x:0,y:0},field);
   if(!seated)throw new HallFitError('A horizontal L cannot fit the hall envelope.');
   p.z=seated.z;
  }
  return {placements,officePlan};
 }finally{owned.reverse().forEach(x=>x.delete());}
}

/** Fit one hall before building its solids. The site setback and every hole are already in territory. */
export function fitOpenHallBoundary(api:ManifoldToplevel,territory:CrossSection,height:number,
 target:number|undefined,spread:boolean,guidesFit:(poses:Pose[])=>boolean,siteEdges:Pt[][]=[],counts?:Set<number>,fullPerimeter=false){
 const owned:CrossSection[]=[];
 const own=(section:CrossSection)=>{owned.push(section);return section;};
 const largestFirst=(section:CrossSection)=>section.decompose().map(own).sort((a,b)=>b.area()-a.area());
 let reason='No connected area can seat a complete hall.';
 let retrySeats=false;
 const tryOutline=(outline:CrossSection,pitch:number)=>{
  if(outline.isEmpty()||outline.toPolygons().length!==1)return;
  try{
   const plan=openHallBoundary(api,outline,height,pitch,guidesFit,siteEdges,retrySeats);
   if(guidesFit(plan.placements))return plan;
   reason='The posed guides extend beyond the permitted ground.';
  }catch(error){
   if(!(error instanceof HallFitError))throw error;
   reason=error.message;
  }
 };
 const pitches=[hallDefaults.columnGridSpacing,...OPEN_HALL_COLUMN_GRID_SPACINGS.filter(p=>p!==hallDefaults.columnGridSpacing)];
 function fitPiece(piece:CrossSection){
  let best=tryOutline(piece,pitches[0]);
  if(best)counts?.add(best.placements.length);
  if(target===undefined&&best&&!counts)return best;
  const outline=piece;
  for(const pitch of pitches){
   if(outline===piece&&pitch===pitches[0])continue;
   const trial=tryOutline(outline,pitch);
   if(!trial)continue;
   counts?.add(trial.placements.length);
   if(target===undefined){best??=trial;continue;}
   if(!best||Math.abs(trial.placements.length-target)<Math.abs(best.placements.length-target))best=trial;
  }
  return best;
 }
 try{
  if(fullPerimeter){
   const original=fitPiece(territory);
   if(original)return original;
   retrySeats=true;
   // Clipping can leave an edge that runs out and straight back. It
   // has no seat for a vertical L. Keep real corners and the saved survey.
   const clean=own(territory.simplify(1e-7));
   if(own(clean.subtract(territory)).area()+own(territory.subtract(clean)).area()<1e-5){
    const reseated=fitPiece(clean);
    if(reseated)return reseated;
   }
   throw new HallFitError('Open Hall cannot cover the selected boundary. '+reason);
  }
  // Prefer the largest architectural footprint. Actual guide containment
  // is measured independently, including when a narrower territory needs a closer fit.
  const lobes=[0,.25,1,2,4,8].map(allowance=>largestFirst(own(territory.offset(-allowance,'Miter',2))));
  for(const lobe of lobes.flat().sort((a,b)=>b.area()-a.area())){
   const fit=fitPiece(lobe);
   if(fit)return fit;
  }
  for(const components of lobes){
   // A thin neck or tail can consume the gallery width. Grow a perimeter around
   // one viable opening core, bounded by the same permitted lobe, before placing guides.
   for(const lobe of components){
    const cores=largestFirst(own(lobe.offset(-MEZZANINE_MIN_WIDTH,'Miter',2)));
    for(const core of cores){
     const envelope=own(core.offset(MEZZANINE_MIN_WIDTH,'Miter',2));
     const outline=own(envelope.intersect(lobe));
     const fit=fitPiece(outline);
     if(fit)return fit;
    }
   }
  }
  throw new HallFitError('No continuous boundary-adaptive Open Hall fits this territory. '+reason);
 }finally{owned.reverse().forEach(section=>section.delete());}
}
