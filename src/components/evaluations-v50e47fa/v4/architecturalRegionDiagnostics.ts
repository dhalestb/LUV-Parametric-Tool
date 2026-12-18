import type {V4Context} from './evaluateV4';
import type {RegionReconstruction} from './architecturalRegions';
import type {Vec3} from './geometry';
import type { RegionReview } from './spatialVerification';
import type { DescriptorResult } from '../objDescriptorAnalysis';
const COLORS=['#D6AD4F','#43A9CF','#A0C77B','#CB88AB','#AE9FDA','#E0A176','#7EC6B9'];
export function regionDiagnosticSvg(ctx:V4Context,result:RegionReconstruction,options:{old?:boolean;levelId?:number;isometric?:boolean;showSamples?:boolean;showWalkEdges?:boolean;selectedRegion?:number;reviewRoutes?:Vec3[][];reviewRegions?:RegionReview[];confirmedPrimary?:number[];centralizedFloors?:DescriptorResult["floorResults"]}={}){
  const {network,field,mesh}=ctx;
  const reviewRegions = options.reviewRegions;
  const regions = reviewRegions ? reviewRegions.map(r => {
    const samples = r.sampleIds.map(id => field.samples[id]);
    const centroid: Vec3 = [
      samples.reduce((sum, s) => sum + s.position[0], 0) / samples.length,
      samples.reduce((sum, s) => sum + s.position[1], 0) / samples.length,
      r.levelFeet,
    ];
    return { id: r.id, levelId: samples[0].levelId, centroid };
  }) : options.old ? network.regions : result.regions;
  const project=(p:Vec3)=>options.isometric?[p[0]-p[1],(p[0]+p[1])*.45-p[2]]:[p[0],-p[1]];
  const corners:Vec3[]=[];for(const x of [mesh.bounds.min[0],mesh.bounds.max[0]])for(const y of [mesh.bounds.min[1],mesh.bounds.max[1]])for(const z of [mesh.bounds.min[2],mesh.bounds.max[2]])corners.push([x,y,z]);
  const projected=corners.map(project),minX=Math.min(...projected.map(p=>p[0])),maxX=Math.max(...projected.map(p=>p[0])),minY=Math.min(...projected.map(p=>p[1])),maxY=Math.max(...projected.map(p=>p[1]));
  const scale=Math.min(570/Math.max(1,maxX-minX),400/Math.max(1,maxY-minY));
  const map=(p:Vec3)=>{const q=project(p);return `${(30+(q[0]-minX)*scale).toFixed(2)},${(55+(q[1]-minY)*scale).toFixed(2)}`;};
  const level=field.levels.find(l=>l.id===options.levelId);
  const centralized=options.centralizedFloors?.filter(f=>options.isometric || level?.elevation===f.level);
  const focalStatus=new Map<number,"confirmed"|"proposed">();
  for(const floor of centralized??[]){
    if(floor.primary!==undefined)focalStatus.set(floor.primary,"confirmed");
    const proposed=floor.centralized?.primaryProposal;
    if(proposed!==undefined)focalStatus.set(proposed,"proposed");
  }
  const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
  let out=`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="510" viewBox="0 0 640 510"><rect width="640" height="510" fill="#101820"/><g font-family="Arial" fill="white"><text x="20" y="25" font-size="15">${escape(options.selectedRegion!==undefined?`Spatial review · R${options.selectedRegion}`:options.old?'Original walk components':'Phase 2 architectural regions')}</text><text x="20" y="45" font-size="11">${options.selectedRegion!==undefined?'Measured support; architectural use requires confirmation':`${regions.length} inferred regions; ${options.old?result.originalRegionEdges:result.movementConnections.filter(c=>c.status==='verified').length} sampled movement links`}</text></g>`;
  if(centralized){
    const title=options.isometric?"Centralized · all investigated floors":level?`Centralized · floor ${level.elevation.toFixed(2)} ft`:"Centralized floor plan";
    const detail=options.isometric?`${centralized.length} floors · ${focalStatus.size} primary destinations`:centralized[0]?.status??"No verified floor evidence";
    out=`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="510" viewBox="0 0 640 510"><rect width="640" height="510" fill="#101820"/><defs><marker id="centralized-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="#1293C2"/></marker></defs><g font-family="Arial" fill="white"><text x="20" y="25" font-size="15">${escape(title)}</text><text x="20" y="45" font-size="11">${escape(detail)}</text></g>`;
  }
  for(const t of mesh.triangles){if(level&&!options.isometric&&(Math.max(t.a[2],t.b[2],t.c[2])<level.elevation-.2||Math.min(t.a[2],t.b[2],t.c[2])>level.elevation+8))continue;out+=`<path d="M${map(t.a)} L${map(t.b)} L${map(t.c)} Z" fill="none" stroke="#c2c6c9" stroke-opacity=".09" stroke-width=".6"/>`;}
  const cellMap=new Map<string,number>();
  const bySample = reviewRegions ? new Map(reviewRegions.flatMap(r => r.sampleIds.map(id => [id, r.id] as const))) : undefined;
  const nodes = reviewRegions ? field.samples.filter(s => bySample?.has(s.id)).map(s => ({ id: s.id, sampleId: s.id, levelId: s.levelId, position: s.position }))
    : network.nodes;
  const regionOf=(id:number)=>bySample ? bySample.get(id) ?? -1 : options.old?network.nodes[id].regionId:result.nodeRegionIds[id];
  for(const n of nodes){const s=field.samples[n.sampleId];cellMap.set(`${n.levelId}:${s.ix}:${s.iy}:${Math.round(n.position[2]*10)}`,regionOf(n.id));}
  for(const n of nodes){if(options.levelId!==undefined&&n.levelId!==options.levelId)continue;const id=regionOf(n.id);if(id<0||(options.selectedRegion!==undefined&&id!==options.selectedRegion))continue;
    const focal = focalStatus.get(id);
    if(centralized&&!focal)continue;
    const [x,y,z]=n.position,h=field.sampleFeet/2,s=field.samples[n.sampleId],color=reviewRegions ? focal==="confirmed" || options.confirmedPrimary?.includes(id) ? '#D6AD4F' : '#1293C2' : options.selectedRegion!==undefined?'#D6AD4F':COLORS[id%COLORS.length];
    const points:Vec3[]=[[x-h,y-h,z+.04],[x+h,y-h,z+.04],[x+h,y+h,z+.04],[x-h,y+h,z+.04]];
    out+=`<polygon points="${points.map(map).join(' ')}" fill="${color}" fill-opacity="${focal==="confirmed"?".45":".18"}"/>`;
    for(const [dx,dy,a,b]of [[0,-1,0,1],[1,0,1,2],[0,1,2,3],[-1,0,3,0]]){
      if(cellMap.get(`${n.levelId}:${s.ix+dx}:${s.iy+dy}:${Math.round(z*10)}`)===id)continue;
      out+=`<path d="M${map(points[a])} L${map(points[b])}" fill="none" stroke="${color}" stroke-width="1.2"${focal==="proposed"?' stroke-dasharray="2 1"':''}/>`;
    }
    if(options.showSamples)out+=`<circle cx="${map([x,y,z]).split(',')[0]}" cy="${map([x,y,z]).split(',')[1]}" r="1" fill="#fff"/>`;
  }
  if(options.showWalkEdges)for(const e of network.edges){const a=network.nodes[e.a],b=network.nodes[e.b];if(options.levelId!==undefined&&a.levelId!==options.levelId&&b.levelId!==options.levelId)continue;out+=`<path d="M${map(a.position)} L${map(b.position)}" stroke="#ddd" stroke-opacity=".15" fill="none"/>`;}
  if(!reviewRegions&&!options.old&&options.selectedRegion===undefined)for(const c of [...result.organizationalRelationships.filter(c=>!c.navigable),...result.movementConnections]){
    const a=network.nodes[c.sampleNodePairs[0][0]],b=network.nodes[c.sampleNodePairs[0][1]];
    if(options.levelId!==undefined&&a.levelId!==options.levelId&&b.levelId!==options.levelId)continue;
    const points=c.chainNodeIds.length?c.chainNodeIds.map(id=>network.nodes[id].position):[a.position,b.position];
    out+=`<polyline points="${points.map(map).join(' ')}" fill="none" stroke="${c.navigable?'#FFD35B':c.status==='verified'?'#79D5EA':'#EF8392'}" stroke-width="2.5" ${c.navigable?'':'stroke-dasharray="4 3"'}/>`;
  }
  for(const route of options.reviewRoutes??[])out+=`<polyline points="${route.map(map).join(' ')}" fill="none" stroke="#43D9F1" stroke-width="3"/>`;
  for(const floor of centralized??[]){
    for(const [routes,dash] of [[floor.centralized?.verified??[],""],[floor.centralized?.potential??[],' stroke-dasharray="4 3"']] as const){
      for(const route of routes)out+=`<polyline points="${route.map(map).join(' ')}" fill="none" stroke="#1293C2" stroke-width="2"${dash} marker-end="url(#centralized-arrow)"/>`;
    }
  }
  for(const r of regions){if(centralized&&!focalStatus.has(r.id))continue;if(options.selectedRegion!==undefined&&r.id!==options.selectedRegion)continue;if(options.levelId!==undefined&&r.levelId!==options.levelId)continue;const prefix=!options.old&&'transitional' in r&&r.transitional?'T':'R';out+=`<text x="${map(r.centroid).split(',')[0]}" y="${map(r.centroid).split(',')[1]}" fill="white" stroke="#101820" stroke-width=".5" font-family="Arial" font-size="11">${prefix}${r.id}</text>`;}
  return out+`<text x="20" y="492" fill="#ddd" font-family="Arial" font-size="10">${centralized ? 'Gold: confirmed. Cyan footprint: proposed. Solid cyan routes: verified. Dashed cyan routes: pending.' : reviewRegions ? 'Blue: verified floor. Gold: confirmed primary gathering. Cyan lines: confirmed approaches.' : options.selectedRegion!==undefined?'Gold: selected support. Cyan: user-confirmed routes. Model coordinates in feet, Z up.':'Colors: inferred regions. Gold: sampled movement. Dashed: organizational/uncertain links.'}</text></svg>`;
}
